// despesas-nfce — Controle Despesas (dentro do projeto gerenciador-casa).
//
// Recebe a nota fiscal (NFC-e) mandada pelo atalho do iPhone "Enviar ao Despesas".
// A Sefaz bloqueia servidores de nuvem: quem abre a página da nota é o celular.
// O atalho escaneia o QR, baixa a página no próprio iPhone e manda para cá:
//   POST { k: chave pessoal, u: link da nota, t: texto da página }
// → tira o CPF, lê a nota com o Claude (mesma leitura do despesas-nota) e grava
//   um rascunho em despesas_notas (origem "qr", confirmado = false). O app pega o
//   rascunho, mostra "Confira a nota" e, ao salvar, manda o texto original ao Drive.
// Sem login (vem do atalho): a chave em despesas_chaves identifica a pessoa.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const MODELO = Deno.env.get("DESPESAS_MODELO") || Deno.env.get("SAUDE_MODELO") || "claude-sonnet-5-5";
const INBOX = "despesas-inbox";
const MAX_TEXTO = 40_000;
const POR_HORA = 20;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
}
const erroMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
const s = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const num = (v: unknown) => {
  if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) / 100 : null;
  let t = String(v ?? "").replace(/[^0-9.,-]/g, "");
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

/** Tira CPF e nome do consumidor antes de guardar e de mandar para a IA. */
function semConsumidor(t: string): string {
  return t
    .replace(/CPF\s*:?\s*[\d.\-/*]{11,18}/gi, "CPF: (omitido)")
    .replace(/(Consumidor[\s\S]{0,40}?Nome\s*:?)[^\n]*/i, "$1 (omitido)");
}
/** Link de NFC-e de qualquer Sefaz (só esses ficam guardados). */
function sefaz(u: string): boolean {
  try {
    const h = new URL(u.replace(/\|/g, "%7C")).hostname;
    return /(^|\.)fazenda\.[a-z]{2}\.gov\.br$/i.test(h) || /(^|\.)sefaz\.[a-z]{2}\.gov\.br$/i.test(h) || /(^|\.)sef\.sc\.gov\.br$/i.test(h);
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Leitura com o Claude (mesma instrução do despesas-nota)

const INSTRUCAO = `Você lê notas fiscais brasileiras (NFC-e, NF-e, cupom fiscal, DANFE, recibo) de despesas de uma casa: supermercado, carro e outras compras.
Os campos que você vai preencher são estes (exemplo de formato):
{"loja":"","cnpj":"","data":"AAAA-MM-DD","total":0,"pagamento":"Crédito|Débito|Pix|Dinheiro|Outro","categoria":"super|carro|outro","qtd_itens_nota":0,"itens":[{"cod":"","desc":"","qtd":"1","valor":0}]}
Regras:
- loja: nome fantasia curto (ex.: "Pão de Açúcar", "Posto Shell"); se não houver, a razão social.
- cnpj: CNPJ do emitente, com pontuação.
- data: data da emissão, formato AAAA-MM-DD.
- total: valor total pago, número com ponto decimal (ex.: 154.90).
- pagamento: forma de pagamento escrita na nota; "" se não houver.
- categoria: "super" para supermercado, hortifruti, padaria, açougue, empório, atacado; "carro" para combustível, oficina, peças, pneus, estacionamento, pedágio, lavagem; "outro" para o resto.
- itens: cada produto; desc curta e legível (ex.: "Leite integral 1 L"); qtd como texto com unidade se houver (ex.: "2", "1,25 kg", "42 L"); valor = valor total da linha já com desconto.
- cod: código do produto como impresso na linha (ex.: "7891000100103"); "" se não houver.
- qtd_itens_nota: a "Qtd. total de itens" impressa na nota; 0 se não aparecer.
- Inclua todos os itens. Deixe "", 0 ou [] o que não conseguir ler com segurança. Não invente nada.
- Responda chamando a ferramenta registrar_nota.`;

const FERRAMENTA = {
  name: "registrar_nota",
  description: "Registra os dados lidos da nota fiscal.",
  input_schema: {
    type: "object",
    properties: {
      loja: { type: "string" }, cnpj: { type: "string" }, data: { type: "string", description: "AAAA-MM-DD" },
      total: { type: "number" }, pagamento: { type: "string", enum: ["Crédito", "Débito", "Pix", "Dinheiro", "Outro", ""] },
      categoria: { type: "string", enum: ["super", "carro", "outro"] },
      qtd_itens_nota: { type: "number" },
      itens: { type: "array", items: { type: "object", properties: {
        cod: { type: "string" }, desc: { type: "string" }, qtd: { type: "string" }, valor: { type: "number" },
      }, required: ["desc", "valor"] } },
    },
    required: ["loja", "total", "itens"],
  },
};

type Lido = { qtd_itens_nota?: unknown; loja?: string; cnpj?: string; data?: string; total?: unknown; pagamento?: string; categoria?: string; itens?: Array<Record<string, unknown>> };

async function perguntar(texto: string): Promise<Lido> {
  if (!ANTHROPIC_KEY) throw new Error("ANTHROPIC_API_KEY ausente");
  const conteudo = [{ type: "text", text: "Texto da página oficial da nota fiscal (NFC-e), lida pelo QR code:\n\n" + texto + "\n\nLeia esta nota." }];
  let ultimoErro = "";
  for (let tentativa = 1; tentativa <= 2; tentativa++) {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: MODELO, max_tokens: 16000, system: INSTRUCAO,
        tools: [FERRAMENTA], tool_choice: { type: "auto" },
        messages: [{ role: "user", content: conteudo }],
      }),
    });
    const txt = await r.text();
    if (!r.ok) { ultimoErro = `claude ${r.status}: ${txt.slice(0, 300)}`; if (r.status >= 500 || r.status === 429) continue; break; }
    const resp = JSON.parse(txt);
    const uso = (resp.content ?? []).find((c: { type: string }) => c.type === "tool_use");
    if (uso?.input && Array.isArray(uso.input.itens)) return uso.input as Lido;
    const t = (resp.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
    const ini = t.indexOf("{"), fim = t.lastIndexOf("}");
    if (ini >= 0 && fim > ini) { try { const j = JSON.parse(t.slice(ini, fim + 1)); if (Array.isArray(j.itens)) return j as Lido; } catch { /* tenta de novo */ } }
    ultimoErro = `sem tool_use (stop ${resp.stop_reason})`;
  }
  throw new Error(ultimoErro || "leitura falhou");
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ ok: false, error: "Método não permitido" }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const k = s(body?.k);
    const u = typeof body?.u === "string" ? body.u.slice(0, 2000) : "";
    const t = typeof body?.t === "string" ? semConsumidor(body.t).slice(0, MAX_TEXTO) : "";
    if (!/^[A-Za-z0-9_-]{24,64}$/.test(k)) return json({ ok: false, error: "Chave inválida" }, 401);
    if (t.length < 50) return json({ ok: false, error: "Nota vazia" }, 400);

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: dono } = await admin.from("despesas_chaves").select("user_id").eq("key", k).maybeSingle();
    if (!dono?.user_id) return json({ ok: false, error: "Chave inválida" }, 401);
    const userId = dono.user_id as string;

    const umaHora = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await admin.from("despesas_notas").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("origem", "qr").gte("created_at", umaHora);
    if ((count ?? 0) >= POR_HORA) return json({ ok: false, error: "Muitas notas na última hora" }, 429);

    // Mesma nota mandada duas vezes (link igual, ainda não confirmada): devolve a que já existe.
    const link = sefaz(u) ? u : null;
    if (link) {
      const { data: igual } = await admin.from("despesas_notas").select("id,total,loja").eq("user_id", userId).eq("qr_link", link).eq("confirmado", false).maybeSingle();
      if (igual) return json({ ok: true, repetida: true, id: igual.id, total: igual.total, loja: igual.loja });
    }

    console.log(`[despesas-nfce] user=${userId} sefaz=${!!link} texto=${t.length}`);
    const id = crypto.randomUUID();
    const hoje = new Date().toISOString().slice(0, 10);
    // O texto da nota vira o "original" (vai para o Drive como .txt quando a nota é salva).
    const original_path = `${userId}/${id}.txt`;
    const cabecalho = link ? `Nota fiscal lida pelo QR code em ${new Date().toISOString()}\n${link}\n\n` : "";
    const up = await admin.storage.from(INBOX).upload(original_path, new Blob([cabecalho + t], { type: "text/plain" }), { contentType: "text/plain; charset=utf-8" });
    if (up.error) throw up.error;

    // Grava o rascunho já ("lendo") e responde na hora: o atalho termina em ~1 s e volta ao app,
    // que mostra "Lendo a nota…" enquanto o Claude lê em segundo plano.
    const ins = await admin.from("despesas_notas").insert({
      id, user_id: userId, cat: "super", data: hoje, origem: "qr", qr_link: link, moeda: "BRL", // nota pelo QR code é sempre em real
      original_path, arquivo_tipo: "txt", arquivo_mime: "text/plain", leitura: "lendo", confirmado: false,
    });
    if (ins.error) { await admin.storage.from(INBOX).remove([original_path]); throw ins.error; }

    const lerDepois = async () => {
      try {
        const l = await perguntar(t);
        const itens = (Array.isArray(l.itens) ? l.itens : [])
          .map((i) => ({ cod: s(String(i?.cod ?? "")), desc: s(i?.desc), qtd: s(String(i?.qtd ?? "")), valor: num(i?.valor) ?? 0 }))
          .filter((i) => i.desc || i.valor);
        let total = num(l.total);
        if (!total && itens.length) total = Math.round(itens.reduce((a, i) => a + (i.valor || 0), 0) * 100) / 100;
        if (!itens.length && !total) throw new Error("não parece uma nota");
        await admin.from("despesas_notas").update({
          cat: ["super", "carro", "outro"].includes(s(l.categoria)) ? s(l.categoria) : "super",
          loja: s(l.loja), cnpj: s(l.cnpj),
          data: /^\d{4}-\d{2}-\d{2}$/.test(s(l.data)) ? s(l.data) : hoje,
          total: total || null,
          pagamento: ["Crédito", "Débito", "Pix", "Dinheiro", "Outro"].includes(s(l.pagamento)) ? s(l.pagamento) : "",
          itens, leitura: "pronto", updated_at: new Date().toISOString(),
        }).eq("id", id);
      } catch (e) {
        console.error("despesas-nfce ler:", erroMsg(e));
        await admin.from("despesas_notas").update({ leitura: "erro", updated_at: new Date().toISOString() }).eq("id", id);
      }
    };
    // deno-lint-ignore no-explicit-any
    const rt = (globalThis as any).EdgeRuntime;
    if (rt?.waitUntil) rt.waitUntil(lerDepois()); else await lerDepois();
    return json({ ok: true, id, status: "Nota recebida. Abra o Despesas." });
  } catch (e) {
    console.error("despesas-nfce:", erroMsg(e));
    return json({ ok: false, error: "Erro interno" }, 500);
  }
});
