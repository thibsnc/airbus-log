# ACI LOG: notes for Claude

- `index.html` is the single source of the app (GitHub Pages, installed on the owner's iPhone).
- After every change to `index.html`: push to `main` (the Actions workflow republishes the site),
  then run `python3 scripts/to_preview.py` and republish the preview with the Artifact tool at
  https://claude.ai/artifact/XxnyVKZDYKVChvHfioBZpp so the owner sees it beside the chat.
- The preview runs the same code in "IN_CLAUDE" mode and reads roster/METAR/TAF from the artifact's
  own store, fed by an hourly scheduled task. The phone version reads encrypted `data.json`.
- Shared version: https://aci-log.netlify.app serves the same files plus `netlify/functions` (roster and
  METAR/TAF relay, same origin). Colleagues paste their own Aircalin iCal link; it stays on their device.
  The owner's key mode (encrypted `data.json` on GitHub Pages) still works.
  The owner's app may also run in link mode on GitHub Pages: it then calls the Netlify relays cross-origin,
  so /api/roster allows https://thibsnc.github.io and /api/wx allows any origin (CORS). Keep that when editing them.
- Netlify: the owner upgraded to a paid plan on 2026-10-20 (695 credits left that day); 15 credits per production deploy. `netlify.toml` skips every build unless the commit message contains `[netlify]`.
  Only add `[netlify]` when the owner asks to update the shared version (colleagues), not on routine changes.
  ALWAYS ASK FIRST: even when a change looks like it needs the shared version (server functions, a fix for colleagues),
  finish it on the owner's app, then ask "Je publie pour les collègues (15 crédits) ?" and wait for a yes.
  Never push a `[netlify]` commit on your own initiative.
  After each `[netlify]` deploy, tell the owner it cost 15 credits and how many remain this month
  (read it with the Netlify connector when connected; otherwise say where to look: Team settings → Billing → Usage).
  Then write the published version to the preview's store (ArtifactData set `meta/shared` = {n, date} from
  version.json): the preview cannot fetch aci-log.netlify.app itself.
- Usage tracking (shared version only): on aci-log.netlify.app, after the roster link, the app asks first/last name
  once (stored as `who`), then POSTs /api/usage at most every 6 h (device id, name, trigram, version; never the link).
  `netlify/functions/usage.mjs` keeps one Netlify Blobs record per device. The owner's Réglages lists users via GET
  with header x-admin = SHA-256("aci-log-admin:"+access key) first 24 hex chars, checked against the Netlify env var
  ADMIN_CODE (the owner sets it; changing it needs a `[netlify]` deploy). package.json holds @netlify/blobs.
- Flight reminders (Réglages → Alertes): Web Push. The app subscribes (VAPID key from GET /api/push?key) and POSTs
  {id, subscription, items:[{at,title,body,tag}]} to /api/push (one item per duty, before the first check-in);
  `netlify/functions/push-send.mjs` (scheduled every 5 min) sends due items. Encryption/VAPID are hand-written in
  `netlify/lib/webpush.mjs` (checked against the RFC 8291 test vector); VAPID keys live in Netlify Blobs ("push/vapid").
  iPhone: only for the app installed on the home screen, iOS 16.4+. Push changes need a `[netlify]` deploy.
- Family view (Réglages → Famille): the app POSTs a simplified schedule (flight duties with route, flight numbers and
  times, layovers, ground days, days off; never crew names or the roster link) to /api/family with a public token t and a
  private key k (only SHA-256(k) is stored, Netlify Blobs store "family"). `famille.html#t=…` reads it (GET) and computes
  "where is he now / back home at". Synced on every roster change. Changes to it need a `[netlify]` deploy.
- Version shown in Réglages: run `python3 scripts/bump.py "Précis : titre" "Phrase simple et brève"` once per change set to index.html
  (the second argument is the plain one-line description users read first, in "tu", no jargon; everyone can tap their version to see the list)
  (updates APP_VERSION, adds the line to CHANGELOG, shown when the owner taps his version, and writes version.json).
  Write it for colleagues: they see it in a "Nouveautés" sheet after updating. Add `--admin` for owner-only changes (hidden from them). The owner's app compares it with https://aci-log.netlify.app/version.json.
- Before every push, verify: fetch the roster from the artifact store (ArtifactData get `roster/current`,
  `out_dir` in the scratchpad), save its `ics` field to a scratch .ics file, run `python3 scripts/verify.py <file.ics>`.
  It must end with "OK" (no JavaScript error); read the per-flight times and the integrity report, fix anything wrong.
  Never put the roster file in the repo.
- The app itself re-runs `checkRoster()` on every roster update and shows the result under the summary tiles.
- Never commit the roster link or the access key: they live only in GitHub Actions secrets.
- Friends (Amis tab, owner and colleagues): friend requests through `netlify/functions/friends.mjs` (/api/friends).
  Each phone has an ECDH P-256 key pair (private key stays in localStorage "fk") and a device secret ("dsec"; its SHA-256
  is kept in the users record by usage.mjs, which then refuses pings with another secret). On acceptance the phone sends
  its roster link AES-GCM-encrypted for the requester only; "both ways" makes the requester's phone deliver its own link
  the same way. The server (Blobs store "friends": q-<to>-<from> requests, d-<to>-<from> ciphertexts) never sees a link.
  Notifications go through the push store when the person turned alerts on; the app also shows a pop-up and a badge.
  A friend opens on his calendar only. Adding by roster link remains as a secondary option. Changes need a `[netlify]` deploy.
- PILOTLOG export (Logbook → Export → PILOTLOG): an iCal file in the Aircalin feed format (ALEXIS), real OUT/IN
  written into the Departure/Arrival lines, shared with the iOS share sheet → "Import to PILOTLOG" → CONVERT
  (PILOTLOG Settings → Airline = Aircalin, interface ALEXIS). Checked by the owner on 2026-10-26: accepted.
  Keep the iCal event identical to the feed except the real times. The owner had the web Import Wizard (CSV) method
  and the "last file" card removed on 2026-10-26: do not bring them back unless he asks.
- The owner writes in French and uses an iPhone set to English: give iOS labels in English.
- `energie/` is a separate app (Suivi énergie Shark 6: fuel fill-ups, EV charging estimate, charge history), published by
  the same workflow at https://thibsnc.github.io/airbus-log/energie/ (build-site.mjs copies the folder; ACI LOG's sw.js ignores
  /energie/). It keeps its data on the phone (localStorage "energie-db-v1", same calls as Claude's artifact database) and is
  also the Claude artifact https://claude.ai/artifact/3vfKQVx5bMSbScKbj84xWu (same file, real database there: run
  `python3 scripts/energie_to_artifact.py` and publish the output). Charge notifications reuse /api/push on aci-log.netlify.app
  with id "energie-…" (no function change, no [netlify] deploy needed). Changes to energie/ do not need bump.py or verify.py; run `python3 scripts/energie_bump.py` once per change set
  to energie/index.html instead (version shown at the bottom of its Réglages, with "Mettre à jour" when version.json is newer).
  A charge ends by itself at 100 % (or on Terminer): it goes to the charge history and to Dépenses as an electric fill-up
  "Charge maison" with home:true (home price per kWh in Réglages, default 46 XPF); Dépenses splits Maison / Bornes / Essence.
  Photos: in the installed app they are read on the phone with Tesseract.js (as in ACI LOG): readChargeScreen finds the car
  screen, straightens it and reads fixed regions of the BYD charge page (% middle, power bottom left, time left right, clock top
  left; checked on the owner's 2026-12-01 19:55 photo: 84 %, 1.9 kW, 2 h 48); readReceipt for tickets. In the artifact, Claude reads them.
  Charging speed is learned across charges (localStorage "energie-learn", in the export): per power, efficiency below 80 % and
  80-100 %; each Corriger % / photo adds a sample (real progress since the last reading, weight = hours; car's time left, weight 1).
  The Maison sheet (tap the Maison tile) shows kWh/100 km from consecutive charges that have the odometer (battery % used,
  plus public charges in between at 0.93), rejecting > 12 km/kWh (engine ran).
- Énergie mailbox (Claude → the owner's installed Énergie app, no Netlify): `energie/inbox.json` is published with the site and
  polled by the app (on open, when it comes back to the foreground, every minute). Each message is encrypted for the phone's
  own public key (ECDH P-256 + HKDF + AES-GCM), so the public file reveals nothing; `energie/box-keys.json` holds only public keys.
  Register the phone once with `node scripts/energie_send.mjs --add "<code EK1.… the owner pastes>"`, then send updates with
  `node scripts/energie_send.mjs payload.json` and push to main (live in ~2 min). When the owner sends a photo of the car's charge
  screen: payload `{msg, charge:{startPct, startAt: time of the photo in ms, power, eff}}` with
  eff = ((100−pct)/100 × 29.58) / (minutes left / 60) / kW (keep it only if 0.8–1). The app applies a charge reading only if it
  is newer than its own; `pleins:[{id,data}]` adds fill-ups (e.g. from a receipt photo), `del:[id]` removes them.
- Home charger control (Borne maison, Charge tab): the owner's AFEEV charger is a Tuya (Smart Life) device. `netlify/functions/tuya.mjs`
  (/api/tuya) is a relay that signs Tuya Cloud v2 requests (HMAC-SHA256, scheme verified against the reference impl) and keeps the
  secret server-side. GET returns {ok, online, state} via /v1.0/devices/{id} (online flag + status map), so the app can show connected / hors ligne (Tuya returns last-known DPs even when the charger is powered off, so online is what tells them apart). POST {on:bool} toggles DP `switch`, POST {current:6|8|10|13|16} sets DP `charge_cur_set`.
  Env vars on Netlify: TUYA_ID, TUYA_SECRET, TUYA_DEVICE, TUYA_REGION (= eu). The real values live ONLY in Netlify env, never in the repo:
  Netlify's secrets scanner fails the build if an env var's value appears in any repo file or build output (it caught the device id here once).
  TUYA_DEVICE and TUYA_REGION are listed in SECRETS_SCAN_OMIT_KEYS in netlify.toml (non-secret identifiers); TUYA_ID/TUYA_SECRET stay scanned. CORS limited to the owner origin.
  The app's Borne card polls it; it stays hidden unless the relay answers ok. DPs: switch, charge_cur_set, work_state, power_total,
  forward_energy_total & charge_energy_once (0.01 kWh), temp_current. Changes to tuya.mjs need a `[netlify]` deploy.
