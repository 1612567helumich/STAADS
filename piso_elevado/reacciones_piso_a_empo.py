"""Mete las reacciones de los apoyos de orilla del piso elevado (2001-2038, FIXED BUT FX FZ MX MY MZ) como
carga uniforme en la viga perimetral de abajo del edificio EMPO (_VIGA_APOY_INF, MCE8-14 en Y = 20), en las
mismas cargas básicas (1 CM, 2 CV, 3 CVR, 4 SX, 5 SZ).

- Reacciones: FY de la tabla SUPPORT REACTIONS del ANL del piso, con signo contrario.
- Se suman por lado de la orilla (A, C, eje 1 y eje 4) y cada suma se reparte uniforme (UNI GY) en todo ese
  lado de la viga perimetral: kg/cm = suma del lado / largo del lado de la viga.
- Las 4 esquinas (2001, 2011, 2028 y 2038), que en el ANL jalan hacia arriba, no se restan.

usage: reacciones_piso_a_empo.py PISO.ANL EMPO_R1.1.STD EMPO_R1.2.STD
"""
import math
import re
import sys

ANL, STD_IN, STD_OUT = sys.argv[1:4]
APOYOS = range(2001, 2039)
CASOS = (1, 2, 3, 4, 5)


def expand(tokens):
    out, i = [], 0
    while i < len(tokens):
        if i + 2 < len(tokens) and tokens[i + 1].upper() == 'TO':
            out += list(range(int(tokens[i]), int(tokens[i + 2]) + 1)); i += 3
        else:
            out.append(int(tokens[i])); i += 1
    return out


def rango(ns):
    """Lista de STAAD con TO para los consecutivos."""
    ns, out, i = sorted(ns), [], 0
    while i < len(ns):
        j = i
        while j + 1 < len(ns) and ns[j + 1] == ns[j] + 1:
            j += 1
        out.append(f'{ns[i]} TO {ns[j]}' if j - i >= 2 else ' '.join(str(n) for n in ns[i:j + 1]))
        i = j + 1
    return ' '.join(out)


# ---------------- piso: coordenadas (eco del ANL) y reacciones ----------------
anl = open(ANL, encoding='latin-1').read().replace('\r', '').split('\n')
eco, dentro = [], False
for l in anl:
    m = re.match(r'^ +\d+\. (.*)$', l)
    if not m:
        continue
    t = m.group(1).strip()
    if t == 'JOINT COORDINATES':
        dentro = True; continue
    if dentro and re.match(r'^[A-Z]', t):
        break
    if dentro:
        eco.append(t)
P = {}
for part in ';'.join(eco).split(';'):
    p = part.split()
    if len(p) >= 4:
        P[int(p[0])] = (float(p[1]), float(p[2]), float(p[3]))

R, nudo = {}, None
for l in anl:
    m = re.match(r'^ +(\d+) +(\d+)((?: +-?[\d.]+){6})\s*$', l)
    if m:
        nudo, lc, v = int(m.group(1)), int(m.group(2)), m.group(3).split()
    else:
        m = re.match(r'^ {8,}(\d+)((?: +-?[\d.]+){6})\s*$', l)
        if not m or nudo is None:
            continue
        lc, v = int(m.group(1)), m.group(2).split()
    if nudo in APOYOS and lc in CASOS:
        R[(nudo, lc)] = float(v[1])
assert len(R) == len(APOYOS) * len(CASOS), len(R)

# ---------------- edificio ----------------
L = open(STD_IN, encoding='latin-1').read().replace('\r', '').split('\n')


def bloque(titulo):
    i = L.index(titulo) + 1; out = []
    while not re.match(r'^[A-Z]', L[i]):
        out.append(L[i]); i += 1
    return ';'.join(out)


J = {}
for part in bloque('JOINT COORDINATES').split(';'):
    p = part.split()
    if len(p) >= 4:
        J[int(p[0])] = (float(p[1]), float(p[2]), float(p[3]))
M = {}
for part in bloque('MEMBER INCIDENCES').split(';'):
    p = part.split()
    if len(p) >= 3:
        M[int(p[0])] = (int(p[1]), int(p[2]))

g, i = '', next(k for k, l in enumerate(L) if l.startswith('_VIGA_APOY_INF'))
while True:
    g += L[i].rstrip().rstrip('-') + ' '
    if not L[i].rstrip().endswith('-'):
        break
    i += 1
VIGA = expand(g.split()[1:])

# lados: orilla del piso (su propio origen, mismo sentido de X y Z) -> línea de la viga perimetral
vn = {n for m in VIGA for n in M[m]}
vx = sorted({J[n][0] for n in vn}); vz = sorted({J[n][2] for n in vn})
LINEA = {'A': (2, vz[0]), 'C': (2, vz[-1]), 'EJE 1': (0, vx[0]), 'EJE 4': (0, vx[-1])}
BARRAS = {k: [m for m in VIGA if all(abs(J[n][c] - v) < 0.01 for n in M[m])] for k, (c, v) in LINEA.items()}
LARGO = {k: sum(math.dist(J[M[m][0]], J[M[m][1]]) for m in BARRAS[k]) for k in LINEA}
assert sorted(sum(BARRAS.values(), [])) == sorted(VIGA)

px = [P[n][0] for n in APOYOS]; pz = [P[n][2] for n in APOYOS]


def lado(n):
    x0, x1 = abs(P[n][0] - min(px)) < 0.01, abs(P[n][0] - max(px)) < 0.01
    z0, z1 = abs(P[n][2] - min(pz)) < 0.01, abs(P[n][2] - max(pz)) < 0.01
    if (x0 or x1) and (z0 or z1):
        return None                                  # esquina
    return 'A' if z0 else 'C' if z1 else 'EJE 1' if x0 else 'EJE 4'


SUMA = {(k, lc): sum(-R[(n, lc)] for n in APOYOS if lado(n) == k) for k in LINEA for lc in CASOS}

nuevas = {}
for lc in CASOS:
    lineas = [f'{rango(BARRAS[k])} UNI GY {SUMA[(k, lc)] / LARGO[k]:.4f}' for k in LINEA
              if abs(SUMA[(k, lc)] / LARGO[k]) >= 0.00005]
    if lineas:
        nuevas[lc] = ['*REACCIONES DEL PISO ELEVADO (APOYOS 2001 A 2038)', 'MEMBER LOAD'] + lineas
        assert all(len(x) <= 79 for x in lineas)

# al final de cada carga básica (antes del '*' que precede a la siguiente)
for lc in sorted(nuevas, reverse=True):
    i = next(k for k, l in enumerate(L) if re.match(rf'^LOAD {lc} LOADTYPE', l))
    k = next(k for k in range(i + 1, len(L)) if re.match(r'^LOAD ', L[k]))
    while L[k - 1].strip() == '*':
        k -= 1
    L[k:k] = nuevas[lc]

open(STD_OUT, 'w', encoding='latin-1', newline='').write('\r\n'.join(L))

print('lado     largo   ' + '  '.join(f'carga {lc} (kg -> kg/cm)' for lc in CASOS[:3]))
for k in LINEA:
    print(f'{k:6} {LARGO[k]:7.1f}  ' + '  '.join(f'{SUMA[(k, lc)]:8.2f} -> {SUMA[(k, lc)] / LARGO[k]:8.4f}' for lc in CASOS[:3]))
for lc in CASOS:
    print(f'carga {lc}: total {sum(SUMA[(k, lc)] for k in LINEA):9.2f} kg')
