import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase, CONTAS } from "./supabase.js";

/* ---------------- ícones ---------------- */
const P = {
  super: <><path d="M3 4h2.5l2.2 10.5h10.6L20.5 7H7" /><circle cx="9.5" cy="19" r="1.5" /><circle cx="17" cy="19" r="1.5" /></>,
  carro: <><path d="M4 16v-4l2-5h12l2 5v4z" /><path d="M4 12h16" /><circle cx="7.5" cy="16.5" r="1.8" /><circle cx="16.5" cy="16.5" r="1.8" /></>,
  outro: <><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5" /><path d="M12 13v8" /></>,
  camera: <><path d="M4 8h3l2-3h6l2 3h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></>,
  arquivo: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4" /><path d="M12 11v6" /><path d="M9 14l3 3 3-3" /></>,
  qr: <><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" /><path d="M7 7h.01M17 7h.01M7 17h.01" /><path d="M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2" /></>,
  copiar: <><path d="M9 9h10v12H9z" /><path d="M5 15V3h10" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  back: <path d="M15 6l-6 6 6 6" />,
  next: <path d="M9 6l6 6-6 6" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  check: <path d="M5 12l5 5 9-10" />,
  trash: <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16z" />,
  ext: <><path d="M14 4h6v6M20 4l-9 9" /><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></>,
  alerta: <><path d="M12 3l9 16H3z" /><path d="M12 10v4" /><path d="M12 17.5v.01" /></>,
  atualizar: <><path d="M20 11a8 8 0 0 0-14.6-4.5L4 8" /><path d="M4 4v4h4" /><path d="M4 13a8 8 0 0 0 14.6 4.5L20 16" /><path d="M20 20v-4h-4" /></>,
  logout: <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M10 17l-5-5 5-5M5 12h11" /></>,
};
const Ic = ({ n, s = 28, w = 2 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{P[n]}</svg>
);
const Logo = ({ s = 48 }) => (
  <svg width={s} height={s} viewBox="0 0 48 48" role="img" aria-label="Controle Despesas">
    <circle cx="24" cy="24" r="22" fill="var(--gold-t)" stroke="var(--gold)" strokeWidth="3" />
    <circle cx="24" cy="24" r="16" fill="none" stroke="var(--gold)" strokeWidth="1.5" strokeDasharray="2 3" />
    <path d="M14 25l10-9 10 9" fill="none" stroke="var(--gold)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M17.5 23v9h13v-9" fill="none" stroke="var(--gold)" strokeWidth="3" strokeLinejoin="round" />
    <path d="M24 26v5" stroke="var(--gold)" strokeWidth="3" strokeLinecap="round" />
  </svg>
);
const Google = () => (
  <svg width="24" height="24" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
);

/* ---------------- utilidades ---------------- */
const CAT = { super: { nome: "Supermercados", curto: "Mercado" }, carro: { nome: "Carros", curto: "Carros" }, outro: { nome: "Outros", curto: "Outros" } };
const CATS = Object.keys(CAT);
const PAGAMENTOS = ["Crédito", "Débito", "Pix", "Dinheiro", "Outro"];
const MINI = 1200; // lado maior da foto guardada no app
const LEITURA = 1568; // versão maior só para a leitura (apagada depois)
const MAX_PARTES = 6;
const pad = (n) => String(n).padStart(2, "0");
const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mesAtual = () => hoje().slice(0, 7);
const somaMes = (key, k) => { const [y, m] = key.split("-").map(Number); const d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const nomeMes = (key, fmt) => { const [y, m] = key.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("pt-BR", fmt).replace(".", ""); };
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const fmtData = (iso) => { if (!iso) return ""; const [y, m, d] = iso.slice(0, 10).split("-").map(Number); return new Date(y, m - 1, d).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", ""); };
const brl = (v) => (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const numTxt = (n) => (n || n === 0) && n !== "" ? Number(n).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "";
/* ---------- moedas: real é o padrão; nota por Foto/Arquivo pode ser de qualquer moeda; QR code é sempre real ---------- */
const MOEDAS_RAPIDAS = ["BRL", "USD", "EUR"];
const MOEDAS_RESERVA = ["BRL", "USD", "EUR", "GBP", "ARS", "CLP", "UYU", "PYG", "MXN", "CAD", "CHF", "JPY", "CNY", "AUD"];
const moedaDe = (m) => (/^[A-Z]{3}$/.test(m || "") ? m : "BRL");
const dinheiro = (v, m) => { try { return (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: moedaDe(m) }); } catch (e) { return `${moedaDe(m)} ${numTxt(Number(v) || 0)}`; } };
const simbolo = (m) => { try { return new Intl.NumberFormat("pt-BR", { style: "currency", currency: moedaDe(m) }).formatToParts(0).find((x) => x.type === "currency").value; } catch (e) { return moedaDe(m); } };
const nomeMoeda = (m) => { try { return cap(new Intl.DisplayNames("pt-BR", { type: "currency" }).of(m) || m); } catch (e) { return m; } };
const todasMoedas = () => {
  let l; try { l = Intl.supportedValuesOf("currency"); } catch (e) { l = MOEDAS_RESERVA; }
  return l.map((c) => ({ c, nome: nomeMoeda(c), simb: simbolo(c) })).sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR"));
};
const semAcento = (x) => String(x || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const num = (t) => { if (typeof t === "number") return t; t = String(t || "").replace(/[^\d,.-]/g, ""); if (t.includes(",")) t = t.replace(/\./g, "").replace(",", "."); const n = parseFloat(t); return Number.isFinite(n) ? n : 0; };

async function paraJpeg(file, max, qualidade = 0.86) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", qualidade));
  } finally { URL.revokeObjectURL(url); }
}
async function capaDoPdf(file, max) {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const page = await pdf.getPage(1);
  const v0 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: max / Math.max(v0.width, v0.height) });
  const c = document.createElement("canvas"); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", 0.85));
}
/* ---------- nota pelo QR code (atalho do iPhone "Enviar ao Despesas") ---------- */
const ATALHO = "Enviar ao Despesas";
const ATALHO_URL = `shortcuts://run-shortcut?name=${encodeURIComponent(ATALHO)}`;
const NFCE_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/despesas-nfce`;
const NOTA_QR_VALIDADE_MS = 3 * 60 * 60 * 1000; // rascunho do QR mais velho que isso não abre sozinho
const ehIphone = () => /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const novaChave = () => { const b = new Uint8Array(24); crypto.getRandomValues(b); return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
async function chaveEnvio(userId, trocar = false) {
  if (!trocar) {
    const { data } = await supabase.from("despesas_chaves").select("key").eq("user_id", userId).maybeSingle();
    if (data?.key) return data.key;
  }
  const key = novaChave();
  const { error } = await supabase.from("despesas_chaves").upsert({ user_id: userId, key });
  if (error) throw error;
  return key;
}
/** Rascunho recebido pelo QR e ainda não conferido (o mais novo, dentro da validade). */
async function notaQrPendente() {
  const desde = new Date(Date.now() - NOTA_QR_VALIDADE_MS).toISOString();
  const { data } = await supabase.from("despesas_notas").select("*").eq("origem", "qr").eq("confirmado", false).gte("created_at", desde).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data || null;
}
/** Imagem de "recibo digital" (a nota veio sem foto). Vira a foto de 1200 px da nota. */
async function reciboDigital(n) {
  const itens = Array.isArray(n.itens) ? n.itens : [];
  const W = 900, pd = 56, lh = 44;
  const c = document.createElement("canvas");
  c.width = W; c.height = pd * 2 + 170 + itens.length * lh + 120;
  const g = c.getContext("2d");
  g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
  const fonte = (f) => { g.font = `${f} -apple-system, Helvetica, Arial, sans-serif`; };
  let y = pd + 36;
  g.fillStyle = "#1a1a1a"; fonte("bold 38px"); g.fillText(n.loja || "Nota fiscal", pd, y, W - pd * 2);
  y += 40; g.fillStyle = "#6b7280"; fonte("26px");
  g.fillText([n.data ? fmtData(n.data) : "", n.pagamento, n.cnpj ? `CNPJ ${n.cnpj}` : ""].filter(Boolean).join(" · "), pd, y, W - pd * 2);
  y += 20; g.strokeStyle = "#e5e7eb"; g.lineWidth = 2; g.beginPath(); g.moveTo(pd, y); g.lineTo(W - pd, y); g.stroke();
  fonte("27px");
  for (const i of itens) {
    y += lh;
    const q = i.qtd && i.qtd !== "1" ? `${i.qtd} × ` : "";
    g.fillStyle = "#111827"; g.textAlign = "left"; g.fillText(`${q}${i.desc || ""}`, pd, y, W - pd * 2 - 190);
    g.textAlign = "right"; g.fillText(dinheiro(i.valor, n.moeda), W - pd, y);
  }
  y += 30; g.beginPath(); g.moveTo(pd, y); g.lineTo(W - pd, y); g.stroke();
  y += 60; fonte("bold 36px"); g.fillStyle = "#1a1a1a"; g.textAlign = "left"; g.fillText("Total", pd, y); g.textAlign = "right"; g.fillText(dinheiro(n.total, n.moeda), W - pd, y);
  y += 50; fonte("22px"); g.fillStyle = "#9ca3af"; g.textAlign = "left"; g.fillText("Lida pelo QR code da nota fiscal", pd, y);
  const out = document.createElement("canvas"); out.width = W; out.height = Math.min(c.height, y + pd);
  out.getContext("2d").drawImage(c, 0, 0);
  return await new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error("blob"))), "image/jpeg", 0.9));
}

const tipoDe = (file) => {
  const n = (file.name || "").toLowerCase();
  if (file.type === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if ((file.type || "").includes("xml") || n.endsWith(".xml")) return "xml";
  return "img";
};
const extDe = (file) => {
  const m = /\.([a-z0-9]{2,5})$/i.exec(file.name || "");
  if (m) return m[1].toLowerCase();
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/heic": "heic", "image/heif": "heif", "image/webp": "webp", "application/pdf": "pdf" })[file.type] || "jpg";
};

/* ---------------- aviso de versão nova ---------------- */
export function AvisoVersao() {
  const [nova, setNova] = useState(false);
  useEffect(() => {
    if (typeof __VERSAO__ === "undefined") return;
    let vivo = true;
    const checar = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" });
        if (!r.ok) return;
        const { versao } = await r.json();
        if (vivo && versao && versao !== __VERSAO__) setNova(true);
      } catch (e) { /* sem internet: tenta depois */ }
    };
    checar();
    const t = setInterval(checar, 5 * 60_000);
    document.addEventListener("visibilitychange", checar);
    window.addEventListener("focus", checar);
    return () => { vivo = false; clearInterval(t); document.removeEventListener("visibilitychange", checar); window.removeEventListener("focus", checar); };
  }, []);
  if (!nova) return null;
  return <button className="aviso-versao" onClick={() => window.location.reload()}><Ic n="atualizar" s={26} w={2.2} /> Nova versão · Atualizar</button>;
}

/* ---------------- app ---------------- */
export default function App() {
  const [sessao, setSessao] = useState(undefined);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSessao(data.session ?? null));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSessao(s ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  if (sessao === undefined) return <p className="loading">Abrindo…</p>;
  if (!sessao) return <Entrar />;
  if (!CONTAS.includes((sessao.user.email || "").toLowerCase())) return <SemAcesso email={sessao.user.email} />;
  return <Principal user={sessao.user} />;
}

function Entrar() {
  const [busy, setBusy] = useState(false);
  const entrar = async () => {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
    if (error) setBusy(false);
  };
  return (
    <div className="login">
      <Logo s={96} />
      <h1>Controle Despesas</h1>
      <button className="google" onClick={entrar} disabled={busy}><Google /> {busy ? "Abrindo o Google…" : "Entrar com Google"}</button>
    </div>
  );
}
function SemAcesso({ email }) {
  return (
    <div className="login">
      <Logo s={96} />
      <p className="note">A conta {email} não tem acesso a este app.</p>
      <button className="google" onClick={() => supabase.auth.signOut()}><Ic n="logout" s={22} /> Sair e usar outra conta</button>
    </div>
  );
}

function Principal({ user }) {
  const [notas, setNotas] = useState([]);
  const [ok, setOk] = useState(false);
  const [cat, setCatS] = useState(() => { try { const c = localStorage.getItem("cd_cat"); return CAT[c] ? c : "super"; } catch (e) { return "super"; } });
  const [mes, setMes] = useState(mesAtual());
  const [folha, setFolha] = useState(false);
  const [lendo, setLendo] = useState(null);   // { previa, id }
  const [form, setForm] = useState(null);     // { id, novo, dados, previa, erro }
  const [det, setDet] = useState(null);
  const [toastMsg, setToastMsg] = useState("");
  const toastT = useRef(0);
  const cancelado = useRef(null);

  const setCat = (c) => { setCatS(c); try { localStorage.setItem("cd_cat", c); } catch (e) {} };
  const toast = useCallback((m) => { setToastMsg(m); clearTimeout(toastT.current); toastT.current = setTimeout(() => setToastMsg(""), 2600); }, []);

  const carregar = useCallback(async () => {
    const { data, error } = await supabase.from("despesas_notas").select("*").eq("confirmado", true).order("data", { ascending: false }).order("created_at", { ascending: false });
    if (error) { toast("Não consegui carregar as notas."); return; }
    setNotas(data || []); setOk(true);
  }, [toast]);

  useEffect(() => {
    carregar();
    supabase.functions.invoke("despesas-nota", { body: { action: "pendentes" } }).then(() => carregar()).catch(() => {});
  }, [carregar]);

  /* ---------- resumo ---------- */
  const totalMes = useCallback((k, c) => notas.filter((n) => n.cat === c && (n.data || "").slice(0, 7) === k && moedaDe(n.moeda) === "BRL").reduce((a, n) => a + (Number(n.total) || 0), 0), [notas]);
  const resumo = useMemo(() => {
    const tot = totalMes(mes, cat);
    const ant = totalMes(somaMes(mes, -1), cat);
    const delta = ant > 0 ? Math.round(((tot - ant) / ant) * 100) : null;
    const prev = [1, 2, 3].map((i) => totalMes(somaMes(mes, -i), cat)).filter((v) => v > 0);
    const media = prev.length ? prev.reduce((a, b) => a + b, 0) / prev.length : 0;
    const acima = media > 0 && tot > media * 1.25 ? Math.round((tot / media - 1) * 100) : 0;
    const meses = [5, 4, 3, 2, 1, 0].map((i) => somaMes(mes, -i));
    const vals = meses.map((k) => totalMes(k, cat));
    const mx = Math.max(...vals, 1);
    const fora = {};
    notas.forEach((n) => { const m = moedaDe(n.moeda); if (n.cat === cat && (n.data || "").slice(0, 7) === mes && m !== "BRL") fora[m] = (fora[m] || 0) + (Number(n.total) || 0); });
    const outras = Object.entries(fora).sort((x, y) => x[0].localeCompare(y[0]));
    const totais = [...(tot > 0 || !outras.length ? [["BRL", tot]] : []), ...outras];
    return { tot, totais, delta, acima, barras: meses.map((k, i) => ({ k, v: vals[i], h: Math.max(4, Math.round((vals[i] / mx) * 64)), on: i === 5 })) };
  }, [totalMes, notas, mes, cat]);
  const lista = notas.filter((n) => n.cat === cat && (n.data || "").slice(0, 7) === mes);

  /* ---------- nota pelo QR code ---------- */
  const [esperando, setEsperando] = useState(false); // abriu o atalho e espera a nota chegar
  const [atalho, setAtalho] = useState(false);       // cartão "Configurar atalho"
  const formRef = useRef(null); formRef.current = form;
  const vistas = useRef(new Set());                  // rascunhos do QR já abertos (não abre duas vezes)
  const [lendoQr, setLendoQr] = useState(false);     // a nota chegou e o Claude ainda está lendo
  const abrirNotaQr = useCallback((n) => {
    if (n.leitura === "lendo") { setLendoQr(true); setEsperando(true); setFolha(false); return false; }
    if (vistas.current.has(n.id)) return false;
    vistas.current.add(n.id);
    setEsperando(false); setLendoQr(false); setFolha(false); setPartes(null);
    const erro = n.leitura === "erro" ? "Não consegui ler a nota pelo QR code. Preencha os dados abaixo." : "";
    setForm({ id: n.id, novo: true, origem: "qr", dados: n, previas: [], foto_path: null, fotos: [], original_path: n.original_path, qr_link: n.qr_link, erro });
    return true;
  }, []);
  const checarQr = useCallback(async () => {
    if (formRef.current || document.visibilityState === "hidden") return;
    const n = await notaQrPendente();
    if (n) abrirNotaQr(n);
  }, [abrirNotaQr]);
  useEffect(() => {
    checarQr();
    const t = setInterval(checarQr, esperando ? 4000 : 60_000);
    document.addEventListener("visibilitychange", checarQr);
    window.addEventListener("focus", checarQr);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", checarQr); window.removeEventListener("focus", checarQr); };
  }, [checarQr, esperando]);
  const lerQr = () => {
    setFolha(false);
    if (!ehIphone()) { setAtalho(true); return; }
    setLendoQr(false); setEsperando(true);
    window.location.href = ATALHO_URL;
  };

  /* ---------- nova nota ---------- */
  const [partes, setPartes] = useState(null); // [{ file, url }] fotos da mesma nota, de cima para baixo
  const escolher = (files) => {
    setFolha(false);
    const lista = Array.from(files || []);
    if (!lista.length) return;
    const naoFoto = lista.find((f) => tipoDe(f) !== "img");
    if (naoFoto) { receber([naoFoto]); return; }
    setPartes((ps) => [...(ps || []), ...lista.map((f) => ({ file: f, url: URL.createObjectURL(f) }))].slice(0, MAX_PARTES));
  };
  const fecharPartes = () => { (partes || []).forEach((p) => URL.revokeObjectURL(p.url)); setPartes(null); };

  const receber = async (files) => {
    const tipo = tipoDe(files[0]);
    const id = crypto.randomUUID();
    const previas = tipo === "img" ? files.map((f) => URL.createObjectURL(f)) : [];
    if (partes) { partes.forEach((p) => URL.revokeObjectURL(p.url)); setPartes(null); }
    cancelado.current = null;
    setLendo({ id, previa: previas[0] || null, n: files.length });
    const uid = user.id;
    const enviados = { fotos: [], inbox: [] };
    let linha;
    try {
      if (tipo === "img") {
        const fotos = [], originais = [], leituras = [];
        for (let i = 0; i < files.length; i++) {
          const f = files[i], n = i + 1;
          const [mini, ler] = await Promise.all([paraJpeg(f, MINI), paraJpeg(f, LEITURA, 0.9)]);
          const pf = `${uid}/${id}-${n}.jpg`, po = `${uid}/${id}-${n}.${extDe(f)}`, pl = `${uid}/${id}-${n}-ler.jpg`;
          const u1 = await supabase.storage.from("despesas-fotos").upload(pf, mini, { contentType: "image/jpeg" }); if (u1.error) throw u1.error; enviados.fotos.push(pf);
          const u2 = await supabase.storage.from("despesas-inbox").upload(po, f, { contentType: f.type || "image/jpeg" }); if (u2.error) throw u2.error; enviados.inbox.push(po);
          const u3 = await supabase.storage.from("despesas-inbox").upload(pl, ler, { contentType: "image/jpeg" }); if (u3.error) throw u3.error; enviados.inbox.push(pl);
          fotos.push(pf); originais.push(po); leituras.push(pl);
        }
        linha = { id, cat, data: hoje(), foto_path: fotos[0], fotos, originais, leituras, arquivo_mime: files[0].type || "image/jpeg", arquivo_tipo: "img", leitura: "lendo" };
      } else {
        const file = files[0];
        const original_path = `${uid}/${id}.${tipo === "xml" ? "xml" : extDe(file)}`;
        let foto_path = null;
        const foto = tipo === "pdf" ? await capaDoPdf(file, MINI).catch(() => null) : null;
        if (foto) {
          foto_path = `${uid}/${id}.jpg`;
          const u1 = await supabase.storage.from("despesas-fotos").upload(foto_path, foto, { contentType: "image/jpeg" }); if (u1.error) throw u1.error; enviados.fotos.push(foto_path);
        }
        const mime = tipo === "xml" ? "text/xml" : (file.type || "application/pdf");
        const u2 = await supabase.storage.from("despesas-inbox").upload(original_path, file, { contentType: mime }); if (u2.error) throw u2.error; enviados.inbox.push(original_path);
        linha = { id, cat, data: hoje(), foto_path, fotos: foto_path ? [foto_path] : [], original_path, arquivo_mime: mime, arquivo_tipo: tipo, leitura: "lendo" };
      }
      const ins = await supabase.from("despesas_notas").insert(linha);
      if (ins.error) throw ins.error;
    } catch (e) {
      if (enviados.fotos.length) supabase.storage.from("despesas-fotos").remove(enviados.fotos);
      if (enviados.inbox.length) supabase.storage.from("despesas-inbox").remove(enviados.inbox);
      setLendo(null);
      previas.forEach((u) => URL.revokeObjectURL(u));
      toast("Não consegui enviar a nota. Tente de novo.");
      return;
    }
    let dados = { cat, data: hoje(), itens: [] }, erro = "", conferencia = null;
    try {
      const { data, error } = await supabase.functions.invoke("despesas-nota", { body: { action: "ler", id } });
      if (error || !data?.ok) throw new Error(data?.error || "ler");
      dados = { ...dados, ...data.nota };
      conferencia = data.conferencia || null;
    } catch (e) {
      erro = "Não consegui ler a nota. Preencha os dados abaixo.";
    }
    if (cancelado.current === id) return;
    setLendo(null);
    setForm({ id, novo: true, dados, previas, erro, conferencia, ...linha, leituras: [] });
  };

  const caminhos = (n) => ({
    fotos: [...new Set([n.foto_path, ...(n.fotos || [])].filter(Boolean))],
    inbox: [...new Set([n.original_path, ...(n.originais || []), ...(n.leituras || [])].filter(Boolean))],
  });
  const descartar = async (f) => {
    const c = caminhos(f);
    if (c.fotos.length) await supabase.storage.from("despesas-fotos").remove(c.fotos);
    if (c.inbox.length) await supabase.storage.from("despesas-inbox").remove(c.inbox);
    await supabase.from("despesas_notas").delete().eq("id", f.id);
  };
  const cancelarLeitura = async () => {
    const l = lendo; cancelado.current = l.id; setLendo(null);
    const { data } = await supabase.from("despesas_notas").select("id,foto_path,original_path,fotos,originais,leituras").eq("id", l.id).maybeSingle();
    if (data) descartar(data);
  };
  const fecharForm = async () => {
    const f = form; setForm(null);
    (f.previas || []).forEach((u) => URL.revokeObjectURL(u));
    if (f.novo && f.id) {
      const { data } = await supabase.from("despesas_notas").select("id,foto_path,original_path,fotos,originais,leituras").eq("id", f.id).maybeSingle();
      descartar(data || f);
    }
  };

  const salvar = async (campos) => {
    const f = form;
    const corpo = { ...campos, confirmado: true, leitura: "pronto", updated_at: new Date().toISOString() };
    if (f.origem === "qr" && f.id && !f.foto_path) {
      // Nota do QR não tem foto: guarda um recibo digital como foto da nota.
      try {
        const foto = await reciboDigital({ ...f.dados, ...campos });
        const foto_path = `${user.id}/${f.id}.jpg`;
        const u1 = await supabase.storage.from("despesas-fotos").upload(foto_path, foto, { contentType: "image/jpeg", upsert: true });
        if (!u1.error) { corpo.foto_path = foto_path; corpo.fotos = [foto_path]; }
      } catch (e) { /* sem foto, segue */ }
    }
    let r;
    if (f.id) r = await supabase.from("despesas_notas").update(corpo).eq("id", f.id).select().single();
    else r = await supabase.from("despesas_notas").insert(corpo).select().single();
    if (r.error) return "Não foi possível salvar. Verifique a internet e tente de novo.";
    (f.previas || []).forEach((u) => URL.revokeObjectURL(u));
    setForm(null);
    setCat(campos.cat); setMes((campos.data || hoje()).slice(0, 7));
    if (det && det.id === r.data.id) setDet(r.data);
    toast("Nota salva");
    await carregar();
    if (f.novo && (r.data.original_path || (r.data.originais || []).length)) supabase.functions.invoke("despesas-nota", { body: { action: "drive", id: r.data.id } }).then(() => carregar()).catch(() => {});
    return "";
  };

  const apagar = async (n) => {
    const c = caminhos(n);
    if (c.fotos.length) await supabase.storage.from("despesas-fotos").remove(c.fotos);
    if (c.inbox.length) await supabase.storage.from("despesas-inbox").remove(c.inbox);
    const { error } = await supabase.from("despesas_notas").delete().eq("id", n.id);
    if (error) { toast("Não foi possível apagar"); return; }
    setDet(null); toast("Nota apagada"); carregar();
  };

  return (
    <div className="app" data-cat={cat}>
      <header className="top">
        <div className="brand"><Logo /><h1>Controle Despesas</h1>
          <button className="circ sm sair" aria-label="Sair" onClick={() => supabase.auth.signOut()}><Ic n="logout" s={22} /></button>
        </div>
        <div className="mes">
          <button className="circ" aria-label="Mês anterior" onClick={() => setMes(somaMes(mes, -1))}><Ic n="back" s={24} w={2.4} /></button>
          <strong>{cap(nomeMes(mes, { month: "long", year: "numeric" }))}</strong>
          <button className="circ" aria-label="Próximo mês" onClick={() => setMes(somaMes(mes, 1))}><Ic n="next" s={24} w={2.4} /></button>
        </div>
      </header>

      <section className="resumo" aria-live="polite">
        <div className="lbl">{CAT[cat].nome}</div>
        {resumo.totais.map(([m, v], k) => <div key={m} className={"total num" + (k ? " outra" : "")}>{k ? "+ " : ""}{dinheiro(v, m)}</div>)}
        <div className="linha">
          <span className="chip num">{resumo.delta === null ? "—" : `${resumo.delta > 0 ? "▲ " : resumo.delta < 0 ? "▼ " : ""}${Math.abs(resumo.delta)}%`}</span>
          <span>{resumo.delta === null ? "sem mês anterior" : `vs ${nomeMes(somaMes(mes, -1), { month: "long" })}`}{resumo.totais.length > 1 || resumo.totais[0][0] !== "BRL" ? " · só em R$" : ""}</span>
        </div>
        {resumo.acima > 0 && <div className="alerta"><Ic n="alerta" s={22} w={2.2} />Gasto fora do normal: {resumo.acima}% acima da média</div>}
        <div className="barras" aria-label="Últimos 6 meses">
          {resumo.barras.map((b) => (
            <button key={b.k} className={"barra" + (b.on ? " on" : "")} title={brl(b.v)} aria-label={`${nomeMes(b.k, { month: "long" })}: ${brl(b.v)}`} onClick={() => setMes(b.k)}>
              <i style={{ height: b.h }} /><span>{nomeMes(b.k, { month: "short" })}</span>
            </button>
          ))}
        </div>
      </section>

      <div className="lista">
        {lista.map((n) => (
          <button key={n.id} className="nota" onClick={() => setDet(n)}>
            <div className="ico"><Ic n={cat} s={28} /></div>
            <div className="meio"><div className="loja">{n.loja || "Sem nome"}</div><div className="dt">{fmtData(n.data)}{n.pagamento ? ` · ${n.pagamento}` : ""}</div></div>
            <div className="val num">{dinheiro(n.total, n.moeda)}</div>
          </button>
        ))}
      </div>
      {ok && lista.length === 0 && (
        <div className="vazio"><div className="ico"><Ic n={cat} s={44} /></div><b>Nenhuma nota neste mês</b><span>Toque no + para fotografar ou enviar uma nota.</span></div>
      )}

      <div className="rodape">
        <div className="fabwrap"><button className="fab" aria-label="Adicionar nota" onClick={() => setFolha(true)}><Ic n="plus" s={38} w={2.6} /></button></div>
        <nav className="tabs" aria-label="Categorias">
          {CATS.map((c) => (
            <button key={c} className="tab" data-c={c} aria-pressed={c === cat} aria-label={CAT[c].nome} onClick={() => setCat(c)}>
              <Ic n={c} s={34} />{CAT[c].curto}
            </button>
          ))}
        </nav>
      </div>

      {folha && <Folha onFechar={() => setFolha(false)} onArquivos={escolher} onQr={lerQr} onDigitar={() => { setFolha(false); setForm({ id: null, novo: false, dados: { cat, data: hoje(), itens: [] } }); }} />}
      {esperando && !form && (
        <div className="tela"><div className="in"><div className="lendo">
          <div className="spin" aria-hidden="true" />
          <b>{lendoQr ? "Lendo a nota…" : "Esperando a nota…"}</b>
          <p>{lendoQr ? "A nota chegou. Isso leva alguns segundos." : `O atalho "${ATALHO}" lê o QR code no iPhone e manda a nota para cá.`}</p>
          {!lendoQr && <a className="acao" href={ATALHO_URL}><Ic n="qr" s={26} />Abrir o atalho de novo</a>}
          {!lendoQr && <button className="linkbtn" onClick={() => setAtalho(true)}>Configurar o atalho</button>}
          <button className="mini" onClick={() => { setEsperando(false); setLendoQr(false); }}>{lendoQr ? "Deixar para depois" : "Cancelar"}</button>
        </div></div></div>
      )}
      {atalho && <Atalho user={user} onVoltar={() => setAtalho(false)} toast={toast} />}
      {lendo && (
        <div className="tela"><div className="in"><div className="lendo">
          <div className="spin" aria-hidden="true" />
          <b>Lendo a nota…</b><p>{lendo.n > 1 ? `Juntando ${lendo.n} fotos. Leva alguns segundos.` : "Isso leva alguns segundos."}</p>
          {lendo.previa && <img src={lendo.previa} alt="Nota enviada" />}
          <button className="mini" onClick={cancelarLeitura}>Cancelar</button>
        </div></div></div>
      )}
      {partes && !lendo && <Partes partes={partes} onMais={escolher} onTirar={(k) => setPartes((ps) => { URL.revokeObjectURL(ps[k].url); const r = ps.filter((_, j) => j !== k); return r.length ? r : null; })} onLer={() => receber(partes.map((p) => p.file))} onVoltar={fecharPartes} />}
      {form && <Form form={form} user={user} onVoltar={fecharForm} onSalvar={salvar} />}
      {det && !form && <Detalhe n={det} onVoltar={() => setDet(null)} onEditar={() => setForm({ id: det.id, novo: false, dados: det, foto_path: det.foto_path, fotos: det.fotos })} onApagar={() => apagar(det)} />}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
    </div>
  );
}

function Folha({ onFechar, onArquivos, onQr, onDigitar }) {
  const pegar = (e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; if (fs.length) onArquivos(fs); };
  return (
    <div className="overlay" onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="folha" role="dialog" aria-modal="true" aria-label="Nova nota">
        <div className="folha-top"><h2>Nova nota</h2><button className="circ sm" aria-label="Fechar" onClick={onFechar}><Ic n="close" s={22} w={2.4} /></button></div>
        <div className="grande tres">
          <label className="big"><Ic n="camera" s={52} w={1.8} />Foto<input className="vis" type="file" accept="image/*" capture="environment" onChange={pegar} /></label>
          <label className="big"><Ic n="arquivo" s={52} w={1.8} />Arquivo<input className="vis" type="file" multiple accept="image/*,application/pdf,.pdf,.xml,text/xml,application/xml" onChange={pegar} /></label>
          <button type="button" className="big" onClick={onQr}><Ic n="qr" s={52} w={1.8} />QR code</button>
        </div>
        <button className="linkbtn" onClick={onDigitar}>Digitar sem nota</button>
      </div>
    </div>
  );
}

function Partes({ partes, onMais, onTirar, onLer, onVoltar }) {
  const pegar = (e) => { const fs = Array.from(e.target.files || []); e.target.value = ""; if (fs.length) onMais(fs); };
  const cheio = partes.length >= MAX_PARTES;
  return (
    <div className="tela">
      <div className="in">
        <div className="barra-top"><button className="circ" aria-label="Cancelar" onClick={onVoltar}><Ic n="back" s={26} w={2.4} /></button><h2>{partes.length === 1 ? "1 foto" : `${partes.length} fotos`}</h2></div>
        <div className="partes">
          {partes.map((p, k) => (
            <div className="parte" key={p.url}>
              <img src={p.url} alt={`Parte ${k + 1}`} />
              <span className="n">{k + 1}</span>
              <button className="x" aria-label={`Tirar a parte ${k + 1}`} onClick={() => onTirar(k)}><Ic n="close" s={18} w={2.6} /></button>
            </div>
          ))}
          {!cheio && (
            <label className="parte mais"><Ic n="camera" s={40} w={1.8} /><span>Mais uma parte</span>
              <input className="vis" type="file" accept="image/*" capture="environment" onChange={pegar} /></label>
          )}
        </div>
        <p className="dica">Nota longa? Fotografe de cima para baixo, pegando um pedaço da foto anterior.</p>
      </div>
      <div className="salvar"><button type="button" onClick={onLer}><Ic n="check" s={28} w={2.6} /><span>Ler nota</span></button></div>
    </div>
  );
}

function useFotos(paths) {
  const chave = (paths || []).filter(Boolean).join("|");
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let vivo = true; setUrls([]);
    const ps = chave ? chave.split("|") : [];
    if (ps.length) supabase.storage.from("despesas-fotos").createSignedUrls(ps, 3600).then(({ data }) => { if (vivo && data) setUrls(data.map((d) => d.signedUrl).filter(Boolean)); });
    return () => { vivo = false; };
  }, [chave]);
  return urls;
}


function Form({ form, onVoltar, onSalvar }) {
  const d = form.dados || {};
  const [c, setC] = useState(CAT[d.cat] ? d.cat : "super");
  const [loja, setLoja] = useState(d.loja || "");
  const [data, setData] = useState(d.data || hoje());
  const [pag, setPag] = useState(PAGAMENTOS.includes(d.pagamento) ? d.pagamento : "Crédito");
  const [total, setTotal] = useState(d.total ? numTxt(d.total) : "");
  const [cnpj, setCnpj] = useState(d.cnpj || "");
  const ehQr = form.origem === "qr" || d.origem === "qr"; // nota do QR code é sempre em real: sem seletor
  const [moeda, setMoeda] = useState(ehQr ? "BRL" : moedaDe(d.moeda));
  const [listaMoedas, setListaMoedas] = useState(false);
  const [itens, setItens] = useState(() => (d.itens || []).map((i) => ({ desc: i.desc || "", qtd: i.qtd || "", valor: i.valor ? numTxt(i.valor) : "" })));
  const [erro, setErro] = useState(form.erro || "");
  const [busy, setBusy] = useState(false);
  const salvas = useFotos(form.previas && form.previas.length ? [] : ((form.fotos && form.fotos.length) ? form.fotos : [form.foto_path]));
  const fotos = form.previas && form.previas.length ? form.previas : salvas;
  const conf = form.conferencia;
  const mudaItem = (k, campo, v) => setItens((xs) => xs.map((x, i) => (i === k ? { ...x, [campo]: v } : x)));

  const salvar = async () => {
    setBusy(true);
    const its = itens.filter((i) => i.desc || i.valor).map((i) => ({ desc: i.desc.trim(), qtd: String(i.qtd || "").trim(), valor: Math.round(num(i.valor) * 100) / 100 }));
    let t = num(total);
    if (!t && its.length) t = its.reduce((a, i) => a + i.valor, 0);
    const e = await onSalvar({ cat: c, loja: loja.trim(), data: data || hoje(), pagamento: pag, total: Math.round(t * 100) / 100, cnpj: cnpj.trim(), itens: its, moeda: ehQr ? "BRL" : moeda });
    if (e) { setErro(e); setBusy(false); }
  };

  return (
    <div className="tela" style={{ "--c": `var(--${c})`, "--ct": `var(--${c}-t)` }}>
      <form className="in" onSubmit={(e) => e.preventDefault()}>
        <div className="barra-top">
          <button type="button" className="circ" aria-label="Voltar" onClick={onVoltar}><Ic n="back" s={26} w={2.4} /></button>
          <h2>{form.novo ? "Confira a nota" : form.id ? "Editar nota" : "Nova nota"}</h2>
        </div>
        {erro && <div className="erro">{erro}</div>}
        {form.origem === "qr" && <div className="conf"><Ic n="qr" s={20} w={2.4} /><span>Lida pelo QR code da nota fiscal{d.qr_link ? <> · <a href={d.qr_link.replace(/\|/g, "%7C")} target="_blank" rel="noopener">abrir na Sefaz</a></> : null}</span></div>}
        {fotos.length > 0 &&<div className={fotos.length > 1 ? "fileira" : ""}>{fotos.map((u, k) => <img key={u} className="thumb" src={u} alt={`Nota fiscal, parte ${k + 1}`} />)}</div>}
        <div className="cats" role="group" aria-label="Categoria">
          {CATS.map((k) => <button type="button" key={k} className="cat" data-c={k} aria-pressed={k === c} onClick={() => setC(k)}><Ic n={k} s={30} />{CAT[k].curto}</button>)}
        </div>
        <div className="cartao campos">
          <div className="campo full"><label htmlFor="fLoja">LOJA</label><input id="fLoja" value={loja} onChange={(e) => setLoja(e.target.value)} autoComplete="off" /></div>
          <div className="campo"><label htmlFor="fData">DATA</label><input id="fData" type="date" value={data} onChange={(e) => setData(e.target.value)} /></div>
          <div className="campo"><label htmlFor="fPag">PAGAMENTO</label>
            <select id="fPag" value={pag} onChange={(e) => setPag(e.target.value)}>{PAGAMENTOS.map((p) => <option key={p}>{p}</option>)}</select></div>
          {!ehQr && (
            <div className="campo full"><label id="lMoeda">MOEDA</label>
              <div className="moedas" role="group" aria-labelledby="lMoeda">
                {MOEDAS_RAPIDAS.map((m) => <button type="button" key={m} className="moeda" aria-pressed={m === moeda} aria-label={nomeMoeda(m)} onClick={() => setMoeda(m)}>{simbolo(m)}</button>)}
                {MOEDAS_RAPIDAS.includes(moeda)
                  ? <button type="button" className="moeda outra" aria-pressed="false" onClick={() => setListaMoedas(true)}>Outra</button>
                  : <button type="button" className="moeda" aria-pressed="true" aria-label={`${nomeMoeda(moeda)}. Trocar`} onClick={() => setListaMoedas(true)}>{moeda}</button>}
              </div>
            </div>
          )}
          <div className="campo full total"><label htmlFor="fTotal">TOTAL ({simbolo(moeda)})</label><input id="fTotal" className="num" inputMode="decimal" value={total} onChange={(e) => setTotal(e.target.value)} autoComplete="off" /></div>
          <div className="campo full"><label htmlFor="fCnpj">CNPJ</label><input id="fCnpj" inputMode="numeric" value={cnpj} onChange={(e) => setCnpj(e.target.value)} autoComplete="off" /></div>
        </div>
        <div className="cartao">
          <div className="itens-h"><b>Itens</b><button type="button" className="mini" onClick={() => setItens((xs) => [...xs, { desc: "", qtd: "1", valor: "" }])}><Ic n="plus" s={18} w={2.6} />Item</button></div>
          <Conferencia itens={itens} total={total} conf={conf} moeda={moeda} />
          {itens.map((i, k) => (
            <div className="item" key={k}>
              <input aria-label="Descrição" value={i.desc} onChange={(e) => mudaItem(k, "desc", e.target.value)} />
              <input aria-label="Quantidade" value={i.qtd} onChange={(e) => mudaItem(k, "qtd", e.target.value)} />
              <input aria-label="Valor" className="num" inputMode="decimal" value={i.valor} onChange={(e) => mudaItem(k, "valor", e.target.value)} />
              <button type="button" className="x" aria-label="Remover item" onClick={() => setItens((xs) => xs.filter((_, j) => j !== k))}><Ic n="close" s={20} w={2.4} /></button>
            </div>
          ))}
        </div>
      </form>
      {listaMoedas && <Moedas atual={moeda} onEscolher={(m) => { setMoeda(m); setListaMoedas(false); }} onFechar={() => setListaMoedas(false)} />}
      <div className="salvar"><button type="button" onClick={salvar} disabled={busy}><Ic n="check" s={28} w={2.6} /><span>{busy ? "Salvando…" : "Salvar"}</span></button></div>
    </div>
  );
}

/** Cartão "Configurar o atalho": endereço e chave para o atalho "Enviar ao Despesas" no app Atalhos. */
function Atalho({ user, onVoltar, toast }) {
  const [chave, setChave] = useState("");
  const [armado, setArmado] = useState(false);
  useEffect(() => { chaveEnvio(user.id).then(setChave).catch(() => toast("Não consegui criar a chave")); }, [user.id, toast]);
  useEffect(() => { if (!armado) return; const t = setTimeout(() => setArmado(false), 4000); return () => clearTimeout(t); }, [armado]);
  const copiar = async (txt, nome) => { try { await navigator.clipboard.writeText(txt); toast(`${nome} copiado`); } catch (e) { toast("Não consegui copiar"); } };
  const trocar = async () => { if (!armado) { setArmado(true); return; } try { setChave(await chaveEnvio(user.id, true)); setArmado(false); toast("Nova chave criada"); } catch (e) { toast("Não consegui trocar a chave"); } };
  return (
    <div className="tela">
      <div className="in">
        <div className="barra-top"><button className="circ" aria-label="Voltar" onClick={onVoltar}><Ic n="back" s={26} w={2.4} /></button><h2>Nota pelo QR code</h2></div>
        <div className="cartao passos">
          <p>A Sefaz só abre a nota no celular. O atalho <b>"{ATALHO}"</b> do app Atalhos lê o QR code, pega a nota e manda para cá.</p>
          <ol>
            <li>No app <b>Atalhos</b>, duplique o atalho <b>"Enviar ao Evoque"</b> e renomeie para <b>"{ATALHO}"</b>.</li>
            <li>Na ação <b>"Obter conteúdo do URL"</b> que envia a nota (POST), troque o endereço e a chave <b>k</b> pelos de baixo.</li>
            <li>Volte aqui e toque em <b>QR code</b>.</li>
          </ol>
        </div>
        <div className="cartao">
          <div className="itens-h"><b>Endereço</b><button type="button" className="mini" onClick={() => copiar(NFCE_URL, "Endereço")}><Ic n="copiar" s={18} w={2.2} />Copiar</button></div>
          <code className="chave">{NFCE_URL}</code>
        </div>
        <div className="cartao">
          <div className="itens-h"><b>Chave (k)</b><button type="button" className="mini" onClick={() => copiar(chave, "Chave")} disabled={!chave}><Ic n="copiar" s={18} w={2.2} />Copiar</button></div>
          <code className="chave">{chave || "…"}</code>
        </div>
        <div className="acoes">
          <a className="acao" href={ATALHO_URL}><Ic n="qr" s={24} />Testar o atalho</a>
          <button className={"acao perigo" + (armado ? " confirma" : "")} onClick={trocar}><Ic n="atualizar" s={24} />{armado ? "Tocar de novo" : "Nova chave"}</button>
        </div>
      </div>
    </div>
  );
}

/** Lista de todas as moedas (botão "Outra"): busca por nome, código ou símbolo; um toque escolhe. */
function Moedas({ atual, onEscolher, onFechar }) {
  const todas = useMemo(todasMoedas, []);
  const [q, setQ] = useState("");
  const b = semAcento(q.trim());
  const vistas = b ? todas.filter((m) => semAcento(`${m.nome} ${m.c} ${m.simb}`).includes(b)) : todas;
  return (
    <div className="overlay cima" onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div className="folha alta" role="dialog" aria-modal="true" aria-label="Escolher a moeda">
        <div className="folha-top"><h2>Moeda</h2><button type="button" className="circ sm" aria-label="Fechar" onClick={onFechar}><Ic n="close" s={22} w={2.4} /></button></div>
        <input className="busca" type="search" placeholder="Buscar" aria-label="Buscar moeda" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        <div className="moedas-lista">
          {vistas.map((m) => (
            <button type="button" key={m.c} className="linha-moeda" aria-pressed={m.c === atual} onClick={() => onEscolher(m.c)}>
              <b>{m.simb}</b><span>{m.nome}</span><i>{m.c}</i>
            </button>
          ))}
          {vistas.length === 0 && <p className="dica">Nenhuma moeda com esse nome.</p>}
        </div>
      </div>
    </div>
  );
}

function Conferencia({ itens, total, conf, moeda }) {
  const soma = itens.reduce((a, i) => a + num(i.valor), 0);
  const t = num(total);
  if (!itens.length || !t) return null;
  const difere = Math.abs(soma - t) > 0.05;
  const qtdNota = conf?.qtd_itens_nota || 0;
  const faltam = qtdNota > 0 && qtdNota !== itens.length;
  const xxx = itens.filter((i) => /xxx/i.test(i.desc || "")).length;
  return (
    <div className={"conf" + (difere || faltam || xxx ? " ruim" : "")}>
      <Ic n={difere || faltam || xxx ? "alerta" : "check"} s={20} w={2.4} />
      <span>{itens.length} itens · soma {dinheiro(soma, moeda)}{difere ? ` · total ${dinheiro(t, moeda)}` : ""}{faltam ? ` · a nota diz ${qtdNota} itens` : ""}{xxx ? ` · ${xxx} ${xxx > 1 ? "linhas" : "linha"} com xxx` : ""}</span>
    </div>
  );
}

function Detalhe({ n, onVoltar, onEditar, onApagar }) {
  const fotos = useFotos((n.fotos && n.fotos.length) ? n.fotos : [n.foto_path]);
  const [armado, setArmado] = useState(false);
  // O original sai da caixa de entrada quando vai ao Drive: enquanto não houver link do Drive, confere a nota de novo
  // a cada 3 s para o botão nunca apontar para um arquivo que já foi apagado.
  const [drive, setDrive] = useState(n.drive_link || null);
  const [temp, setTemp] = useState(null);
  useEffect(() => {
    setDrive(n.drive_link || null); setTemp(null);
    if (n.drive_link) return;
    let vivo = true, t, vezes = 0;
    const ver = async () => {
      const { data } = await supabase.from("despesas_notas").select("drive_link,original_path,originais").eq("id", n.id).maybeSingle();
      if (!vivo) return;
      if (data && data.drive_link) { setDrive(data.drive_link); setTemp(null); return; }
      const orig = data && (data.original_path || (data.originais || [])[0]);
      if (!orig) { setTemp(null); return; }
      const s = await supabase.storage.from("despesas-inbox").createSignedUrl(orig, 3600);
      if (!vivo) return;
      setTemp((s.data && s.data.signedUrl) || null);
      if (++vezes < 60) t = setTimeout(ver, 3000);
    };
    ver();
    return () => { vivo = false; clearTimeout(t); };
  }, [n]);
  const original = drive || temp;
  useEffect(() => { if (!armado) return; const t = setTimeout(() => setArmado(false), 4000); return () => clearTimeout(t); }, [armado]);
  const its = n.itens || [];
  return (
    <div className="tela" style={{ "--c": `var(--${n.cat})`, "--ct": `var(--${n.cat}-t)` }}>
      <div className="in">
        <div className="barra-top"><button className="circ" aria-label="Voltar" onClick={onVoltar}><Ic n="back" s={26} w={2.4} /></button><h2>Nota</h2></div>
        <div className="cartao det-head">
          <div className="loja">{n.loja || "Sem nome"}</div>
          <div className="sub">{[fmtData(n.data), n.pagamento, n.cnpj ? `CNPJ ${n.cnpj}` : ""].filter(Boolean).join(" · ")}</div>
          <div className="val num">{dinheiro(n.total, n.moeda)}</div>
        </div>
        {its.length > 0 && (
          <div className="cartao">
            {its.map((i, k) => <div className="ditem" key={k}><div className="q num">{i.qtd || "1"}</div><div className="d">{i.desc}</div><div className="v num">{dinheiro(i.valor, n.moeda)}</div></div>)}
          </div>
        )}
        {fotos.map((u, k) => <a key={u} href={u} target="_blank" rel="noopener"><img className="thumb" src={u} alt={`Foto da nota, parte ${k + 1}`} /></a>)}
        <div className="acoes">
          {n.qr_link && <a className="acao" href={n.qr_link.replace(/\|/g, "%7C")} target="_blank" rel="noopener"><Ic n="qr" s={24} />Nota na Sefaz</a>}
          {original && <a className="acao" href={original} target="_blank" rel="noopener"><Ic n="ext" s={24} />{drive ? "Original no Drive" : "Ver original"}</a>}
          <button className="acao" onClick={onEditar}><Ic n="edit" s={24} />Editar</button>
          <button className={"acao perigo" + (armado ? " confirma" : "")} onClick={() => (armado ? onApagar() : setArmado(true))}><Ic n="trash" s={24} />{armado ? "Tocar de novo" : "Apagar"}</button>
        </div>
      </div>
    </div>
  );
}
