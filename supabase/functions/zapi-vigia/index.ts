// Vigia da Z-API: confere se o WhatsApp da casa está conectado e grava o resultado em zapi_status.
// Só leitura na Z-API (GET /status e GET /queue). Chamado pelo pg_cron (x-cron-secret).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

async function get(url: string, clientToken: string): Promise<unknown> {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { "Client-Token": clientToken }, signal: ctrl.signal });
    return await res.json();
  } finally {
    clearTimeout(t);
  }
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("CRON_SECRET");
  if (!secret || req.headers.get("x-cron-secret") !== secret) return json({ error: "Unauthorized" }, 401);

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const instanceId = Deno.env.get("ZAPI_INSTANCE_ID");
  const token = Deno.env.get("ZAPI_TOKEN");
  const clientToken = Deno.env.get("ZAPI_CLIENT_TOKEN");

  let connected: boolean | null = null;
  let queue: number | null = null;
  let detail: string | null = null;

  if (!instanceId || !token || !clientToken) {
    detail = "Z-API não configurada";
  } else {
    const base = `https://api.z-api.io/instances/${instanceId}/token/${token}`;
    try {
      const s = await get(`${base}/status`, clientToken) as Record<string, unknown>;
      if (typeof s?.connected === "boolean") {
        connected = s.connected;
        if (!connected && typeof s.error === "string") detail = s.error.slice(0, 200);
      } else {
        detail = "resposta inesperada da Z-API";
      }
    } catch (e) {
      detail = `status: ${e instanceof Error ? e.message : "erro"}`.slice(0, 200);
    }
    try {
      const q = await get(`${base}/queue?page=1&pageSize=100`, clientToken);
      if (Array.isArray(q)) queue = q.length;
    } catch (_) { /* fila é só informativa */ }
  }

  const { error } = await db.from("zapi_status").insert({ connected, queue, detail });
  if (error) return json({ error: error.message }, 500);
  await db.from("zapi_status").delete().lt("checked_at", new Date(Date.now() - 30 * 86400000).toISOString());
  return json({ connected, queue, detail });
});

