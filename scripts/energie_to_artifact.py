"""Build the Claude artifact version of energie/index.html (same app, without the home-screen links)."""
import re, sys
src = open("energie/index.html", encoding="utf-8").read()
out = re.sub(r'\n<link rel="(manifest|apple-touch-icon)"[^>]*>', "", src)
dest = sys.argv[1] if len(sys.argv) > 1 else "/tmp/energie-artifact.html"
open(dest, "w", encoding="utf-8").write(out)
print("written", dest)
