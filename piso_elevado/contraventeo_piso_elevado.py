"""Contraventeo del piso elevado SAYER Villahermosa.

Toma el modelo del piso (R1.4) y le agrega contravientos en X entre pares de apoyos vecinos: dos
diagonales de tope a base, con un nudo donde se cruzan, articuladas (MY MZ) en sus extremos y continuas
en el cruce. Perfil: PMIL cal 14 = C-14 de la tabla 1 del modelo (P1000 SENCILLO CAL 14, la misma de
los largueros; R1.3). Cada contraviento = 1 nudo (4001+) y 4 barras (4001+), todas del extremo (tope o
base de un apoyo) al nudo del cruce.

Orientación: en la tabla 1 el eje local z del P1000 es su eje de simetría (IZ 8.06 > IY 6.37), o sea
hacia donde abre el canal. Con BETA 0 el eje local z de una diagonal queda horizontal y perpendicular a su plano:
los cuernitos apuntan hacia Z en los contravientos en sentido X y hacia X en los de sentido Z (el modelo
traía BETA 90 ALL por los largueros; ahora el BETA 90 va solo a largueros, apoyos, colitas y tiras, y los
contravientos se quedan en BETA 0).

R1.0 (antes R1.3, como lo corrió el usuario): el bloque C-14 de ejes 1-6 x filas E-H sigue en C-14 hacia
la orilla: colitas 2010 a 2015 (fila H) y 2023 a 2026 (eje 1), y los tramos de tira 3011 a 3016 y
3026 a 3029.
usage: contraventeo_piso_elevado.py BASE.STD SALIDA.STD   (BASE: el R1.4 sin contravientos, commit b5a6f44)
"""
import re
import sys

BASE, OUT = sys.argv[1], sys.argv[2]

PERFIL = 'UPTABLE 1 C-14'                  # P1000 sencillo cal 14 (tabla 1 del modelo)
FILAS = 'ABCDEFGH'                          # en Z; los ejes 1-9 van en X

BAHIAS = [
    # sentido Z (plano del eje): eje 1 uno sí y uno no; eje 9 solo las esquinas
    'A1-B1', 'C1-D1', 'E1-F1', 'G1-H1', 'A9-B9', 'G9-H9',
    # sentido X (plano de la fila): ejes 6-7 en todas las filas; 1-2 y 8-9 en las esquinas
    'A1-A2', 'A6-A7', 'A8-A9', 'B6-B7', 'C6-C7', 'D6-D7', 'E6-E7', 'F6-F7', 'G6-G7',
    'H1-H2', 'H6-H7', 'H8-H9',
    # R1.1, sentido Z: ejes 2 a 5 en las orillas (A-B y G-H), como el eje 9
    'A2-B2', 'G2-H2', 'A3-B3', 'G3-H3', 'A4-B4', 'G4-H4', 'A5-B5', 'G5-H5',
]

texto = open(BASE, newline='').read()
EOL = '\r\n' if '\r\n' in texto else '\n'
lineas = texto.split(EOL)

# ---- coordenadas de los nudos
i0 = lineas.index('JOINT COORDINATES') + 1
i1 = lineas.index('MEMBER INCIDENCES')
nudos = {}
for item in ';'.join(lineas[i0:i1]).split(';'):
    v = item.split()
    if v:
        nudos[int(v[0])] = tuple(float(c) for c in v[1:4])


def apoyo(etiqueta):
    """'C6' -> (nudo de tope, nudo de base)."""
    fila, eje = FILAS.index(etiqueta[0]), int(etiqueta[1:])
    tope = 9 * fila + eje
    base = 1000 + tope
    xt, yt, zt = nudos[tope]
    xb, yb, zb = nudos[base]
    assert abs(xt - 121.92 * (eje - 1)) < 0.01 and abs(zt - 121.92 * fila) < 0.01, etiqueta
    assert abs(xt - xb) < 1e-6 and abs(zt - zb) < 1e-6 and yt == 0 and yb < 0, etiqueta
    return tope, base


def num(v):
    s = f'{v:.3f}'.rstrip('0').rstrip('.')
    return '0' if s in ('-0', '') else s


def renglones(items, ancho=79):
    out, cur = [], ''
    for it in items:
        nuevo = it if not cur else cur + '; ' + it
        if len(nuevo) > ancho:
            out.append(cur)
            cur = it
        else:
            cur = nuevo
    if cur:
        out.append(cur)
    return out


nuevos_nudos, nuevas_barras = [], []
for k, bahia in enumerate(BAHIAS, start=1):
    p, q = bahia.split('-')
    tp, bp = apoyo(p)
    tq, bq = apoyo(q)
    # una sola dirección: vecinos en el mismo eje (Z) o en la misma fila (X)
    assert (p[0] == q[0]) != (p[1:] == q[1:]), bahia
    hp, hq = -nudos[bp][1], -nudos[bq][1]
    s = hp / (hp + hq)                      # cruce de las diagonales (tope P-base Q y base P-tope Q)
    c = tuple(a + s * (b - a) for a, b in zip(nudos[tp], nudos[bq]))
    c2 = tuple(a + s * (b - a) for a, b in zip(nudos[bp], nudos[tq]))
    assert all(abs(u - w) < 1e-6 for u, w in zip(c, c2)), bahia
    nc = 4000 + k
    assert nc not in nudos
    nuevos_nudos.append(f'{nc} ' + ' '.join(num(v) for v in c))
    m = 4000 + 4 * (k - 1)
    for j, extremo in enumerate((tp, bq, bp, tq), start=1):
        nuevas_barras.append(f'{m + j} {extremo} {nc}')

ultima = 4000 + 4 * len(BAHIAS)
rango = f'4001 TO {ultima}'


def insertar(antes_de=None, despues_de=None, nuevas=()):
    ancla = antes_de or despues_de
    assert lineas.count(ancla) == 1, ancla
    i = lineas.index(ancla) + (0 if antes_de else 1)
    lineas[i:i] = list(nuevas)


insertar(antes_de='MEMBER INCIDENCES', nuevas=renglones(nuevos_nudos))
insertar(antes_de='START GROUP DEFINITION', nuevas=renglones(nuevas_barras))
insertar(despues_de='_APOYOS_ 1001 TO 1072', nuevas=[f'_CONTRAVIENTOS_ {rango}'])
insertar(despues_de='1001 TO 1072 TABLE ST PIPE OD 4.8 ID 4.344', nuevas=[f'{rango} {PERFIL}'])
insertar(despues_de='2001 TO 2034 START MY MZ', nuevas=[f'{rango} START MY MZ'])


def cambiar(viejo, *nuevas):
    assert lineas.count(viejo) == 1, viejo
    i = lineas.index(viejo)
    lineas[i:i + 1] = list(nuevas)


cambiar('BETA 90 ALL', 'BETA 90 MEMB 1 TO 127 1001 TO 1072 2001 TO 2034 3001 TO 3038')
# bloque C-14 hacia la orilla: colitas y tramos de tira
cambiar('98 TO 100 104 TO 106 UPTABLE 1 C-14',
        '98 TO 100 104 TO 106 2010 TO 2015 2023 TO 2026 3011 TO 3016 3026 TO 3028 -', '3029 UPTABLE 1 C-14')
cambiar('2001 TO 2034 3001 TO 3038 UPTABLE 1 C-16',
        '2001 TO 2009 2016 TO 2022 2027 TO 2034 3001 TO 3010 3017 TO 3025 -', '3030 TO 3038 UPTABLE 1 C-16')

assert all(len(l) <= 79 for l in lineas)
open(OUT, 'w', newline='').write(EOL.join(lineas))
print(f'{len(BAHIAS)} contravientos: nudos 4001 a {4000 + len(BAHIAS)}, barras {rango}')
