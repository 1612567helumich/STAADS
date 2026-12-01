"""Modelo STAAD del piso elevado autonivelante de SAYER Villahermosa (apoyos del piso).

Genera 001_PISO_ELEVADO_VILLAHERMOSA_SAYER_R1.2.STD (UNIT CM KG, mismas coordenadas X-Z que el modelo del
edificio; N.P.T. = +33 cm) y una estimación rápida de lo que debe dar (diafragma rígido + pedestales
en voladizo), para saber si los pedestales necesitan contraventeo.

Geometría del plano 001_SAYER_DESNIVEL_R1.0 (corte ejes 1–4): pedestales a cada 1219.2 mm (4 ft) en las dos
direcciones; N.P.T. = 330 mm sobre el firme del eje 4; cuerda 41.3×41.3 bajo triplay + piso tachonado (21 mm);
placa de cabeza 224×224×4.76 con espárrago de 5/8″; tubo Ø48 de 200/300/400/500 mm según la altura; placa base
200×200×6.4 con anclas de 3/8″. Altura de cada línea de pedestales (firme a la cuerda) = las cotas del plano.
En Z (A–C) el corte no dice nada: mismos 1219.2 mm, centrados entre A y C. Se omiten los 6 pedestales que caen
sobre la placa base de una columna (ejes 2 y 3).
usage: gen_std_piso_elevado.py OUT.STD
"""
import math
import sys

OUT = sys.argv[1]

# ---------------- datos (cámbialos aquí y vuelve a generar) ----------------
NPT = 33.0                      # cm sobre el firme del eje 4
MOD = 121.92                    # cm, 4 ft
BORDE = 8.95                    # cm: el piso llega a la cara interior del muro, fuera de los ejes extremos
DECK = 2.1                      # cm: triplay 16 mm + piso tachonado + holgura, hasta la cara superior de la cuerda
CUERDA_H = 4.13                 # cm
HEAD_T = 0.476                  # cm: placa de cabeza 3/16″
BASE_T = 0.64                   # cm: placa base 1/4″
TUBO_OD = 4.83                  # cm: tubo S0520181 (plano GMI S0150239 R4), Ø48 mm del corte
TUBO_T = {20: 0.32, 30: 0.23, 40: 0.23, 50: 0.23}   # cm, por largo de tubo: deducido del peso del plano S0150239
                                # (200 mm: 0.70 kg -> 3.2 mm; 300 mm: 0.783 kg -> 2.3 mm); 400 y 500 no vienen: como el de 300
ROD_D = 1.3626                  # cm: diámetro equivalente al área de esfuerzo de 5/8″-11 UNC (1.458 cm²)
CUERDA_T = 0.152                # cm: cal 16 (la del lado del eje 4 en el corte; la otra es cal 14)
CM_PISO = 0.0035                # kg/cm²: 35 kg/m² triplay + charolas + acabado (SUPUESTO); el peso propio aparte
CV, CVR = 0.035, 0.0315         # kg/cm²: 350 / 315 kg/m² (comercio, Wm y Wa = 0.9 Wm) (SUPUESTO)
C_SISMO = 0.37                  # mismo coeficiente que el modelo del edificio (SELFWEIGHT X 0.37)
CABEZA_ARTICULADA = True        # True: pedestal en voladizo (conservador); False: cabeza empotrada a las cuerdas

GX = {'1': -851, '2': -451, '3': -51, '4': 249}
GZ = {'A': -1556, 'B': -1056, 'C': -656}
X0, X1 = GX['1'] - BORDE, GX['4'] + BORDE
Z0, Z1 = GZ['A'] - BORDE, GZ['C'] + BORDE


def terreno(x):                 # cara superior del firme (cm)
    t = min(1.0, max(0.0, (x - 249) / (-851 - 249)))
    return -38.0 * t


def along(a0, lo, hi):
    out, v = [], a0 - math.floor((a0 - lo) / MOD) * MOD
    while v <= hi + 1e-6:
        out.append(round(v, 3)); v += MOD
    return out


XS = along(GX['2'] + 10.5, X0 + 10, X1 - 10)                       # 10.5 cm a la derecha del eje 2, como el corte
ZS = along(GZ['A'] + (900 - 7 * MOD) / 2, Z0 + 10, Z1 - 10)        # centrados entre A y C
COLS = [(x, z) for x in GX.values() for z in GZ.values()]
PED = [(x, z) for z in ZS for x in XS if not any(abs(cx - x) < 25 and abs(cz - z) < 25 for cx, cz in COLS)]

# Alturas de apoyo del plano (cotas, mm): del firme a la cabeza del pedestal (cara inferior de la cuerda),
# de la línea del eje 1 a la del eje 4, y el tubo que marca el plano en cada una
COTAS_MM = [631.6, 589.1, 546.5, 503.9, 461.3, 418.8, 377.2, 334.6, 292.0]
TUBOS_CM = [50, 50, 50, 40, 40, 30, 30, 20, 20]
assert len(XS) == len(COTAS_MM) == len(TUBOS_CM)
Y_CB = NPT - 6.2                        # cara inferior de la cuerda: 62 mm bajo el N.P.T. (plano)
Y_C = round(Y_CB + CUERDA_H / 2, 3)     # eje de la cuerda: nudos de la retícula
Y_HEAD = Y_CB - HEAD_T                  # cara inferior de la placa de cabeza (articulación)


def base_y(x):                          # firme bajo el pedestal: la cota del plano, medida desde la cuerda
    return round(Y_CB - COTAS_MM[XS.index(x)] / 10, 3)


def tubo_len(x):                        # tubo del plano (200/300/400/500 mm); coincide con la regla del corte
    L = TUBOS_CM[XS.index(x)]
    assert L == min(50, max(20, math.floor((Y_CB - base_y(x) - 4.5) / 10) * 10))
    return L


# ---------------- propiedades ----------------
def pipe(od, t):
    di = od - 2 * t
    A = math.pi / 4 * (od ** 2 - di ** 2); I = math.pi / 64 * (od ** 4 - di ** 4)
    return A, I, 2 * I, I / (od / 2)


def strut(b=4.13, h=4.13, t=CUERDA_T, lip_in=0.80, lip_dn=0.83):
    """canal unicanal con labios hacia adentro (abierto arriba): A, Ix (eje horizontal), Iy, J, Sx_min"""
    segs = []   # (x0, y0, x1, y1) en la línea media
    xo, yt = b / 2 - t / 2, h - t / 2
    segs += [(-xo, t / 2, xo, t / 2), (-xo, t / 2, -xo, yt), (xo, t / 2, xo, yt)]
    xl = b / 2 - lip_in + t / 2
    segs += [(-xo, yt, -xl, yt), (xo, yt, xl, yt), (-xl, yt, -xl, h - lip_dn), (xl, yt, xl, h - lip_dn)]
    A = sum(math.hypot(x1 - x0, y1 - y0) * t for x0, y0, x1, y1 in segs)
    yc = sum(math.hypot(x1 - x0, y1 - y0) * t * (y0 + y1) / 2 for x0, y0, x1, y1 in segs) / A
    Ix = Iy = 0.0
    for x0, y0, x1, y1 in segs:
        L = math.hypot(x1 - x0, y1 - y0); a = L * t; ym, xm = (y0 + y1) / 2, (x0 + x1) / 2
        if abs(x1 - x0) < 1e-9:   # vertical
            Ix += t * L ** 3 / 12 + a * (ym - yc) ** 2; Iy += L * t ** 3 / 12 + a * xm ** 2
        else:                     # horizontal
            Ix += L * t ** 3 / 12 + a * (ym - yc) ** 2; Iy += t * L ** 3 / 12 + a * xm ** 2
    J = sum(math.hypot(x1 - x0, y1 - y0) * t ** 3 / 3 for x0, y0, x1, y1 in segs)
    return A, Ix, Iy, J, Ix / max(yc, h - yc)


TUBO = {L: pipe(TUBO_OD, t) for L, t in TUBO_T.items()}   # L -> (A, I, J, S)
A_R = math.pi * ROD_D ** 2 / 4; I_R = math.pi * ROD_D ** 4 / 64; S_R = math.pi * ROD_D ** 3 / 32
A_C, IX_C, IY_C, J_C, S_C = strut()
E = 2.0389e6

# ---------------- nudos ----------------
J = {}                                   # num -> (x, y, z)
grid = {}                                # (i, j) -> nudo
gx = [X0] + XS + [X1]; gz = [Z0] + ZS + [Z1]
n = 1001
for j, z in enumerate(ZS, 1):
    for i, x in enumerate(XS, 1):
        grid[i, j] = n; J[n] = (x, Y_C, z); n += 1
n = 2001
for j in range(len(gz)):
    for i in range(len(gx)):
        if (i in (0, len(gx) - 1)) or (j in (0, len(gz) - 1)):
            grid[i, j] = n; J[n] = (gx[i], Y_C, gz[j]); n += 1
perim = [grid[k] for k in grid if grid[k] >= 2001]
PEDS = []
for k, (x, z) in enumerate(PED, 1):
    yb = base_y(x); L = tubo_len(x)
    i, j = XS.index(x) + 1, ZS.index(z) + 1
    J[k] = (x, yb, z); J[100 + k] = (x, round(yb + BASE_T + L, 3), z); J[200 + k] = (x, round(Y_HEAD, 3), z)
    PEDS.append(dict(k=k, x=x, z=z, yb=yb, L=L, top=grid[i, j], Lr=Y_HEAD - (yb + BASE_T + L), H=Y_HEAD - yb))

# ---------------- barras ----------------
M = {}
for p in PEDS:
    k = p['k']; M[k] = (k, 100 + k); M[100 + k] = (100 + k, 200 + k); M[200 + k] = (200 + k, p['top'])
m = 1001
for j in range(1, len(ZS) + 1):                       # cuerdas en X (incluye tramos al borde)
    for i in range(len(gx) - 1):
        M[m] = (grid[i, j], grid[i + 1, j]); m += 1
m = 2001
for i in range(1, len(XS) + 1):                       # cuerdas en Z
    for j in range(len(gz) - 1):
        M[m] = (grid[i, j], grid[i, j + 1]); m += 1
m = 3001
for j in (0, len(gz) - 1):                            # perfil perimetral en X
    for i in range(len(gx) - 1):
        M[m] = (grid[i, j], grid[i + 1, j]); m += 1
for i in (0, len(gx) - 1):                            # perfil perimetral en Z
    for j in range(len(gz) - 1):
        M[m] = (grid[i, j], grid[i, j + 1]); m += 1


# ---------------- cargas sísmicas en los nudos de la retícula (área tributaria) ----------------
def trib(i, j):
    wx = ((gx[i + 1] if i + 1 < len(gx) else gx[i]) - (gx[i - 1] if i > 0 else gx[i])) / 2
    wz = ((gz[j + 1] if j + 1 < len(gz) else gz[j]) - (gz[j - 1] if j > 0 else gz[j])) / 2
    return wx * wz


AREA = (X1 - X0) * (Z1 - Z0)
assert abs(sum(trib(i, j) for (i, j) in grid) - AREA) < 1e-6
q_s = C_SISMO * (CM_PISO + CVR)
center = min((n for (i, j), n in grid.items() if n < 2001), key=lambda n: (J[n][0] - (X0 + X1) / 2) ** 2 + (J[n][2] - (Z0 + Z1) / 2) ** 2)


def rng(nums):
    nums = sorted(nums); out = []; a = b = nums[0]
    for v in nums[1:]:
        if v == b + 1: b = v
        else: out.append((a, b)); a = b = v
    out.append((a, b))
    return " ".join(f"{a}" if a == b else f"{a} TO {b}" for a, b in out)


def wrap(prefix, text, width=75):
    words, lines, cur = text.split(), [], prefix
    for w in words:
        if len(cur) + len(w) + 1 > width:
            lines.append(cur + " -"); cur = w
        else:
            cur = (cur + " " + w).strip() if cur else w
    lines.append(cur)
    return "\n".join(lines)


ped_ids = [p['k'] for p in PEDS]
L = []
w = L.append
w("STAAD SPACE")
w("START JOB INFORMATION")
w("ENGINEER DATE 01-DEC-26")
w("END JOB INFORMATION")
w("INPUT WIDTH 79")
w("* PISO ELEVADO AUTONIVELANTE SAYER VILLAHERMOSA - APOYOS DEL PISO R1.2")
w("* Plano 001_SAYER_DESNIVEL_R1.0. Pedestales a 1219.2 mm en X y Z, N.P.T. +33 cm.")
w("* Altura de apoyo (firme a la cuerda) = cotas del plano, del eje 1 al eje 4:")
w("* " + " ".join(f"{c:g}" for c in COTAS_MM) + " mm.")
w("* Nudos 1-66 base (firme), 101-166 tope del tubo, 201-266 bajo la placa de")
w("* cabeza; 1001+ reticula de cuerdas (eje de cuerda), 2001+ borde del piso.")
w("* Barras 1-66 tubo D48.3 (S0150239: 3.2 mm el de 200, 2.3 mm los demas),")
w("* 101-166 esparrago 5/8 (tuerca 5/8 soldada en el tubo), placa base 225 mm,")
w("* 201-266 placa de cabeza, 1001+/2001+ cuerdas 41x41 cal 16, 3001+ perimetro.")
w(f"* Cargas supuestas: CM piso {CM_PISO * 1e4:.0f} kg/m2 + peso propio; CV {CV * 1e4:.0f}, CVR {CVR * 1e4:.0f} kg/m2;")
w(f"* sismo {C_SISMO} (CM+CVR) como el edificio. Diafragma rigido (triplay) en las cuerdas.")
w("UNIT CM KG")
w("JOINT COORDINATES")
for k in sorted(J):
    x, y, z = J[k]
    w(f"{k} {x:g} {y:g} {z:g};")
w("MEMBER INCIDENCES")
for k in sorted(M):
    a, b = M[k]
    w(f"{k} {a} {b};")
w("DEFINE MATERIAL START")
w("ISOTROPIC STEEL")
w(f"E {E:g}")
w("POISSON 0.3")
w("DENSITY 0.00785")
w("ALPHA 1.2e-05")
w("DAMP 0.03")
w("END DEFINE MATERIAL")
w("MEMBER PROPERTY AMERICAN")
for t_ in sorted(set(TUBO_T.values()), reverse=True):
    ids = [p["k"] for p in PEDS if TUBO_T[p["L"]] == t_]
    if ids: w(wrap("", f"{rng(ids)} TABLE ST PIPE OD {TUBO_OD:g} ID {round(TUBO_OD - 2 * t_, 3):g}"))
w(wrap("", f"{rng([100 + k for k in ped_ids])} PRIS YD {ROD_D:g}"))
w(wrap("", f"{rng([200 + k for k in ped_ids])} PRIS YD 5 ZD 5"))
w(wrap("", f"{rng([k for k in M if k >= 1001])} PRIS AX {A_C:.4f} IX {J_C:.5f} IY {IY_C:.4f} IZ {IX_C:.4f}"))
w("CONSTANTS")
w("MATERIAL STEEL ALL")
if CABEZA_ARTICULADA:
    w("* Cabeza articulada (pedestal en voladizo). Borra estas 2 lineas para")
    w("* revisar la cabeza empotrada a las cuerdas.")
    w("MEMBER RELEASE")
    w(wrap("", f"{rng([100 + k for k in ped_ids])} END MY MZ"))
w("SUPPORTS")
w(wrap("", f"{rng(ped_ids)} FIXED"))
w(wrap("", f"{rng(perim)} FIXED BUT FX FZ MX MY MZ"))
w("* Diafragma rigido: nudos interiores de la reticula (los del borde solo apoyan en Y)")
w(wrap("", f"SLAVE ZX MASTER {center} JOINT {rng([n for (i, j), n in grid.items() if n < 2001 and n != center])}"))
w("*")
w("LOAD 1 LOADTYPE NONE  TITLE CARGA MUERTA")
w("SELFWEIGHT Y -1")
w("FLOOR LOAD")
w(f"YRANGE {Y_C - 1:g} {Y_C + 1:g} FLOAD {-CM_PISO:g}")
w("LOAD 2 LOADTYPE NONE  TITLE CARGA VIVA")
w("FLOOR LOAD")
w(f"YRANGE {Y_C - 1:g} {Y_C + 1:g} FLOAD {-CV:g}")
w("LOAD 3 LOADTYPE NONE  TITLE CARGA VIVA REDUCIDA")
w("FLOOR LOAD")
w(f"YRANGE {Y_C - 1:g} {Y_C + 1:g} FLOAD {-CVR:g}")
for lc, d in ((4, 'X'), (5, 'Z')):
    w(f"LOAD {lc} LOADTYPE NONE  TITLE SISMO {d}")
    w(f"SELFWEIGHT {d} {C_SISMO:g}")
    w("JOINT LOAD")
    for (i, j), nn in sorted(grid.items(), key=lambda t: t[1]):
        w(f"{nn} F{d} {q_s * trib(i, j):.2f}")
combos = [
    (11, "DESP (CM+CV)", {1: 1, 2: 1}),
    (12, "DESP (CM+CVR+SX+0.3SZ)", {1: 1, 3: 1, 4: 1, 5: 0.3}), (13, "DESP (CM+CVR-SX+0.3SZ)", {1: 1, 3: 1, 4: -1, 5: 0.3}),
    (14, "DESP (CM+CVR+SX-0.3SZ)", {1: 1, 3: 1, 4: 1, 5: -0.3}), (15, "DESP (CM+CVR-SX-0.3SZ)", {1: 1, 3: 1, 4: -1, 5: -0.3}),
    (16, "DESP (CM+CVR+SZ+0.3SX)", {1: 1, 3: 1, 4: 0.3, 5: 1}), (17, "DESP (CM+CVR-SZ+0.3SX)", {1: 1, 3: 1, 4: 0.3, 5: -1}),
    (18, "DESP (CM+CVR+SZ-0.3SX)", {1: 1, 3: 1, 4: -0.3, 5: 1}), (19, "DESP (CM+CVR-SZ-0.3SX)", {1: 1, 3: 1, 4: -0.3, 5: -1}),
    (30, "1.3CM + 1.5CV", {1: 1.3, 2: 1.5}),
]
k = 31
for sx, sz in ((1, .3), (-1, .3), (1, -.3), (-1, -.3), (.3, 1), (-.3, 1), (.3, -1), (-.3, -1)):
    name = (f"{'+' if sx > 0 else '-'}SX{'+' if sz > 0 else '-'}0.3SZ" if abs(sx) == 1 else f"{'+' if sx > 0 else '-'}0.3SX{'+' if sz > 0 else '-'}SZ")
    combos.append((k, f"1.1 (CM+CVR{name})", {1: 1.1, 3: 1.1, 4: 1.1 * sx, 5: 1.1 * sz}))
    combos.append((k + 10, f"0.9CM + 1.1 ({name})", {1: 0.9, 4: 1.1 * sx, 5: 1.1 * sz}))
    k += 1
w("*")
for lc, title, f in sorted(combos):
    w(f"LOAD {lc} LOADTYPE NONE  TITLE {title}")
    w("REPEAT LOAD")
    w(" ".join(f"{c} {v:g}" for c, v in f.items()))
w("*")
w("PDELTA ANALYSIS")
w("LOAD LIST " + rng([c[0] for c in combos]))
w(f"PRINT JOINT DISPLACEMENTS LIST {center}")
w("PRINT SUPPORT REACTION")
w(wrap("", f"PRINT MEMBER FORCES LIST {rng([100 + k for k in ped_ids])}"))
w("FINISH")
open(OUT, "w", newline="\r\n").write("\n".join(L) + "\n")

# ---------------- estimación rápida: diafragma rígido + pedestales en voladizo ----------------
import numpy as np
xc, zc = (X0 + X1) / 2, (Z0 + Z1) / 2
W_piso = (CM_PISO + CVR) * AREA
w_cuerda = 0.00785 * A_C * sum(math.dist(J[a], J[b]) for mm, (a, b) in M.items() if mm >= 1001)
w_ped = 0.00785 * sum(TUBO[p['L']][0] * (p['L'] + BASE_T) + A_R * p['Lr'] for p in PEDS)
W = W_piso + w_cuerda + w_ped
V = C_SISMO * W
for p in PEDS:
    H, Lt = p['H'], BASE_T + p['L']
    f = (H ** 3 - (H - Lt) ** 3) / (3 * E * TUBO[p['L']][1]) + (H - Lt) ** 3 / (3 * E * I_R)
    p['k'] = 1 / f
    i, j = XS.index(p['x']) + 1, ZS.index(p['z']) + 1
    p['P'] = (CM_PISO + CVR) * trib(i, j) * 1.1
for d in ('X', 'Z'):
    K = np.zeros((3, 3))
    for p in PEDS:
        dx, dz = p['x'] - xc, p['z'] - zc; kk = p['k'] - p['P'] / p['H']
        K += kk * np.array([[1, 0, -dz], [0, 1, dx], [-dz, dx, dx * dx + dz * dz]])
    F = np.array([V, 0, 0]) if d == 'X' else np.array([0, V, 0])
    u = np.linalg.solve(K, 1.1 * F)
    rows = []
    for p in PEDS:
        dx, dz = p['x'] - xc, p['z'] - zc
        ux, uz = u[0] - u[2] * dz, u[1] + u[2] * dx
        Vi = (p['k'] - p['P'] / p['H']) * math.hypot(ux, uz)
        Mb, Mr = Vi * p['H'], Vi * p['Lr']
        rows.append((Vi, Mb, Mr, p, math.hypot(ux, uz)))
    vmax = max(rows, key=lambda r: r[0]); dmax = max(rows, key=lambda r: r[4])
    sr = max(r[3]['P'] / A_R + r[2] / S_R for r in rows); st = max(r[3]['P'] / TUBO[r[3]['L']][0] + r[1] / TUBO[r[3]['L']][3] for r in rows)
    print(f"sismo {d} (1.1): V = {1.1 * V:,.0f} kg | pedestal más cargado x={vmax[3]['x']:.1f} z={vmax[3]['z']:.1f} "
          f"H={vmax[3]['H']:.1f} cm: V={vmax[0]:,.0f} kg, M base={vmax[1]:,.0f} kg·cm, M espárrago={vmax[2]:,.0f} kg·cm | "
          f"σ espárrago máx {sr:,.0f} kg/cm², σ tubo máx {st:,.0f} kg/cm² | Δ máx {dmax[4] * 10:.1f} mm (H={dmax[3]['H']:.0f} cm)")
hs = [p['H'] for p in PEDS]
print(f"pedestales {len(PEDS)} | H {min(hs):.1f}–{max(hs):.1f} cm | tubos " + ", ".join(f"{L * 10:.0f} mm: {sum(1 for p in PEDS if p['L'] == L)}" for L in (20, 30, 40, 50)))
print(f"área {AREA / 1e4:.2f} m² | W = {W:,.0f} kg (piso {W_piso:,.0f}, cuerdas {w_cuerda:,.0f}, pedestales {w_ped:,.0f}) | V = {C_SISMO}·W = {V:,.0f} kg")
print(f"cuerda: A {A_C:.3f} cm², Ix {IX_C:.3f}, Iy {IY_C:.3f}, J {J_C:.4f} | tubo " + ", ".join(f"{L * 10} mm: A {v[0]:.2f}, I {v[1]:.2f}, S {v[3]:.2f}" for L, v in TUBO.items()) + f" | espárrago A {A_R:.3f}, S {S_R:.4f}")
print(f"nudos {len(J)}, barras {len(M)}, maestro {center}")
