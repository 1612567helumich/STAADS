"""Visor Villahermosa como página de claude.ai (se abre dentro de la app de Claude en el iPad).

Misma página y mismos planos (misma resolución) que Visor_Conexiones_Villahermosa_3.html, con lo que la app necesita:
- solo el contenido (claude.ai le pone su propio <!doctype>/<head>), título estable "Conexiones Villahermosa";
- three.js + visor en un solo script (esbuild, sin importmap) y planos PNG -> WebP sin pérdida;
- la app ignora confirm(): "Borrar todo" y borrar un dibujo guardado se confirman tocando dos veces el botón;
- la app ignora descargas y compartir: "Imagen" usa la capacidad `downloads` de claude.ai (en el iPad abre el menú
  para guardar o compartir); fuera de claude.ai sigue igual que antes (compartir o descargar);
- ajustes táctiles: sin rebote ni retardo de doble toque, simbología cerrada al abrir en pantallas táctiles.

Se publica con capabilities {"downloads": true}.
usage: build_artifact.py SRC.html DST.html WORKDIR ESBUILD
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


def rep(s, old, new):
    n = s.count(old)
    assert n == 1, (n, old[:90])
    return s.replace(old, new)


# 1) three.js y complementos desde el importmap (three@0.160.0 oficial)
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

# 2) código del visor + cambios para la app
m_app = re.search(r'<script type="module">(.*?)</script>', t, re.S)
app = m_app.group(1)
for spec, name in files.items():
    app = app.replace(f"from '{spec}'", f"from './{name}'")
assert "from 'three" not in app

# simbología cerrada al abrir en pantallas táctiles (con × se quita del todo)
app = rep(app, "if (stage.clientHeight < 640 || stage.clientWidth < 720) $('#legend').open = false;",
          "if (stage.clientHeight < 640 || stage.clientWidth < 720 || window.matchMedia('(pointer: coarse)').matches) $('#legend').open = false;")

# confirmación en la página: primer toque arma el botón (rojo, pregunta), segundo toque en 3 s confirma
app = rep(app, "function deleteSketch(id) {\n",
          "function armTap(btn, label) {\n"
          "  if (btn.classList.contains('armed')) { clearTimeout(btn._armT); btn.classList.remove('armed'); btn.textContent = btn._armL; return true; }\n"
          "  btn._armL = btn.textContent; btn.textContent = label; btn.classList.add('armed');\n"
          "  btn._armT = setTimeout(() => { btn.classList.remove('armed'); btn.textContent = btn._armL; }, 3000);\n"
          "  return false;\n"
          "}\n"
          "function deleteSketch(id) {\n")
app = rep(app, "  if (!confirm(`¿Borrar «${sketches[i].name}»?`)) return;\n", "")
app = rep(app, "if (del) { ev.stopPropagation(); deleteSketch(del.dataset.skdel); return; }",
          "if (del) { ev.stopPropagation(); if (armTap(del, '¿Borrar?')) deleteSketch(del.dataset.skdel); return; }")
app = rep(app, "else if (a === 'clear' && sh && sh.strokes.length && confirm('¿Borrar todo el dibujo?')) {",
          "else if (a === 'clear' && sh && sh.strokes.length && armTap(b, '¿Borrar todo?')) {")
app = rep(app, "else if (a === 'delete' && sh) deleteSketch(sh.id);",
          "else if (a === 'delete' && sh && armTap(b, `¿Borrar ${sh.name}?`)) deleteSketch(sh.id);")
assert "confirm(" not in app

# Imagen: en claude.ai se entrega con la capacidad downloads
app = rep(app, "function exportImage() {\n",
          "let dlCap = null;\n"
          "try { const p = window.claude && window.claude.use && window.claude.use('downloads'); if (p && p.then) p.then(d => { dlCap = d; }, () => {}); } catch (e) { /* fuera de claude.ai */ }\n"
          "function exportImage() {\n")
app = rep(app, "  const url = makeImage(0, 'image/png');\n  try {\n",
          "  const url = makeImage(0, 'image/png');\n"
          "  if (dlCap) { dlCap.save({ filename: name, data: dataURLtoBlob(url) }).catch(() => {}); return; }\n"
          "  try {\n")

(work / "app.js").write_text(app, encoding="utf-8")
out = work / "bundle.js"
subprocess.run([ESBUILD, str(work / "app.js"), "--bundle", "--format=esm", "--minify", "--target=es2020,safari15",
                "--legal-comments=inline", f"--outfile={out}", "--log-level=warning"], check=True)
bundle = out.read_text(encoding="utf-8").replace("</script", "<\\/script")

# 3) página: solo el contenido, sin el esqueleto que agrega claude.ai
i0 = t.index("<title>")
body_end = t.rstrip().rfind("</body></html>")
assert body_end > 0
t2 = t[i0:body_end].rstrip() + "\n"
t2 = rep(t2, "<title>Conexiones Villahermosa 2</title>", "<title>Conexiones Villahermosa</title>")
t2 = re.sub(r'<script type="importmap">.*?</script>\n?', "", t2, count=1, flags=re.S)
assert "importmap" not in t2
m_app2 = re.search(r'<script type="module">(.*?)</script>', t2, re.S)
t2 = t2[:m_app2.start()] + '<script type="module">' + bundle + "</script>" + t2[m_app2.end():]


# planos: PNG -> WebP sin pérdida, misma resolución
def to_webp(mm):
    raw = base64.b64decode(mm.group(2))
    bio = BytesIO(); Image.open(BytesIO(raw)).convert("RGB").save(bio, "WEBP", lossless=True, method=6)
    return f'"{mm.group(1)}": "data:image/webp;base64,{base64.b64encode(bio.getvalue()).decode()}"'


t2, n_pl = re.subn(r'"(\d\d)": "data:image/png;base64,([A-Za-z0-9+/=]+)"', to_webp, t2)

# 4) estilos: táctil + botón armado para confirmar
i_style = t2.index("</style>")
assert t2.index("<style>") < i_style and "<script" not in t2[:i_style]
t2 = (t2[:i_style] + "html,body{overscroll-behavior:none}\nbutton,select,summary,label,[data-act]{touch-action:manipulation}\n"
      ".btn.armed,.btn.armed:hover{background:var(--crit);border-color:var(--crit);color:#fff}\n" + t2[i_style:])

open(DST, "w", encoding="utf-8").write(t2)
print(f"planos: {n_pl} | página: {len(t2.encode()) / 1e6:.2f} MB | bundle {len(bundle) / 1e6:.2f} MB")
