"""Mete las reacciones de los apoyos de orilla del piso elevado (2001-2038, FIXED BUT FX FZ MX MY MZ) como
cargas en el STAAD del edificio EMPO, en las mismas cargas básicas (1 CM, 2 CV, 3 CVR, 4 SX, 5 SZ).

- Reacciones: FY de la tabla SUPPORT REACTIONS del ANL del piso; la carga al edificio es la reacción con
  signo contrario (hacia abajo si el apoyo empuja hacia arriba).
- Ubicación: el piso tiene su propio origen. Su orilla (1099.36 x 900.64 cm) se centra en los ejes 1-4 y A-C
  del edificio (1100 x 900 cm); queda a menos de 0.4 cm de los ejes.
- Cada apoyo se pasa a la viga perimetral de abajo del edificio (_VIGA_APOY_INF, MCE8-14 en Y = 20, a 13 cm
  por fuera de los ejes) como carga concentrada (CON GY) a la misma altura del eje; las 4 esquinas van como
  carga de nudo en la esquina de esa viga.

usage: reacciones_piso_a_empo.py PISO.ANL EMPO_R1.1.STD EMPO_R1.2.STD
"""
import re
import sys

ANL, STD_IN, STD_OUT = sys.argv[1:4]
APOYOS = range(2001, 2039)
CASOS = (1, 2, 3, 4, 5)
TOL = 0.005                                   # kg: menos que esto no se escribe


def expand(tokens):
    out, i = [], 0
    while i < len(tokens):
        if i + 2 < len(tokens) and tokens[i + 1].upper() == 'TO':
            out += list(range(int(tokens[i]), int(tokens[i + 2]) + 1)); i += 3
        else:
            out.append(int(tokens[i])); i += 1
    return out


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
txt = open(STD_IN, encoding='latin-1').read()
L = txt.replace('\r', '').split('\n')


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

g = ''
i = next(k for k, l in enumerate(L) if l.startswith('_VIGA_APOY_INF'))
while True:
    g += L[i].rstrip().rstrip('-') + ' '
    if not L[i].rstrip().endswith('-'):
        break
    i += 1
VIGA = expand(g.split()[1:])
apoyos_edif = [int(n) for n in re.findall(r'\d+', L[L.index('SUPPORTS') + 1].split('FIXED')[0])]

# ejes del edificio (columnas) y orilla del piso
ex = sorted({J[n][0] for n in apoyos_edif}); ez = sorted({J[n][2] for n in apoyos_edif})
px = [P[n][0] for n in APOYOS]; pz = [P[n][2] for n in APOYOS]
DX = (ex[0] + ex[-1]) / 2 - (min(px) + max(px)) / 2
DZ = (ez[0] + ez[-1]) / 2 - (min(pz) + max(pz)) / 2
# líneas de la viga perimetral
vn = {n for m in VIGA for n in M[m]}
vx = sorted({J[n][0] for n in vn}); vz = sorted({J[n][2] for n in vn})
X0, X1, Z0, Z1 = vx[0], vx[-1], vz[0], vz[-1]
esquina = {(a, b): next(n for n in vn if abs(J[n][0] - a) < 0.01 and abs(J[n][2] - b) < 0.01)
           for a in (X0, X1) for b in (Z0, Z1)}


def en_viga(eje, fijo, s):
    """Barra de la viga perimetral sobre la línea eje=fijo ('x' o 'z') que contiene la coordenada s."""
    k_f, k_s = (0, 2) if eje == 'x' else (2, 0)
    for m in VIGA:
        a, b = M[m]
        if abs(J[a][k_f] - fijo) < 0.01 and abs(J[b][k_f] - fijo) < 0.01:
            lo, hi = sorted((J[a][k_s], J[b][k_s]))
            if lo - 1e-6 <= s <= hi + 1e-6:
                return m, round(abs(s - J[a][k_s]), 2)
    raise ValueError((eje, fijo, s))


lugar = {}
for n in APOYOS:
    x, z = P[n][0] + DX, P[n][2] + DZ
    lado_x = 0 if abs(P[n][0] - min(px)) < 0.01 else (1 if abs(P[n][0] - max(px)) < 0.01 else None)
    lado_z = 0 if abs(P[n][2] - min(pz)) < 0.01 else (1 if abs(P[n][2] - max(pz)) < 0.01 else None)
    if lado_x is not None and lado_z is not None:
        lugar[n] = ('nudo', esquina[((X0, X1)[lado_x], (Z0, Z1)[lado_z])])
    elif lado_z is not None:
        lugar[n] = ('barra',) + en_viga('z', (Z0, Z1)[lado_z], x)
    elif lado_x is not None:
        lugar[n] = ('barra',) + en_viga('x', (X0, X1)[lado_x], z)
    else:
        raise ValueError(n)


def f(v):
    s = f'{v:.2f}'
    return '0.00' if s == '-0.00' else s


nuevas = {}
for lc in CASOS:
    barras, nudos = [], []
    for n in APOYOS:
        q = -R[(n, lc)]
        if abs(q) < TOL:
            continue
        if lugar[n][0] == 'barra':
            barras.append(f'{lugar[n][1]} CON GY {f(q)} {lugar[n][2]:.2f}')
        else:
            nudos.append(f'{lugar[n][1]} FY {f(q)}')
    if barras or nudos:
        bl = ['*REACCIONES DEL PISO ELEVADO (APOYOS 2001 A 2038)']
        if barras:
            bl += ['MEMBER LOAD'] + barras
        if nudos:
            bl += ['JOINT LOAD'] + nudos
        nuevas[lc] = bl

# se insertan al final de cada carga básica (antes del '*' que precede a la siguiente)
for lc in sorted(nuevas, reverse=True):
    i = next(k for k, l in enumerate(L) if re.match(rf'^LOAD {lc} LOADTYPE', l))
    k = next(k for k in range(i + 1, len(L)) if re.match(r'^LOAD ', L[k]))
    while L[k - 1].strip() == '*':
        k -= 1
    L[k:k] = nuevas[lc]

open(STD_OUT, 'w', encoding='latin-1', newline='').write('\r\n'.join(L))

print(f'desplazamiento piso -> edificio: DX = {DX:.3f}  DZ = {DZ:.3f}')
for lc in CASOS:
    tot = sum(-R[(n, lc)] for n in APOYOS)
    print(f'carga {lc}: {len(nuevas.get(lc, [])) and len(nuevas[lc]) - 2} líneas, suma FY = {tot:.2f} kg')
