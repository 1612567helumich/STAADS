"""Visor para iPad: un solo script en línea (three.js + visor empaquetados con esbuild, sin importmap ni módulos
data:), planos en WebP sin pérdida y ajustes táctiles. El comportamiento del visor no cambia.
usage: build_ipad.py SRC.html DST.html WORKDIR ESBUILD
"""
import base64
import json
import re
import subprocess
import sys
from io import BytesIO
from pathlib import Path

from PIL import Image

SRC, DST, WORK, ESBUILD = sys.argv[1:5]
work = Path(WORK); work.mkdir(parents=True, exist_ok=True)
t = open(SRC, encoding="utf-8").read()

# 1) three.js y complementos desde el importmap
m_im = re.search(r'<script type="importmap">(.*?)</script>\n?', t, re.S)
imports = json.loads(m_im.group(1))["imports"]
files = {"three": "three.module.js", "three/addons/controls/OrbitControls.js": "OrbitControls.js",
         "three/addons/renderers/CSS2DRenderer.js": "CSS2DRenderer.js"}
for spec, name in files.items():
    head, b64 = imports[spec].split(",", 1)
    assert head.startswith("data:text/javascript;base64"), head
    code = base64.b64decode(b64).decode("utf-8")
    code = code.replace("from 'three'", "from './three.module.js'").replace('from "three"', 'from "./three.module.js"')
    (work / name).write_text(code, encoding="utf-8")

# 2) código del visor
m_app = re.search(r'<script type="module">(.*?)</script>', t, re.S)
app = m_app.group(1)
for spec, name in files.items():
    app = app.replace(f"from '{spec}'", f"from './{name}'")
assert "from 'three" not in app
# en pantallas táctiles la simbología arranca cerrada (solo la pestaña); con × se quita del todo
old_l = "if (stage.clientHeight < 640 || stage.clientWidth < 720) $('#legend').open = false;"
assert app.count(old_l) == 1
app = app.replace(old_l, "if (stage.clientHeight < 640 || stage.clientWidth < 720 || window.matchMedia('(pointer: coarse)').matches) $('#legend').open = false;")
(work / "app.js").write_text(app, encoding="utf-8")
out = work / "bundle.js"
subprocess.run([ESBUILD, str(work / "app.js"), "--bundle", "--format=esm", "--minify", "--target=es2020,safari15",
                "--legal-comments=inline", f"--outfile={out}", "--log-level=warning"], check=True)
bundle = out.read_text(encoding="utf-8").replace("</script", "<\\/script")

# 3) planos: PNG -> WebP sin pérdida
def to_webp(mm):
    raw = base64.b64decode(mm.group(2))
    bio = BytesIO(); Image.open(BytesIO(raw)).convert("RGB").save(bio, "WEBP", lossless=True, method=6)
    return f'"{mm.group(1)}": "data:image/webp;base64,{base64.b64encode(bio.getvalue()).decode()}"'
n_before = len(t)
t2 = t[:m_im.start()] + t[m_im.end():]
m_app2 = re.search(r'<script type="module">(.*?)</script>', t2, re.S)
t2 = t2[:m_app2.start()] + '<script type="module">' + bundle + "</script>" + t2[m_app2.end():]
t2, n_pl = re.subn(r'"(\d\d)": "data:image/png;base64,([A-Za-z0-9+/=]+)"', to_webp, t2)

# 4) ajustes táctiles para iPad: sin rebote ni zoom accidental de la página; botones sin retardo de doble toque
t2 = t2.replace("<meta name=viewport content=\"width=device-width,initial-scale=1,viewport-fit=cover\">",
                "<meta name=viewport content=\"width=device-width,initial-scale=1,viewport-fit=cover\">"
                "<meta name=apple-mobile-web-app-capable content=yes><meta name=mobile-web-app-capable content=yes>", 1)
assert "apple-mobile-web-app-capable" in t2
t2 = t2.replace("</style>", "html,body{overscroll-behavior:none}button,select,summary,label,[data-act]{touch-action:manipulation}</style>", 1)

open(DST, "w", encoding="utf-8").write(t2)
print(f"planos convertidos: {n_pl} | tamaño: {n_before / 1e6:.2f} MB -> {len(t2.encode()) / 1e6:.2f} MB | bundle {len(bundle) / 1e6:.2f} MB")
