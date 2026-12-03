"""Visor Conexiones Villahermosa Apoyos: solo los apoyos del piso elevado con sus contravientos.

1) Datos (con --std): nudos, barras y perfiles del STAAD del piso; con --anl además las relaciones del
   CHECK CODE y la distorsión de cada apoyo (desplazamiento del tope de los combos 12-19 / altura, x 4,
   contra 0.015). Se guardan en apoyos/datos_<rev>.json, así que la página se puede rehacer sin el ANL.
2) Página: apoyos/page.html + apoyos/app.js con three.js r160 (el mismo del visor 3) en un solo script
   (esbuild) -> Visor_Conexiones_Villahermosa_Apoyos.html. Abre sola en el navegador y se publica tal cual
   como página de claude.ai.

usage: build_apoyos.py --rev R1.1 [--std STD [--anl ANL]] --work WORKDIR --esbuild ESBUILD
"""
import argparse
import base64
import json
import re
import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent.parent           # visor_villahermosa/
SRC = HERE / 'apoyos'
VISOR3 = HERE / 'Visor_Conexiones_Villahermosa_3.html'
OUT = HERE / 'Visor_Conexiones_Villahermosa_Apoyos.html'
FILAS = 'ABCDEFGH'
COLOR_EJE = ['#ff0000', '#ff4800', '#ff9000', '#ffc800', '#ffe000', '#fff700', '#bfeb14', '#60ce32', '#00b050']  # croquis
LIM, FACTOR = 0.015, 4

ap = argparse.ArgumentParser()
ap.add_argument('--rev', required=True)
ap.add_argument('--std')
ap.add_argument('--anl')
ap.add_argument('--work', required=True)
ap.add_argument('--esbuild', required=True)
a = ap.parse_args()
datos_json = SRC / f'datos_{a.rev}.json'


# ---------------- 1) datos ----------------
def lista(spec):
    out, tk = [], spec.split()
    i = 0
    while i < len(tk):
        if i + 2 < len(tk) and tk[i + 1] == 'TO':
            out += range(int(tk[i]), int(tk[i + 2]) + 1)
            i += 3
        else:
            out.append(int(tk[i]))
            i += 1
    return out


def bloque(lineas, ini, fin):
    i0 = lineas.index(ini) + 1
    i1 = next(i for i in range(i0, len(lineas)) if lineas[i].startswith(fin))
    out, cur = [], ''
    for l in lineas[i0:i1]:
        cur += ' ' + l.rstrip()
        if cur.endswith(' -'):
            cur = cur[:-2]
            continue
        out.append(cur.strip())
        cur = ''
    return out


def leer_std(path):
    lineas = open(path, encoding='latin-1').read().replace('\r\n', '\n').split('\n')
    nud, bar, perf = {}, {}, {}
    for l in bloque(lineas, 'JOINT COORDINATES', 'MEMBER INCIDENCES'):
        for it in l.split(';'):
            v = it.split()
            if v:
                nud[int(v[0])] = [float(c) for c in v[1:4]]
    for l in bloque(lineas, 'MEMBER INCIDENCES', 'START GROUP'):
        for it in l.split(';'):
            v = it.split()
            if v:
                bar[int(v[0])] = (int(v[1]), int(v[2]))
    for l in bloque(lineas, 'MEMBER PROPERTY', 'CONSTANTS'):
        m = re.match(r'(.*?)\s(UPTABLE \d+ (\S+)|TABLE ST PIPE OD ([\d.]+) ID ([\d.]+))$', l)
        if not m:
            continue
        if m.group(3):
            nombre = m.group(3)
        else:
            od, idi = float(m.group(4)), float(m.group(5))
            nombre = f'Tubo Ø{od * 10:.0f} × {(od - idi) / 2 * 10:.2f} mm'
        for n in lista(m.group(1)):
            perf[n] = nombre
    return nud, bar, perf


def leer_anl(path):
    rel, desp = {}, {}
    mem, on, joint = None, False, None
    for ln in open(path, encoding='latin-1'):
        m = re.search(r'Member No:\s+(\d+)\s+Profile:', ln)
        if m:
            mem = int(m.group(1))
            continue
        m = re.search(r'Status:\s+(\w+)\s+Ratio:\s+([\d.]+)\s+Loadcase:\s+(\d+)', ln)
        if m and mem is not None:
            rel[mem] = (float(m.group(2)), int(m.group(3)))
            mem = None
            continue
        if 'JOINT DISPLACEMENT (CM' in ln:
            on = True
            continue
        if not on:
            continue
        m = re.match(r'^\s+(\d+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+\S+\s+\S+\s+\S+\s*$', ln)
        if m:
            joint, lc, v = int(m.group(1)), int(m.group(2)), m.group(3, 4, 5)
        else:
            m = re.match(r'^\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+\S+\s+\S+\s+\S+\s*$', ln)
            if not m or joint is None:
                continue
            lc, v = int(m.group(1)), m.group(2, 3, 4)
        try:
            desp[(joint, lc)] = [float(x) for x in v]
        except ValueError:
            pass
    return rel, desp


def r2(v):
    return round(v, 2)


if a.std:
    nud, bar, perf = leer_std(a.std)
    rel, desp = leer_anl(a.anl) if a.anl else ({}, {})
    etq = lambda n: f'{FILAS[(n - 1) // 9]}{(n - 1) % 9 + 1}'
    apoyos = []
    for b in range(1001, 1073):
        nb, nt = bar[b]
        (x, yb, z), yt = nud[nb], nud[nt][1]
        h = yt - yb
        ap_ = {'id': etq(nt), 'top': nt, 'base': nb, 'bar': b, 'x': r2(x), 'z': r2(z), 'yb': r2(yb), 'h': r2(h),
               'eje': (nt - 1) % 9 + 1, 'fila': FILAS[(nt - 1) // 9]}
        if b in rel:
            ap_['r'], ap_['lc'] = rel[b]
        if desp:
            for k, i in (('dx', 0), ('dz', 2)):
                d = max(abs(desp[(nt, lc)][i]) for lc in range(12, 20))
                ap_[k] = round(d / h * FACTOR / LIM * 100, 1)
        apoyos.append(ap_)
    contra = []
    for b0 in range(4001, max(bar) + 1, 4):
        grupo = [b0, b0 + 1, b0 + 2, b0 + 3]
        nc = bar[b0][1]
        assert all(bar[b][1] == nc for b in grupo)
        tops = sorted(bar[b][0] for b in grupo if bar[b][0] < 1000)
        p, q = etq(tops[0]), etq(tops[1])
        sentido = 'Z' if p[1:] == q[1:] else 'X'
        nombre = f'Eje {p[1:]} · {p[0]}–{q[0]}' if sentido == 'Z' else f'Fila {p[0]} · {p[1:]}–{q[1:]}'
        barras = []
        for b in grupo:
            n0 = bar[b][0]
            L = sum((u - w) ** 2 for u, w in zip(nud[n0], nud[nc])) ** 0.5
            d = {'id': b, 'de': n0, 'L': r2(L)}
            if b in rel:
                d['r'], d['lc'] = rel[b]
            barras.append(d)
        diag = [r2(barras[0]['L'] + barras[1]['L']), r2(barras[2]['L'] + barras[3]['L'])]
        contra.append({'id': f'{p}-{q}', 'nombre': nombre, 'sentido': sentido, 'p': p, 'q': q, 'nudo': nc,
                       'c': [r2(v) for v in nud[nc]], 'barras': barras, 'diag': diag})
    cuerdas = [[*[r2(v) for v in nud[n1]], *[r2(v) for v in nud[n2]], perf.get(b, '')]
               for b, (n1, n2) in sorted(bar.items()) if b <= 127 or 2001 <= b <= 3038]
    ejes = []
    for e in range(1, 10):
        a_ = next(x for x in apoyos if x['eje'] == e)
        ejes.append({'n': e, 'x': a_['x'], 'h': a_['h'], 'yb': a_['yb'], 'color': COLOR_EJE[e - 1]})
    filas = [{'n': f, 'z': next(x for x in apoyos if x['fila'] == f)['z']} for f in FILAS]
    res = {}
    if rel:
        def peor(barras_):
            b = max(barras_, key=lambda n: rel.get(n, (0, 0))[0])
            return {'bar': b, 'r': rel[b][0], 'lc': rel[b][1]}
        res['apoyos'] = peor(range(1001, 1073))
        res['contra'] = peor(range(4001, max(bar) + 1))
        res['largueros'] = sorted(({'bar': b, 'r': r, 'lc': lc} for b, (r, lc) in rel.items()
                                   if (b <= 127 or 2001 <= b <= 3038) and r > 1), key=lambda d: d['bar'])
    if desp:
        for k in ('dx', 'dz'):
            m = max(apoyos, key=lambda x: x[k])
            res[k] = {'v': m[k], 'apoyo': m['id']}
    datos = {'rev': a.rev, 'std': Path(a.std).name, 'tubo': perf.get(1001, ''), 'cx': r2((ejes[0]['x'] + ejes[-1]['x']) / 2),
             'cz': r2((filas[0]['z'] + filas[-1]['z']) / 2), 'lim': LIM, 'factor': FACTOR,
             'ejes': ejes, 'filas': filas, 'apoyos': apoyos, 'contra': contra, 'cuerdas': cuerdas, 'res': res}
    datos_json.write_text(json.dumps(datos, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'datos: {len(apoyos)} apoyos, {len(contra)} contravientos, {len(cuerdas)} largueros y orillas -> {datos_json.name}')
datos = json.loads(datos_json.read_text(encoding='utf-8'))

# ---------------- 2) página ----------------
work = Path(a.work)
work.mkdir(parents=True, exist_ok=True)
t3 = VISOR3.read_text(encoding='utf-8')
imports = json.loads(re.search(r'<script type="importmap">(.*?)</script>', t3, re.S).group(1))['imports']
modulos = {'three': 'three.module.js', 'three/addons/controls/OrbitControls.js': 'OrbitControls.js',
           'three/addons/renderers/CSS2DRenderer.js': 'CSS2DRenderer.js'}
for spec, name in modulos.items():
    head, b64 = imports[spec].split(',', 1)
    assert head.startswith('data:text/javascript;base64'), head
    code = base64.b64decode(b64).decode('utf-8')
    code = code.replace("from 'three'", "from './three.module.js'").replace('from "three"', 'from "./three.module.js"')
    (work / name).write_text(code, encoding='utf-8')
app = (SRC / 'app.js').read_text(encoding='utf-8')
for spec, name in modulos.items():
    app = app.replace(f"from '{spec}'", f"from './{name}'")
assert "from 'three" not in app
(work / 'app.js').write_text(app, encoding='utf-8')
subprocess.run([a.esbuild, str(work / 'app.js'), '--bundle', '--format=esm', '--minify', '--target=es2020,safari15',
                '--legal-comments=inline', f'--outfile={work / "bundle.js"}', '--log-level=warning'], check=True)
bundle = (work / 'bundle.js').read_text(encoding='utf-8').replace('</script', '<\\/script')
page = (SRC / 'page.html').read_text(encoding='utf-8')
dj = json.dumps(datos, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
assert page.count('/*DATOS*/') == 1 and page.count('/*APP*/') == 1
page = page.replace('/*DATOS*/', dj).replace('/*APP*/', bundle)
OUT.write_text(page, encoding='utf-8')
print(f'página: {OUT.name} {len(page.encode()) / 1e6:.2f} MB (script {len(bundle) / 1e6:.2f} MB)')
