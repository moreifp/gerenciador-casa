// despesas-nota — Controle Despesas (dentro do projeto gerenciador-casa).
//
// Ações (POST JSON, com o JWT do dono no Authorization):
//   { action: "ler",   id }  → lê a nota (foto 1200 px, PDF ou XML) com o Claude e preenche a linha
//   { action: "drive", id }  → manda o original para o Google Drive e apaga da caixa de entrada
//   { action: "pendentes" }  → reenvia ao Drive o que ficou para trás
//
// Nota longa: até 6 fotos parciais, de cima para baixo (colunas fotos/originais/leituras).
// O Claude lê todas juntas e junta os itens sem repetir os que aparecem em duas fotos.
// Arquivos: `despesas-fotos/<user>/<id>-<n>.jpg` (1200 px, fica no app),
// `despesas-inbox/<user>/<id>-<n>.<ext>` (original, até ir para o Drive) e
// `despesas-inbox/<user>/<id>-<n>-ler.jpg` (versão maior só para a leitura, apagada depois).
// Drive: "Controle Despesas/<Mercado | Carros | Outros>/AAAA-MM-DD Loja R$ 0,00 id8.ext".

import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const ANTHROPIC_KEY = Deno.env.get("ANTHROPIC_API_KEY") ?? "";
const MODELO = Deno.env.get("DESPESAS_MODELO") || Deno.env.get("SAUDE_MODELO") || "claude-sonnet-5-5";
const DONO = "fausto.moreira@gmail.com";
const DRIVE_CLIENT_ID = Deno.env.get("GOOGLE_DRIVE_CLIENT_ID") ?? "";
const DRIVE_CLIENT_SECRET = Deno.env.get("GOOGLE_DRIVE_CLIENT_SECRET") ?? "";
const DRIVE_REFRESH_TOKEN = Deno.env.get("GOOGLE_DRIVE_REFRESH_TOKEN") ?? "";
const FOTOS = "despesas-fotos";
const INBOX = "despesas-inbox";
const PASTA_RAIZ = "Controle Despesas";
const SUBPASTA: Record<string, string> = { super: "Mercado", carro: "Carros", outro: "Outros" };
const FOLDER_MIME = "application/vnd.google-apps.folder";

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
function b64(bytes: Uint8Array): string {
  let r = "";
  for (let i = 0; i < bytes.length; i += 0x8000) r += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(r);
}

// ---------------------------------------------------------------------------
// Leitura com o Claude

const INSTRUCAO = `Você lê notas fiscais brasileiras (NFC-e, NF-e, cupom fiscal, DANFE, recibo) de despesas de uma casa: supermercado, carro e outras compras.
Os campos que você vai preencher são estes (exemplo de formato):
{"loja":"","cnpj":"","data":"AAAA-MM-DD","total":0,"moeda":"BRL","pagamento":"Crédito|Débito|Pix|Dinheiro|Outro","categoria":"super|carro|outro","qtd_itens_nota":0,"itens":[{"cod":"","desc":"","qtd":"1","valor":0}]}
Regras:
- loja: nome fantasia curto (ex.: "Pão de Açúcar", "Posto Shell"); se não houver, a razão social.
- cnpj: CNPJ do emitente, com pontuação.
- data: data da emissão, formato AAAA-MM-DD.
- total: valor total pago, número com ponto decimal (ex.: 154.90).
- moeda: código ISO de 3 letras da moeda em que a nota foi paga. Nota brasileira é sempre "BRL". Recibo de outro país: a moeda do país ou a que estiver impressa (ex.: "USD", "EUR", "ARS"). Na dúvida, "BRL".
- pagamento: forma de pagamento escrita na nota; "" se não houver.
- categoria: "super" para supermercado, hortifruti, padaria, açougue, empório, atacado; "carro" para combustível, oficina, peças, pneus, estacionamento, pedágio, lavagem; "outro" para o resto.
- itens: cada produto; desc curta e legível (ex.: "Leite integral 1 L"); qtd como texto com unidade se houver (ex.: "2", "1,25 kg", "42 L"); valor = valor total da linha já com desconto.
- cod: código do produto como impresso na linha (ex.: "7891000100103"); "" se não houver.
- qtd_itens_nota: a "Qtd. total de itens" impressa na nota; 0 se não aparecer.
- Inclua todos os itens. Deixe "", 0 ou [] o que não conseguir ler com segurança. Não invente nada.
- Linha apagada ou ilegível: NÃO pare a leitura. Inclua a linha no lugar dela, com "xxx" no que não der para ler (desc "xxx", ou valor 0 se o valor estiver ilegível) e ilegivel = true. Leia todo o resto normalmente.
- Responda chamando a ferramenta registrar_nota.`;

const FERRAMENTA = {
  name: "registrar_nota",
  description: "Registra os dados lidos da nota fiscal.",
  input_schema: {
    type: "object",
    properties: {
      loja: { type: "string" }, cnpj: { type: "string" }, data: { type: "string", description: "AAAA-MM-DD" },
      total: { type: "number" }, moeda: { type: "string", description: "Código ISO 4217 de 3 letras; BRL se for nota brasileira ou se não estiver claro" }, pagamento: { type: "string", enum: ["Crédito", "Débito", "Pix", "Dinheiro", "Outro", ""] },
      categoria: { type: "string", enum: ["super", "carro", "outro"] },
      qtd_itens_nota: { type: "number" },
      itens: { type: "array", items: { type: "object", properties: {
        cod: { type: "string" }, desc: { type: "string" }, qtd: { type: "string" }, valor: { type: "number" }, ilegivel: { type: "boolean" },
      }, required: ["desc", "valor"] } },
    },
    required: ["loja", "total", "itens"],
  },
};

type Lido = { qtd_itens_nota?: unknown; loja?: string; cnpj?: string; data?: string; total?: unknown; moeda?: string; pagamento?: string; categoria?: string; itens?: Array<Record<string, unknown>> };

async function perguntar(conteudo: unknown[]): Promise<Lido> {
  if (!ANTHROPIC_KEY) throw new Error("ANTHROPIC_API_KEY ausente");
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
    // Sem ferramenta: tenta o JSON escrito no texto.
    const texto = (resp.content ?? []).filter((c: { type: string }) => c.type === "text").map((c: { text: string }) => c.text).join("");
    const ini = texto.indexOf("{"), fim = texto.lastIndexOf("}");
    if (ini >= 0 && fim > ini) { try { const j = JSON.parse(texto.slice(ini, fim + 1)); if (Array.isArray(j.itens)) return j as Lido; } catch { /* tenta de novo */ } }
    ultimoErro = `sem tool_use (stop ${resp.stop_reason})`;
  }
  throw new Error(ultimoErro || "leitura falhou");
}

const INSTRUCAO_PARTES = (n: number) => `\n\nAs ${n} imagens são fotos parciais e consecutivas da MESMA nota, na ordem de cima para baixo (imagem 1 = topo).
Fotos vizinhas se sobrepõem: o fim de uma foto se repete no começo da próxima.
- Junte tudo numa lista só, na ordem da nota.
- Na sobreposição, cada linha da nota entra UMA vez: compare código, descrição, quantidade e valor para achar as linhas repetidas entre uma foto e a seguinte.
- Linhas iguais que estão de fato duas vezes na nota (o mesmo produto passado duas vezes) continuam duas vezes. Use a ordem e as linhas vizinhas para decidir.
- Loja e CNPJ ficam no topo; total, pagamento e "Qtd. total de itens" ficam no fim.
- Confira: o número de itens deve bater com "Qtd. total de itens" e a soma dos valores com o total.`;

async function ler(admin: SupabaseClient, userId: string, id: string) {
  const { data: nt } = await admin.from("despesas_notas").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!nt) return json({ error: "Nota não encontrada" }, 404);
  let conteudo: unknown[];
  try {
    if (nt.arquivo_tipo === "xml" && nt.original_path) {
      const { data: blob } = await admin.storage.from(INBOX).download(nt.original_path);
      if (!blob) throw new Error("download xml");
      conteudo = [{ type: "text", text: "XML da nota fiscal:\n\n" + (await blob.text()).slice(0, 80000) + "\n\nLeia esta nota." }];
    } else if (nt.arquivo_tipo === "pdf" && nt.original_path) {
      const { data: blob } = await admin.storage.from(INBOX).download(nt.original_path);
      if (!blob) throw new Error("download pdf");
      const bytes = new Uint8Array(await blob.arrayBuffer());
      conteudo = bytes.length < 25_000_000
        ? [{ type: "document", source: { type: "base64", media_type: "application/pdf", data: b64(bytes) } }, { type: "text", text: "Leia esta nota." }]
        : await comFoto(admin, nt.foto_path);
    } else {
      const partes: string[] = (Array.isArray(nt.leituras) && nt.leituras.length) ? nt.leituras : (Array.isArray(nt.fotos) && nt.fotos.length ? nt.fotos : [nt.foto_path]);
      const doInbox = Array.isArray(nt.leituras) && nt.leituras.length > 0;
      conteudo = [];
      for (let i = 0; i < partes.length; i++) {
        const { data: blob } = await admin.storage.from(doInbox ? INBOX : FOTOS).download(partes[i]);
        if (!blob) throw new Error("download foto " + i);
        if (partes.length > 1) conteudo.push({ type: "text", text: `Imagem ${i + 1} de ${partes.length}:` });
        conteudo.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64(new Uint8Array(await blob.arrayBuffer())) } });
      }
      conteudo.push({ type: "text", text: "Leia esta nota." + (partes.length > 1 ? INSTRUCAO_PARTES(partes.length) : "") });
    }
  } catch (e) {
    console.error("despesas-nota abrir:", erroMsg(e));
    await admin.from("despesas_notas").update({ leitura: "erro" }).eq("id", id);
    return json({ ok: false, error: "Não consegui abrir o arquivo" });
  }
  let l: Lido;
  try { l = await perguntar(conteudo); }
  catch (e) {
    console.error("despesas-nota ler:", erroMsg(e));
    await admin.from("despesas_notas").update({ leitura: "erro" }).eq("id", id);
    return json({ ok: false, error: "Não consegui ler a nota" });
  }
  const itens = (Array.isArray(l.itens) ? l.itens : [])
    .map((i) => ({ cod: s(String(i?.cod ?? "")), desc: s(i?.desc) || (i?.ilegivel ? "xxx" : ""), qtd: s(String(i?.qtd ?? "")), valor: num(i?.valor) ?? 0, ...(i?.ilegivel ? { ilegivel: true } : {}) }))
    .filter((i) => i.desc || i.valor);
  let total = num(l.total);
  if (!total && itens.length) total = Math.round(itens.reduce((a, i) => a + (i.valor || 0), 0) * 100) / 100;
  const campos = {
    loja: s(l.loja), cnpj: s(l.cnpj),
    data: /^\d{4}-\d{2}-\d{2}$/.test(s(l.data)) ? s(l.data) : nt.data,
    total: total || null,
    moeda: /^[A-Z]{3}$/.test(s(l.moeda).toUpperCase()) ? s(l.moeda).toUpperCase() : "BRL",
    pagamento: ["Crédito", "Débito", "Pix", "Dinheiro", "Outro"].includes(s(l.pagamento)) ? s(l.pagamento) : "",
    cat: ["super", "carro", "outro"].includes(s(l.categoria)) ? s(l.categoria) : nt.cat,
    itens, leitura: "pronto", updated_at: new Date().toISOString(),
  };
  await admin.from("despesas_notas").update(campos).eq("id", id);
  if (Array.isArray(nt.leituras) && nt.leituras.length) {
    await admin.storage.from(INBOX).remove(nt.leituras);
    await admin.from("despesas_notas").update({ leituras: [] }).eq("id", id);
  }
  const soma = Math.round(itens.reduce((a, i) => a + (i.valor || 0), 0) * 100) / 100;
  const qtdNota = Number(l.qtd_itens_nota) || 0;
  return json({ ok: true, nota: campos, conferencia: { soma, total, qtd_itens: itens.length, qtd_itens_nota: qtdNota, ilegiveis: itens.filter((i) => (i as { ilegivel?: boolean }).ilegivel).length } });
}
async function comFoto(admin: SupabaseClient, path: string | null): Promise<unknown[]> {
  if (!path) throw new Error("sem foto");
  const { data: blob } = await admin.storage.from(FOTOS).download(path);
  if (!blob) throw new Error("download foto");
  return [
    { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64(new Uint8Array(await blob.arrayBuffer())) } },
    { type: "text", text: "Leia esta nota." },
  ];
}

// ---------------------------------------------------------------------------
// Google Drive (mesmo esquema do Saúde Repositório)

let token: { v: string; ate: number } | null = null;
async function tokenDrive(): Promise<string> {
  if (token && token.ate > Date.now() + 60_000) return token.v;
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: DRIVE_CLIENT_ID, client_secret: DRIVE_CLIENT_SECRET, refresh_token: DRIVE_REFRESH_TOKEN, grant_type: "refresh_token" }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.access_token) throw new Error(`google token ${r.status}${d?.error ? ` (${d.error})` : ""}`);
  token = { v: d.access_token, ate: Date.now() + (Number(d.expires_in) || 3000) * 1000 };
  return token.v;
}
const q = (v: string) => v.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
async function acharUm(t: string, busca: string): Promise<string | null> {
  const u = new URL("https://www.googleapis.com/drive/v3/files");
  u.searchParams.set("q", busca); u.searchParams.set("fields", "files(id)"); u.searchParams.set("pageSize", "1"); u.searchParams.set("spaces", "drive");
  const r = await fetch(u, { headers: { Authorization: `Bearer ${t}` } });
  if (!r.ok) throw new Error(`drive busca ${r.status}`);
  return (await r.json()).files?.[0]?.id ?? null;
}
const pastas = new Map<string, string>();
async function pasta(t: string, nome: string, pai: string): Promise<string> {
  const k = `${pai}/${nome}`;
  if (pastas.has(k)) return pastas.get(k)!;
  let id = await acharUm(t, `name='${q(nome)}' and mimeType='${FOLDER_MIME}' and '${q(pai)}' in parents and trashed=false`);
  if (!id) {
    const r = await fetch("https://www.googleapis.com/drive/v3/files?fields=id", {
      method: "POST",
      headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json; charset=UTF-8" },
      body: JSON.stringify({ name: nome, mimeType: FOLDER_MIME, parents: [pai] }),
    });
    if (!r.ok) throw new Error(`drive pasta ${r.status}`);
    id = (await r.json()).id as string;
  }
  pastas.set(k, id);
  return id;
}
async function enviar(t: string, meta: { name: string; parents: string[]; description: string }, corpo: Blob, mime: string): Promise<{ id: string; link: string }> {
  const ini = await fetch("https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,webViewLink", {
    method: "POST",
    headers: { Authorization: `Bearer ${t}`, "Content-Type": "application/json; charset=UTF-8", "X-Upload-Content-Type": mime, "X-Upload-Content-Length": String(corpo.size) },
    body: JSON.stringify(meta),
  });
  if (!ini.ok) throw new Error(`drive início ${ini.status}`);
  const sessao = ini.headers.get("Location");
  await ini.body?.cancel();
  if (!sessao) throw new Error("drive sem sessão");
  const put = await fetch(sessao, { method: "PUT", headers: { "Content-Type": mime, "Content-Length": String(corpo.size) }, body: corpo });
  if (!put.ok) throw new Error(`drive envio ${put.status}`);
  const d = await put.json();
  return { id: d.id, link: d.webViewLink ?? `https://drive.google.com/file/d/${d.id}/view` };
}
const limpar = (v: string) => v.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);

async function paraDrive(admin: SupabaseClient, userId: string, id: string): Promise<string> {
  const { data: nt } = await admin.from("despesas_notas").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!nt) return "missing";
  if (nt.drive_file_id) return "already";
  const originais: string[] = Array.isArray(nt.originais) && nt.originais.length ? nt.originais : (nt.original_path ? [nt.original_path] : []);
  if (!originais.length) return "missing";
  if (!nt.confirmado) return "not-confirmed";
  if (!(DRIVE_CLIENT_ID && DRIVE_CLIENT_SECRET && DRIVE_REFRESH_TOKEN)) return "sem-drive";
  const data = nt.data ?? String(nt.created_at).slice(0, 10);
  const moeda = /^[A-Z]{3}$/.test(nt.moeda ?? "") ? nt.moeda : "BRL";
  const simb = ({ BRL: "R$", USD: "US$", EUR: "€" } as Record<string, string>)[moeda] ?? moeda;
  const valor = nt.total != null ? ` ${simb} ${Number(nt.total).toFixed(2).replace(".", ",")}` : "";
  const t = await tokenDrive();
  const raiz = await pasta(t, PASTA_RAIZ, "root");
  const destino = await pasta(t, SUBPASTA[nt.cat] ?? "Outros", raiz);
  const desc = [SUBPASTA[nt.cat], nt.loja, nt.cnpj ? `CNPJ ${nt.cnpj}` : "", data, valor.trim(), nt.pagamento].filter(Boolean).join(" · ");
  const links: string[] = [];
  let primeiro: { id: string; link: string } | null = null;
  for (let i = 0; i < originais.length; i++) {
    const { data: blob, error } = await admin.storage.from(INBOX).download(originais[i]);
    if (error || !blob) throw new Error("inbox download");
    const ext = (originais[i].split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    const mime = (originais.length === 1 && nt.arquivo_mime) || blob.type || "application/octet-stream";
    const parte = originais.length > 1 ? ` parte ${i + 1} de ${originais.length}` : "";
    const nome = `${data} ${limpar(nt.loja || "Nota")}${valor} ${String(nt.id).slice(0, 8)}${parte}.${ext}`;
    const existe = await acharUm(t, `name='${q(nome)}' and '${q(destino)}' in parents and trashed=false`);
    const up = existe ? { id: existe, link: `https://drive.google.com/file/d/${existe}/view` } : await enviar(t, { name: nome, parents: [destino], description: desc + parte }, blob, mime);
    links.push(up.link);
    if (!primeiro) primeiro = up;
  }
  await admin.from("despesas_notas").update({ drive_file_id: primeiro!.id, drive_link: primeiro!.link, drive_links: links, original_path: null, originais: [] }).eq("id", id);
  await admin.storage.from(INBOX).remove(originais);
  return "saved";
}

// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return json({ error: "Método não permitido" }, 405);
  let body: { action?: string; id?: string } = {};
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }

  const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!jwt) return json({ error: "Login necessário" }, 401);
  const userClient = createClient(SUPABASE_URL, ANON_KEY, { global: { headers: { Authorization: `Bearer ${jwt}` } } });
  const { data: { user }, error } = await userClient.auth.getUser(jwt);
  if (error || !user) return json({ error: "Login inválido" }, 401);
  if ((user.email ?? "").toLowerCase() !== DONO) return json({ error: "Sem acesso" }, 403);
  const userId = user.id;
  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, { auth: { autoRefreshToken: false, persistSession: false } });

  const id = body.id;
  if (id !== undefined && (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id))) return json({ error: "id inválido" }, 400);

  try {
    if (body.action === "ler" && id) return await ler(admin, userId, id);
    if (body.action === "drive" && id) return json({ ok: true, status: await paraDrive(admin, userId, id) });
    if (body.action === "pendentes") {
      const { data: cand } = await admin.from("despesas_notas").select("id,original_path,originais").eq("user_id", userId).eq("confirmado", true)
        .is("drive_file_id", null).limit(50);
      const data = (cand ?? []).filter((d) => d.original_path || (Array.isArray(d.originais) && d.originais.length)).slice(0, 10);
      const res: Record<string, number> = {};
      for (const d of data) {
        try { const st = await paraDrive(admin, userId, d.id); res[st] = (res[st] ?? 0) + 1; }
        catch (e) { console.error("despesas-nota drive:", d.id, erroMsg(e)); res.error = (res.error ?? 0) + 1; }
      }
      // Rascunhos abandonados há mais de 1 dia (leu e não salvou): apaga linha e arquivos.
      const limite = new Date(Date.now() - 86_400_000).toISOString();
      const { data: velhos } = await admin.from("despesas_notas").select("id,foto_path,original_path,fotos,originais,leituras").eq("user_id", userId).eq("confirmado", false).lt("created_at", limite).limit(20);
      for (const v of velhos ?? []) {
        const fs = [...new Set([v.foto_path, ...(v.fotos ?? [])].filter(Boolean))];
        const ib = [...new Set([v.original_path, ...(v.originais ?? []), ...(v.leituras ?? [])].filter(Boolean))];
        if (fs.length) await admin.storage.from(FOTOS).remove(fs);
        if (ib.length) await admin.storage.from(INBOX).remove(ib);
        await admin.from("despesas_notas").delete().eq("id", v.id);
        res.rascunhos = (res.rascunhos ?? 0) + 1;
      }
      return json({ ok: true, ...res });
    }
    return json({ error: "Ação desconhecida" }, 400);
  } catch (e) {
    console.error("despesas-nota:", erroMsg(e));
    return json({ ok: false, error: "Erro interno" }, 500);
  }
});
