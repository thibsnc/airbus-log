// Claude's mailbox for the Énergie app (energie/inbox.json, published with the site).
// Each message is encrypted for the phone's public key (ECDH P-256 + HKDF-SHA256 + AES-GCM), so the public file reveals nothing.
//   node scripts/energie_send.mjs --add "EK1.<public key>"   register the phone (the owner copies the code from Réglages)
//   node scripts/energie_send.mjs payload.json               encrypt payload.json for every registered phone and append it
// Payload: { msg?, charge?: {startPct, startAt (ms, time of the reading), power?, eff?, plugPct?, plugAt?, active?},
//            pleins?: [{id, data}], del?: [id] }   (the app applies a charge reading only if it is newer than its own)
import { readFile, writeFile } from "node:fs/promises";
import { webcrypto as wc } from "node:crypto";
const sub = wc.subtle, DIR = new URL("../energie/", import.meta.url);
const b64u = (b) => Buffer.from(b).toString("base64url"), unb64u = (s) => new Uint8Array(Buffer.from(s, "base64url"));
const load = async (f, d) => { try { return JSON.parse(await readFile(new URL(f, DIR), "utf8")); } catch { return d; } };
const save = (f, o) => writeFile(new URL(f, DIR), JSON.stringify(o, null, 1) + "\n");
const fpOf = async (pub) => b64u(await sub.digest("SHA-256", unb64u(pub))).slice(0, 16);

const keys = await load("box-keys.json", { keys: [] });
const box = await load("inbox.json", { v: 1, to: [], items: [] });
const arg = process.argv[2];
if (arg === "--add") {
  const m = /EK1\.([A-Za-z0-9_-]{80,100})/.exec(process.argv.slice(3).join(" "));
  if (!m) throw new Error("code not recognised");
  const pub = m[1], raw = unb64u(pub);
  await sub.importKey("raw", raw, { name: "ECDH", namedCurve: "P-256" }, true, []); // throws if not a P-256 point
  const fp = await fpOf(pub);
  if (!keys.keys.some((k) => k.fp === fp)) keys.keys.push({ pub, fp, added: new Date().toISOString() });
  box.to = keys.keys.map((k) => k.fp);
  await save("box-keys.json", keys); await save("inbox.json", box);
  console.log("registered", fp, "phones:", box.to.length);
} else if (arg) {
  if (!keys.keys.length) throw new Error("no phone registered");
  const payload = JSON.parse(await readFile(arg, "utf8")), pt = new TextEncoder().encode(JSON.stringify(payload));
  const id = "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  for (const k of keys.keys) {
    const eph = await sub.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const epk = new Uint8Array(await sub.exportKey("raw", eph.publicKey));
    const peer = await sub.importKey("raw", unb64u(k.pub), { name: "ECDH", namedCurve: "P-256" }, false, []);
    const bits = await sub.deriveBits({ name: "ECDH", public: peer }, eph.privateKey, 256);
    const ikm = await sub.importKey("raw", bits, "HKDF", false, ["deriveKey"]);
    const aes = await sub.deriveKey({ name: "HKDF", hash: "SHA-256", salt: epk, info: new TextEncoder().encode("energie-box v1") }, ikm, { name: "AES-GCM", length: 256 }, false, ["encrypt"]);
    const iv = wc.getRandomValues(new Uint8Array(12));
    const ct = await sub.encrypt({ name: "AES-GCM", iv }, aes, pt);
    box.items.push({ id, to: k.fp, at: new Date().toISOString(), epk: b64u(epk), iv: b64u(iv), ct: b64u(ct) });
  }
  box.items = box.items.slice(-30); box.to = keys.keys.map((k) => k.fp);
  await save("inbox.json", box);
  console.log("queued", id, "for", keys.keys.length, "phone(s)");
} else console.log("usage: --add <code> | <payload.json>");
