"""Construye nave.json (coordenadas del edificio, metros) a partir de los DXF explotados.

Entradas (generadas con explode_blocks.py):
  NVb.pkl  bloques XREF_NV_PLANTA BAJA, XREF_NV_ESTRUCTURA, XREF_NV_EJES_COTAS, XREF_IB_CUBIERTA ...
Sistema de coordenadas del edificio (BCS):
  origen = eje DE / 6E (centro de la columna SO); X hacia LE (este), Y hacia 1E (norte), Z = elevación (NPT 0.00)
Las alturas vienen de los cortes de 2601_LB_MP_A1_03 (bloque _XREF_IB_SECCIONES), medidas y fijadas abajo.
"""
import sys, os, json, math, pickle, collections
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bcs

src = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'data', 'NVb.pkl')
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'data', 'nave.json')
D = pickle.load(open(src, 'rb'))

def L(p):
    return p[1].split('$')[-1]

def items(top, layer, kinds=None):
    for p in D['polys']:
        if p[0] == top and L(p) == layer and (kinds is None or p[2] in kinds):
            yield p, [bcs.site2b(x, y) for x, y in p[4]]

def bbox(pts):
    xs = [q[0] for q in pts]; ys = [q[1] for q in pts]
    return min(xs), min(ys), max(xs), max(ys)

def r(v, n=3):
    return round(v, n)

PB, EST, CUB = 'XREF_NV_PLANTA BAJA', 'XREF_NV_ESTRUCTURA', 'XREF_IB_CUBIERTA'

# ---------------------------------------------------------------- ejes
grid = {
    'x': [['DE', 0.0], ['EE', 12.5], ['FE', 25.0], ['GE', 37.5], ['HE', 50.0], ['IE', 54.51], ['JE', 58.881], ['KE', 62.5], ['LE', 74.743]],
    'y': [['6E', 0.0], ['5E', 15.423], ['4E', 19.416], ['3E', 22.657], ['2E', 26.34], ['1E', 30.846]],
}
LX, LY = 74.743, 30.846

# ---------------------------------------------------------------- niveles (cortes)
lv = {
    'npt': 0.0, 'losaInf': -0.30, 'muroBajo': 1.20, 'columnaTop': 23.443,
    'cuerdaInfApoyo': 21.94, 'cuerdaInfCumbrera': 22.705,
    'cuerdaSupApoyo': 23.48, 'cuerdaSupCumbrera': 24.255,
    'cubiertaAlero': 23.855, 'cubiertaCumbrera': 24.637,
    'pretil': 25.39, 'remate': 25.49,
    'trabeCarrilInf': 16.95, 'trabeCarrilSup': 17.95, 'rielSup': 18.28, 'mensula': [16.20, 16.85],
    'gruaPuenteSup': 19.54, 'gruaPuenteInfCentro': 17.95, 'gruaPuenteInfExtremo': 18.43,
    'gruaTesteros': [18.27, 19.08], 'gruaCarro': [19.59, 21.00],
    'plumaBrazo': [14.67, 15.24], 'plumaMensula': [13.50, 16.00],
    'mezzLosaInf': 3.35, 'mezzLosaSup': 3.75, 'oficinasAltasTecho': 6.58,
    'fosaFondo': -1.40, 'montacargasTop': 6.90,
    'puertaGrande': 8.00, 'puertaGrandeCabezal': 8.94, 'puertaChica': 6.00, 'puertaChicaCabezal': 6.72,
    'puertaPeatonal': 2.40, 'ventanaInf': 1.25, 'ventanaSup': 9.35,
    'marquesinaGrande': 9.00, 'marquesinaChica': 6.90, 'tensorMarquesina': 1.90,
    'armaduraLigaInf': 22.30, 'armaduraLigaSup': 23.39,
    'pendienteCorte': 0.05, 'pendientePlano': 0.02,
}

# ---------------------------------------------------------------- envolvente (fachadas)
env = {'x0': -0.63, 'x1': 75.34, 'y0': -0.46, 'y1': 31.31, 't': 0.20}
# verificación con los segmentos de muro bajo
mb = [bbox(pts) for p, pts in items(PB, 'A-PLA-MURO-BAJO')]
env_chk = (min(b[0] for b in mb), min(b[1] for b in mb), max(b[2] for b in mb), max(b[3] for b in mb))
print('envolvente muro bajo', [r(v, 2) for v in env_chk])

# ---------------------------------------------------------------- columnas
cols = []
for p, pts in items(EST, 'A-PLA-ACERO'):
    x0, y0, x1, y1 = bbox(pts)
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    cols.append([cx, cy, x1 - x0, y1 - y0])
def snap(v, arr, tol=0.25):
    best = min(arr, key=lambda a: abs(a[1] - v))
    return best if abs(best[1] - v) < tol else None
columns = []
for cx, cy, dx, dy in sorted(cols, key=lambda c: (round(c[1], 1), c[0])):
    gx = snap(cx, grid['x']); gy = snap(cy, grid['y'])
    mezz = gy is not None and gy[0] in ('4E', '3E', '2E') or (gy and gy[0] == '1E' and gx and gx[0] in ('IE', 'JE'))
    if gy and gy[0] in ('4E', '3E') and gx is None:
        gx = ['JE', cx]
    name = '%s-%s' % (gx[0] if gx else '%.2f' % cx, gy[0] if gy else '%.2f' % cy)
    columns.append({
        'id': name, 'x': r(cx), 'y': r(cy), 'd': r(dx), 'bf': r(dy),
        'z1': lv['mezzLosaInf'] if mezz else lv['columnaTop'],
        'tipo': 'mezzanine' if mezz else ('crujia' if gy and gy[0] in ('6E', '1E') else 'cabecera'),
        'perfil': 'W 457x191 (aprox. W18)',
        'grua': bool(gy and gy[0] in ('6E', '1E') and cx < 50.5 and not mezz),
    })
print('columnas', len(columns), collections.Counter(c['tipo'] for c in columns))

# ---------------------------------------------------------------- armaduras (patrón medido en el corte transversal)
def zb(s):  # cuerda inferior (eje) según distancia s al eje de columna
    return lv['cuerdaInfApoyo'] + 0.05 * (s - 0.10)
def zt(s):
    return lv['cuerdaSupApoyo'] + 0.05 * (s + 0.095)
half = LY / 2
bot = [0.10, 2.17, 4.37, 6.57, 8.77, 10.97, 13.17, half]
top = [(bot[i] + bot[i + 1]) / 2 for i in range(len(bot) - 1)]
truss_half = {'cuerdaInf': [[0.10, zb(0.10)], [half, zb(half)]], 'cuerdaSup': [[-0.095, zt(-0.095)], [half, zt(half)]], 'montantes': [], 'diagonales': []}
for i, s in enumerate(bot):
    if i == 0:
        truss_half['diagonales'].append([[s, zb(s)], [top[0], zt(top[0])]])
        continue
    truss_half['montantes'].append([[s, zb(s)], [s, zt(s)]])
    truss_half['diagonales'].append([[s, zb(s)], [top[i - 1], zt(top[i - 1])]])
    if i < len(top):
        truss_half['diagonales'].append([[s, zb(s)], [top[i], zt(top[i])]])
def rr(o):
    if isinstance(o, float): return round(o, 3)
    if isinstance(o, list): return [rr(v) for v in o]
    if isinstance(o, dict): return {k: rr(v) for k, v in o.items()}
    return o
trusses = {'ejes': [g for g in grid['x'] if g[0] not in ('IE', 'JE')], 'medio': rr(truss_half),
           'peralteApoyo': r(zt(0) - zb(0)), 'peralteCumbrera': r(zt(half) - zb(half)), 'panel': 2.20}

# armaduras de liga longitudinales (corte longitudinal): Warren, 5 paneles por crujía
liga = {'z0': lv['armaduraLigaInf'], 'z1': lv['armaduraLigaSup'], 'paneles': 5, 'ejesY': [0.0, LY]}

# largueros (montén 0.10 x 0.31) a cada 1.146 m medidos en el corte transversal
xb_purlins = [152.39, 153.54, 154.69, 155.83, 156.98, 158.13, 159.27, 160.42, 161.56, 162.71, 163.85, 165.0, 166.15, 167.22,
              167.36, 168.48, 169.63, 170.78, 171.92, 173.07, 174.21, 175.36, 176.5, 177.65, 178.8, 179.94, 181.09, 182.23]
purlins = sorted(r(182.716 - xb, 2) for xb in xb_purlins)

# ---------------------------------------------------------------- vanos en fachadas
def gaps(segs, lo, hi, minw=0.6):
    segs = sorted(segs)
    out, cur = [], lo
    for a, b in segs:
        if a - cur > minw: out.append((cur, a))
        cur = max(cur, b)
    if hi - cur > minw: out.append((cur, hi))
    return out
# cortinas (rectángulos con X, capa A-0-253)
cortinas = []
for p, pts in items(PB, 'A-0-253', ('LWPOLYLINE',)):
    x0, y0, x1, y1 = bbox(pts)
    if p[3] and y0 < -0.4 and 1.5 < y1 < 3.5 and x1 - x0 > 3:
        w = x1 - x0
        big = w > 6
        cortinas.append({'x0': r(x0, 2), 'x1': r(x1, 2), 'h': lv['puertaGrande'] if big else lv['puertaChica'],
                         'cab': lv['puertaGrandeCabezal'] if big else lv['puertaChicaCabezal'], 'zona': r(y1, 2)})
cortinas = sorted({(c['x0'], c['x1']): c for c in cortinas}.values(), key=lambda c: c['x0'])
for i, c in enumerate(cortinas): c['id'] = 'PC-%d' % (i + 1)
print('cortinas', [(c['x0'], c['x1'], c['h']) for c in cortinas])

# puertas peatonales: hojas abatibles (A-0-PRO-SECUNDARIA rectángulos delgados en fachada)
peatonales = []
for p, pts in items(PB, 'A-0-PRO-SECUNDARIA', ('LWPOLYLINE',)):
    x0, y0, x1, y1 = bbox(pts)
    if 0.85 < x1 - x0 < 1.1 and y1 - y0 < 0.1:
        if y0 < 0:
            peatonales.append({'lado': 'S', 'x0': r(x0, 2), 'x1': r(x1, 2)})
        elif y0 > 31:
            peatonales.append({'lado': 'N', 'x0': r(x0, 2), 'x1': r(x1, 2)})
        else:
            peatonales.append({'lado': 'T', 'x0': r(x0, 2), 'x1': r(x1, 2), 'y': r((y0 + y1) / 2, 2)})
    elif 0.85 < y1 - y0 < 1.1 and x1 - x0 < 0.1 and 12 < y0 < 14:
        peatonales.append({'lado': 'X%.1f' % ((x0 + x1) / 2), 'y0': r(y0, 2), 'y1': r(y1, 2), 'x': r((x0 + x1) / 2, 2)})
peatonales.sort(key=lambda d: (d['lado'], d.get('x0', d.get('y0'))))
print('peatonales', peatonales)

ventanas = []
for p, pts in items(PB, 'A-PLA-VID'):
    x0, y0, x1, y1 = bbox(pts)
    ventanas.append({'x0': r(x0, 2), 'x1': r(x1, 2), 'z0': lv['ventanaInf'], 'z1': lv['ventanaSup']})
ventanas.sort(key=lambda v: v['x0'])
print('ventanas', len(ventanas))

# ---------------------------------------------------------------- muros interiores y tablaroca
muros_int = [
    {'id': 'MI-1', 'x0': 49.40, 'x1': 49.60, 'nombre': 'Muro divisorio eje HE (nave 1 | oficinas)',
     'vanos': [{'y0': 12.87, 'y1': 13.87, 'z0': 0, 'z1': 2.4}, {'y0': 25.28, 'y1': 26.18, 'z0': 3.75, 'z1': 5.95}]},
    {'id': 'MI-2', 'x0': 62.90, 'x1': 63.10, 'nombre': 'Muro divisorio eje KE (oficinas | nave 3)',
     'vanos': [{'y0': 12.87, 'y1': 13.87, 'z0': 0, 'z1': 2.4}]},
]
tabla = []
for p, pts in items(PB, 'A-0-HATCH-TABLAROCA'):
    x0, y0, x1, y1 = bbox(pts)
    if max(x1 - x0, y1 - y0) > 0.9 and 49.7 < x0 < 62.8 and min(x1 - x0, y1 - y0) < 0.3:
        tabla.append([r(x0, 2), r(y0, 2), r(x1, 2), r(y1, 2)])
tabla = sorted(set(map(tuple, tabla)))
print('tablaroca PB', len(tabla))
# oficinas en mezzanine (corte C): muro sur en Y=26.35 con 3 puertas y 3 ventanas, divisiones en X=54.5 y 58.9
ofic_altas = {
    'z0': lv['mezzLosaSup'], 'z1': lv['oficinasAltasTecho'],
    'muros': [[49.60, 26.27, 62.90, 26.42], [54.44, 26.42, 54.59, 31.11], [58.81, 26.42, 58.96, 31.11]],
    'puertas': [[50.26, 51.10], [54.77, 55.61], [59.14, 59.98]], 'puertaH': 2.17,
    'ventanas': [[52.06, 53.26], [56.43, 57.63], [60.53, 61.73]], 'ventanaZ': [4.73, 5.63],
    'techo': [[49.60, 26.27], [62.90, 26.27], [62.90, 31.11], [49.60, 31.11]],
}

# ---------------------------------------------------------------- mezzanine
mezz = {
    'poly': [[48.54, 25.23], [58.03, 25.23], [58.03, 18.57], [62.90, 18.57], [62.90, 31.11], [49.60, 31.11], [49.60, 26.23], [48.54, 26.23]],
    'z0': lv['mezzLosaInf'], 'z1': lv['mezzLosaSup'],
    'barandal': [[48.54, 25.23], [58.03, 25.23], [58.03, 18.57], [61.58, 18.57]],
    'trabes': [],
}
for p, pts in items(EST, 'A-0-PRO'):
    x0, y0, x1, y1 = bbox(pts)
    if min(x1 - x0, y1 - y0) < 0.3:
        mezz['trabes'].append([r(x0, 2), r(y0, 2), r(x1, 2), r(y1, 2)])
print('trabes mezz', len(mezz['trabes']))

# ---------------------------------------------------------------- escaleras
esc_pb = collections.defaultdict(list)
for p, pts in items(PB, 'A-PLA-ESCALERA'):
    x0, y0, x1, y1 = bbox(pts)
    esc_pb[(round(x0, 0), round(x1, 0))].append([r(x0, 2), r(y0, 2), r(x1, 2), r(y1, 2)])
escaleras = [
    {'id': 'E-1', 'nombre': 'Escalera a mezzanine (lado nave 1)', 'tramos': [
        {'x0': 47.74, 'x1': 48.54, 'y0': 26.23, 'y1': 29.03, 'dir': '+y', 'z0': 0.0, 'z1': 1.87, 'n': 11},
        {'x0': 47.74, 'x1': 49.34, 'y0': 29.03, 'y1': 29.83, 'dir': 'descanso', 'z0': 1.87, 'z1': 1.87},
        {'x0': 48.54, 'x1': 49.34, 'y0': 26.23, 'y1': 29.03, 'dir': '-y', 'z0': 1.87, 'z1': 3.75, 'n': 11}]},
    {'id': 'E-2', 'nombre': 'Escalera a mezzanine (oficinas)', 'tramos': [
        {'x0': 58.50, 'x1': 61.58, 'y0': 14.89, 'y1': 16.05, 'dir': '+x', 'z0': 0.0, 'z1': 2.04, 'n': 12},
        {'x0': 61.58, 'x1': 62.73, 'y0': 14.89, 'y1': 16.05, 'dir': 'descanso', 'z0': 2.04, 'z1': 2.04},
        {'x0': 61.58, 'x1': 62.73, 'y0': 16.05, 'y1': 18.57, 'dir': '+y', 'z0': 2.04, 'z1': 3.75, 'n': 10}]},
    {'id': 'E-3', 'nombre': 'Escalera fosa (sur)', 'tramos': [
        {'x0': 5.65, 'x1': 6.85, 'y0': 5.29, 'y1': 8.09, 'dir': '-y', 'z0': -1.40, 'z1': 0.0, 'n': 10}]},
    {'id': 'E-4', 'nombre': 'Escalera fosa (norte)', 'tramos': [
        {'x0': 5.65, 'x1': 6.85, 'y0': 22.56, 'y1': 25.36, 'dir': '+y', 'z0': -1.40, 'z1': 0.0, 'n': 10}]},
]

fosa = {'ext': [5.41, 5.05, 7.09, 25.60], 'int': [5.65, 5.29, 6.85, 25.36], 'z': lv['fosaFondo']}
canal = {'ext': [68.63, 3.03, 68.88, 26.59], 'z': -0.30}
montacargas = {'x0': 59.40, 'y0': 16.20, 'x1': 61.50, 'y1': 18.60, 'z1': lv['montacargasTop']}

# ---------------------------------------------------------------- grúas y plumas (proyección en planta, capa A-0-PRO-SECUNDARIA)
runway = []
for p, pts in items(PB, 'A-0-PRO-SECUNDARIA', ('LWPOLYLINE',)):
    x0, y0, x1, y1 = bbox(pts)
    if x1 - x0 > 40 and y1 - y0 > 0.4:
        runway.append({'x0': r(x0, 2), 'x1': r(x1, 2), 'y0': r(y0, 2), 'y1': r(y1, 2)})
runway.sort(key=lambda d: d['y0'])
print('trabes carril', runway)
gruas = [
    {'id': 'GV-1', 'nombre': 'Grúa viajera GV-1', 'xc': 12.50, 'vigas': [[11.28, 11.78], [13.22, 13.72]], 'testero': [10.67, 14.33],
     'carro': {'x0': 11.27, 'x1': 13.72, 'y0': 13.76, 'y1': 16.62}},
    {'id': 'GV-2', 'nombre': 'Grúa viajera GV-2', 'xc': 36.755, 'vigas': [[35.53, 36.03], [37.48, 37.98]], 'testero': [34.92, 38.59],
     'carro': {'x0': 35.53, 'x1': 37.98, 'y0': 13.76, 'y1': 16.62}},
]
plumas = [
    {'id': 'PG-1', 'nombre': 'Pluma giratoria PG-1', 'x': 19.10, 'y0': 30.31, 'y1': 20.45, 'polipasto': 21.96},
    {'id': 'PG-2', 'nombre': 'Pluma giratoria PG-2', 'x': 46.85, 'y0': 30.31, 'y1': 20.45, 'polipasto': 21.96},
]

# ---------------------------------------------------------------- cubierta
pv, domos, louvers, cumbrera, marquesinas = [], [], [], [], []
for p, pts in items(CUB, 'A-0-252', ('LWPOLYLINE',)):
    x0, y0, x1, y1 = bbox(pts)
    if 2.2 < x1 - x0 < 2.4 and 1.0 < y1 - y0 < 1.2:
        pv.append((r((x0 + x1) / 2, 2), r((y0 + y1) / 2, 2), r(x1 - x0, 2), r(y1 - y0, 2)))
# cada módulo viene dibujado dos veces (contorno exterior 2.28 × 1.13 y marco interior 2.26 × 1.11): uno por centro
_pv = {}
for q in pv:
    k = (round(q[0], 1), round(q[1], 1))
    if k not in _pv or q[2] > _pv[k][2]:
        _pv[k] = q
pv = sorted(_pv.values())
for p, pts in items(CUB, 'A-PLA-ALUMINIO', ('LWPOLYLINE',)):
    x0, y0, x1, y1 = bbox(pts)
    if 0.8 < x1 - x0 < 1.0 and 3.8 < y1 - y0 < 4.2:
        domos.append((r((x0 + x1) / 2, 2), r((y0 + y1) / 2, 2), r(x1 - x0, 2), r(y1 - y0, 2)))
domos = sorted(set(domos))
for p, pts in items(CUB, 'A-0-PRO-SECUNDARIA', ('LWPOLYLINE',)):
    x0, y0, x1, y1 = bbox(pts)
    louvers.append((r((x0 + x1) / 2, 2), r((y0 + y1) / 2, 2), r(x1 - x0, 2), r(y1 - y0, 2)))
louvers = sorted(set(louvers))
for p, pts in items(CUB, 'A-0-252', ('HATCH',)):
    x0, y0, x1, y1 = bbox(pts)
    if 2.9 < x1 - x0 < 3.3:
        cumbrera.append((r((x0 + x1) / 2, 2), r((y0 + y1) / 2, 2), r(x1 - x0, 2), 0.90))
cumbrera = sorted(set(cumbrera))
for p, pts in items(CUB, 'A-Roof'):
    x0, y0, x1, y1 = bbox(pts)
    big = x1 - x0 > 7
    marquesinas.append({'x0': r(x0, 2), 'x1': r(x1, 2), 'y0': r(y0, 2), 'y1': r(y1, 2),
                        'z': lv['marquesinaGrande'] if big else lv['marquesinaChica']})
marquesinas.sort(key=lambda m: m['x0'])
escotilla = None
for p, pts in items(CUB, 'A-PLA-MURO'):
    x0, y0, x1, y1 = bbox(pts)
    if x1 - x0 < 2:
        escotilla = [r(x0, 2), r(y0, 2), r(x1, 2), r(y1, 2)]  # llegada de la escalera marina en el pretil este
marina = None
for p, pts in items(CUB, 'A-PLA-ACERO'):
    b = bbox(pts)
    marina = b if marina is None else (min(marina[0], b[0]), min(marina[1], b[1]), max(marina[2], b[2]), max(marina[3], b[3]))
print('pv', len(pv), 'domos', len(domos), 'louvers', len(louvers), 'cumbrera', len(cumbrera), 'marquesinas', len(marquesinas), 'escotilla', escotilla, 'marina', marina)

# agrupa módulos FV en arreglos (por vecindad)
def cluster(rects, gap=0.2):
    left = list(rects); groups = []
    while left:
        g = [left.pop()]
        changed = True
        while changed:
            changed = False
            for q in left[:]:
                for p in g:
                    if abs(q[0] - p[0]) <= (q[2] + p[2]) / 2 + gap and abs(q[1] - p[1]) <= (q[3] + p[3]) / 2 + gap:
                        g.append(q); left.remove(q); changed = True; break
        groups.append(g)
    return groups
arr = cluster(pv)
arreglos = []
for g in arr:
    x0 = min(q[0] - q[2] / 2 for q in g); x1 = max(q[0] + q[2] / 2 for q in g)
    y0 = min(q[1] - q[3] / 2 for q in g); y1 = max(q[1] + q[3] / 2 for q in g)
    arreglos.append([r(x0, 2), r(y0, 2), r(x1, 2), r(y1, 2), len(g)])
arreglos.sort(key=lambda a: (a[1] > 15, a[0], a[1]))
print('arreglos FV', len(arreglos), collections.Counter(a[4] for a in arreglos))

nave = {
    'meta': {
        'proyecto': '2601 LB', 'partida': 'Nave industrial',
        'fuentes': ['2601_LB_NV_A1_01.dxf (planta baja, estructura, ejes, cubierta)', '2601_LB_MP_A1_03.dxf (cortes 01-02, secciones de la nave)'],
        'rotacionSitio': 1.946365302669859, 'origenSitio': list(bcs.C_SITE),
        'unidades': 'm', 'ejes': 'X = DE→LE (este), Y = 6E→1E (norte), Z = elevación',
    },
    'grid': grid, 'niveles': lv, 'envolvente': env, 'L': [LX, LY],
    'columnas': columns, 'armaduras': trusses, 'liga': liga, 'largueros': purlins,
    'cortinas': cortinas, 'peatonales': peatonales, 'ventanas': ventanas,
    'murosInt': muros_int, 'tablaroca': tabla, 'oficinasAltas': ofic_altas,
    'mezz': mezz, 'escaleras': escaleras, 'fosa': fosa, 'canal': canal, 'montacargas': montacargas,
    'carril': runway, 'gruas': gruas, 'plumas': plumas,
    'cubierta': {'pv': [list(q) for q in pv], 'arreglos': arreglos, 'domos': [list(q) for q in domos],
                 'louvers': [list(q) for q in louvers], 'cumbrera': [list(q) for q in cumbrera],
                 'llegadaMarina': escotilla, 'canalones': [[-0.26, 0.20], [30.65, 31.11]]},
    'marquesinas': marquesinas,
    'escaleraMarina': [r(v, 2) for v in marina] if marina else None,
}
json.dump(nave, open(out, 'w'), ensure_ascii=False, separators=(',', ':'))
print('ok', out, os.path.getsize(out), 'bytes')
