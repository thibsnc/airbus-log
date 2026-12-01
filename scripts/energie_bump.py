"""Énergie app: one version per published change. Run once per change set to energie/index.html.
Increments APP_V in energie/index.html, stamps the date (Nouméa time) and writes energie/version.json,
which the installed app compares with its own to offer "Mettre à jour"."""
import json, re, datetime, pathlib
root = pathlib.Path(__file__).resolve().parent.parent / "energie"
p = root / "index.html"; s = p.read_text(encoding="utf-8")
m = re.search(r"var APP_V=(\d+),APP_D='[^']*';", s)
n = int(m.group(1)) + 1
d = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=11))).strftime("%Y-%m-%dT%H:%M")
s = s[:m.start()] + f"var APP_V={n},APP_D='{d}';" + s[m.end():]
p.write_text(s, encoding="utf-8")
(root / "version.json").write_text(json.dumps({"v": n, "label": f"1.{n}", "date": d}) + "\n", encoding="utf-8")
print(f"Énergie version 1.{n} · {d}")
