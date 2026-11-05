import json, re, subprocess, sys
H, S = sys.argv[1], sys.argv[2]
pins = json.load(open(f"{S}/pins.json"))
src = open(f"{H}/USER_GUIDE.src.html").read()
def pinhtml(m):
    name = m.group(1); v = pins[name]
    return "".join(f'<span class="pin" aria-hidden="true" style="left:{p["x"]}%;top:{p["y"]}%">{p["n"]}</span>' for p in v["pins"])
html = re.sub(r"<!--PINS:([\w-]+)-->", pinhtml, src)
pages = json.loads(sys.argv[3]) if len(sys.argv) > 3 else {}
html = re.sub(r'<td class="pg" data-pg="(\w+)"></td>', lambda m: f'<td class="pg" data-pg="{m.group(1)}">{pages.get(m.group(1), "00")}</td>', html)
open(f"{H}/USER_GUIDE.html", "w").write(html)
print("built", "pins:", html.count('class="pin"'), "pages:", pages)
