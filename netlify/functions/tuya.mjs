// Relay to the Tuya Cloud for the owner's home EV charger (AFEEV, paired in Smart Life / Tuya).
// The owner's app reads the charger and sends commands; the Tuya secret never leaves Netlify.
//   GET  /api/tuya                        → { ok, state:{ work_state, switch, charge_cur_set, power_total, ... } }
//   POST /api/tuya { on: true|false }     → start / stop charging  (DP "switch")
//   POST /api/tuya { current: 6|8|10|13|16 } → set charging current (DP "charge_cur_set")
// Both may be combined. On success the fresh state is returned so the app updates at once.
// Secrets live only in Netlify env vars: TUYA_ID, TUYA_SECRET, TUYA_DEVICE, optional TUYA_REGION (default "eu").
// Signature per Tuya Cloud v2 (same scheme tinytuya uses): sign = HMAC-SHA256(client_id + token + t + stringToSign, secret).
import crypto from "node:crypto";

const REGION = process.env.TUYA_REGION || "eu";
const BASE = `https://openapi.tuya${REGION}.com`;
const ID = process.env.TUYA_ID, SECRET = process.env.TUYA_SECRET, DEVICE = process.env.TUYA_DEVICE;
const OWNER = "https://thibsnc.github.io";
const AMPS = [6, 8, 10, 13, 16];

const sha256 = (s) => crypto.createHash("sha256").update(s, "utf8").digest("hex");
const hmac = (s) => crypto.createHmac("sha256", SECRET).update(s, "utf8").digest("hex").toUpperCase();

function headersFor(method, path, body, token) {
  const t = Date.now().toString();
  const stringToSign = `${method}\n${sha256(body || "")}\n\n${path}`;
  const h = { client_id: ID, t, sign_method: "HMAC-SHA256", sign: hmac(ID + (token || "") + t + stringToSign) };
  if (token) h.access_token = token;
  if (body) h["Content-Type"] = "application/json";
  return h;
}
async function tuya(method, path, bodyObj, token) {
  const body = bodyObj ? JSON.stringify(bodyObj) : "";
  const r = await fetch(BASE + path, { method, headers: headersFor(method, path, body, token), body: body || undefined });
  const j = await r.json().catch(() => ({}));
  if (!j || j.success !== true) throw new Error((j && (j.msg || j.code)) ? `${j.code || ""} ${j.msg || ""}`.trim() : "tuya " + r.status);
  return j.result;
}
async function deviceInfo(token) {
  const r = await tuya("GET", `/v1.0/devices/${DEVICE}`, null, token);
  const m = {};
  for (const s of (r.status || [])) m[s.code] = s.value;
  return { online: r.online === true, state: m };
}

export default async (req) => {
  const origin = req.headers.get("origin");
  const cors = { "Access-Control-Allow-Origin": OWNER, "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "content-type", "Vary": "Origin" };
  const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...cors, "Access-Control-Max-Age": "86400" } });
  if (!ID || !SECRET || !DEVICE) return json({ error: "not configured" }, 500);
  try {
    const token = (await tuya("GET", "/v1.0/token?grant_type=1", null, "")).access_token;
    if (req.method === "GET") {
      const d = await deviceInfo(token);
      const props = {};
      try { const p = await tuya("GET", `/v2.0/cloud/thing/${DEVICE}/shadow/properties`, null, token); for (const s of (p.properties || [])) props[s.code] = s.value; } catch (_) {}
      return json({ ok: true, online: d.online, state: { ...d.state, ...props } });
    }
    if (req.method === "POST") {
      let b; try { b = await req.json(); } catch { return json({ error: "bad json" }, 400); }
      const commands = [];
      if (typeof b.on === "boolean") commands.push({ code: "switch", value: b.on });
      if (b.current != null) {
        const cur = Math.round(Number(b.current));
        if (!AMPS.includes(cur)) return json({ error: "bad current" }, 400);
        commands.push({ code: "charge_cur_set", value: cur });
      }
      if (!commands.length) return json({ error: "no command" }, 400);
      await tuya("POST", `/v1.0/devices/${DEVICE}/commands`, { commands }, token);
      const d = await deviceInfo(token); return json({ ok: true, online: d.online, state: d.state });
    }
    return json({ error: "method" }, 405);
  } catch (e) {
    return json({ error: String((e && e.message) || e) }, 502);
  }
};

export const config = { path: "/api/tuya" };
