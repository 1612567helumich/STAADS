"""Renderiza la textura de piso (transparente) y las láminas (planta, cubierta, cortes) a WebP.

uso: render_sheets.py NVb.pkl MPb.pkl carpeta_salida
"""
import sys, os, json, math, pickle
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bcs

nvp, mpp, outd = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(outd, exist_ok=True)
NV = pickle.load(open(nvp, 'rb'))
MP = pickle.load(open(mpp, 'rb'))
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
FONTB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'

def L(p):
    return p[1].split('$')[-1]

def line_color(layer, kind):
    l = layer.upper()
    if 'EJE' in l: return (196, 86, 26)
    if 'AMBIENTACION' in l: return (178, 182, 186)
    if 'PRO' in l or 'AUXILIAR' in l: return (150, 156, 162)
    if 'ACERO' in l: return (31, 78, 121)
    if 'VID' in l or 'CRISTAL' in l: return (58, 138, 186)
    if 'ALUMINIO' in l: return (120, 128, 140)
    return (38, 42, 48)

def fill_color(layer):
    l = layer.upper()
    if 'PSJ-AZUL' in l: return (92, 120, 168)
    if 'CRISTAL' in l: return (204, 230, 246)
    if 'MOBILIARIO' in l: return (234, 236, 238)
    if 'AMBIENTACION' in l: return (240, 240, 240)
    if 'CONCRETO' in l: return (214, 212, 204)
    if 'HATCH' in l: return (196, 200, 206)
    return (226, 229, 232)

def render(polys, win, px, out, bg=(255, 255, 255, 255), ss=2, fills=True, keep=None, transform=None,
           line_fn=line_color, width_fn=None, extra=None, quality=88, lossless=False):
    x0, y0, x1, y1 = win
    W = px * ss
    s = W / (x1 - x0)
    H = int(round((y1 - y0) * s))
    img = Image.new('RGBA', (W, H), bg)
    dr = ImageDraw.Draw(img)
    def P(x, y):
        if transform: x, y = transform(x, y)
        return ((x - x0) * s, (y1 - y) * s)
    if fills:
        for p in polys:
            if p[2] == 'HATCH_S' and (keep is None or keep(p)):
                pts = [P(x, y) for x, y in p[4]]
                if len(pts) >= 3:
                    dr.polygon(pts, fill=fill_color(L(p)))
    for p in polys:
        if keep is not None and not keep(p):
            continue
        if p[2] in ('HATCH_S', 'HATCH'):
            continue
        pts = [P(x, y) for x, y in p[4]]
        if p[3]: pts.append(pts[0])
        c = line_fn(L(p), p[2])
        if c is None: continue
        w = width_fn(L(p), p[2]) if width_fn else ss
        dr.line(pts, fill=c, width=w)
    if extra: extra(img, dr, P, s)
    img = img.resize((px, int(round(H / ss))), Image.LANCZOS)
    img.save(out, 'WEBP', quality=quality, lossless=lossless, method=6)
    print('saved', out, img.size, os.path.getsize(out) // 1024, 'KB')
    return img.size

# ------------------------------------------------------------------ textura de piso (planta baja)
FLOOR_WIN = (-4.0, -6.0, 80.0, 36.0)   # 84 x 42 m -> 4096 x 2048
floor_drop = {'A-0-PRO-SECUNDARIA', 'A-0-PRO', 'X-AUXILIAR-NOPLOT', 'A-0-SIMBOLOGIA', 'A-0-PRO-EST', 'A-PLA-MOBILIARIO'}
def floor_keep(p):
    return p[0] == 'XREF_NV_PLANTA BAJA' and L(p) not in floor_drop
def floor_line(layer, kind):
    l = layer.upper()
    if l == 'A-0-253': return (196, 86, 26, 255)
    if 'PTA' in l or 'PZA' in l: return (60, 70, 82, 255)
    return (32, 36, 42, 255)
def floor_fill(img, dr, P, s):
    pass
polys_floor = [p for p in NV['polys'] if floor_keep(p)]
def floor_fill_color(layer):
    l = layer.upper()
    if 'CRISTAL' in l: return (120, 180, 220, 255)
    if 'MOBILIARIO' in l: return (150, 156, 164, 120)
    return (60, 66, 74, 255)
def render_floor(out):
    x0, y0, x1, y1 = FLOOR_WIN
    ss = 2; px = 4096
    W = px * ss; s = W / (x1 - x0); H = int(round((y1 - y0) * s))
    img = Image.new('RGBA', (W, H), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
    def P(x, y):
        x, y = bcs.site2b(x, y)
        return ((x - x0) * s, (y1 - y) * s)
    for p in polys_floor:
        if p[2] == 'HATCH_S':
            pts = [P(x, y) for x, y in p[4]]
            if len(pts) >= 3: dr.polygon(pts, fill=floor_fill_color(L(p)))
    for p in polys_floor:
        if p[2] in ('HATCH', 'HATCH_S'): continue
        pts = [P(x, y) for x, y in p[4]]
        if p[3]: pts.append(pts[0])
        dr.line(pts, fill=floor_line(L(p), p[2]), width=3 if L(p) in ('A-PLA-MURO-BAJO', 'A-PLA-TABLAROCA', 'A-PLA-MURO') else 2)
    img = img.resize((px, int(round(H / ss))), Image.LANCZOS)
    img.save(out, 'WEBP', lossless=True, method=6)
    print('saved', out, img.size, os.path.getsize(out) // 1024, 'KB')
render_floor(os.path.join(outd, 'piso.webp'))

# ------------------------------------------------------------------ lámina: planta baja con ejes
grid_x = [['DE', 0.0], ['EE', 12.5], ['FE', 25.0], ['GE', 37.5], ['HE', 50.0], ['IE', 54.51], ['JE', 58.881], ['KE', 62.5], ['LE', 74.743]]
grid_y = [['6E', 0.0], ['5E', 15.423], ['4E', 19.416], ['3E', 22.657], ['2E', 26.34], ['1E', 30.846]]
def axes_overlay(win, bubble_r=0.9):
    def extra(img, dr, P, s):
        fnt = ImageFont.truetype(FONTB, int(bubble_r * s * 0.95))
        x0, y0, x1, y1 = win
        ya, yb = -4.2, 35.0
        xa, xb = -3.0, 78.2
        for name, v in grid_x:
            a = ((v - x0) * s, (y1 - ya) * s); b = ((v - x0) * s, (y1 - yb) * s)
            dashed(dr, a, b, (196, 86, 26), max(2, int(s * 0.03)), s)
            for c in (a, b):
                cy = c[1] + (bubble_r * s if c is a else -bubble_r * s)
                dr.ellipse([c[0] - bubble_r * s, cy - bubble_r * s, c[0] + bubble_r * s, cy + bubble_r * s], outline=(196, 86, 26), width=max(2, int(s * 0.05)), fill=(255, 255, 255))
                dr.text((c[0], cy), name, fill=(196, 86, 26), font=fnt, anchor='mm')
        for name, v in grid_y:
            a = ((xa - x0) * s, (y1 - v) * s); b = ((xb - x0) * s, (y1 - v) * s)
            dashed(dr, a, b, (196, 86, 26), max(2, int(s * 0.03)), s)
            for c in (a, b):
                cx = c[0] - (bubble_r * s if c is a else -bubble_r * s)
                dr.ellipse([cx - bubble_r * s, c[1] - bubble_r * s, cx + bubble_r * s, c[1] + bubble_r * s], outline=(196, 86, 26), width=max(2, int(s * 0.05)), fill=(255, 255, 255))
                dr.text((cx, c[1]), name, fill=(196, 86, 26), font=fnt, anchor='mm')
    return extra

def dashed(dr, a, b, col, w, s, dash=1.2, gap=0.5):
    L_ = math.hypot(b[0] - a[0], b[1] - a[1])
    if L_ == 0: return
    ux, uy = (b[0] - a[0]) / L_, (b[1] - a[1]) / L_
    t = 0.0
    while t < L_:
        t2 = min(L_, t + dash * s)
        dr.line([(a[0] + ux * t, a[1] + uy * t), (a[0] + ux * t2, a[1] + uy * t2)], fill=col, width=w)
        t = t2 + gap * s

plan_win = (-7.0, -8.0, 82.0, 39.5)
plan_polys = [p for p in NV['polys'] if p[0] in ('XREF_NV_PLANTA BAJA', 'XREF_NV_ESTRUCTURA') and L(p) not in ('X-AUXILIAR-NOPLOT',)]
def plan_line(layer, kind):
    l = layer.upper()
    if l == 'A-0-PRO-SECUNDARIA': return (176, 150, 110)
    return line_color(layer, kind)
render(plan_polys, plan_win, 3200, os.path.join(outd, 'lam_planta.webp'), transform=bcs.site2b, line_fn=plan_line,
       extra=axes_overlay(plan_win), quality=86)

# ------------------------------------------------------------------ lámina: cubierta
cub_polys = [p for p in NV['polys'] if p[0] == 'XREF_IB_CUBIERTA' and L(p) not in ('PDF_Solid Fills',)]
render(cub_polys, plan_win, 3200, os.path.join(outd, 'lam_cubierta.webp'), transform=bcs.site2b,
       extra=axes_overlay(plan_win), quality=86)

# ------------------------------------------------------------------ láminas: cortes de la nave (bloque _XREF_IB_SECCIONES)
sec = [p for p in MP['polys'] if p[0] == '_XREF_IB_SECCIONES']
def sec_line(layer, kind):
    l = layer.upper()
    if 'AMBIENTACION' in l: return (186, 190, 194)
    return line_color(layer, kind)
cortes = [
    ('lam_corte_long_A.webp', (-0.5, -3.5, 81.5, 27.5), 3200),
    ('lam_corte_trans_B.webp', (146.0, -3.5, 192.5, 27.5), 2400),
    ('lam_corte_long_C.webp', (233.5, -3.5, 319.0, 27.5), 3200),
    ('lam_corte_trans_D.webp', (338.0, -3.5, 402.5, 27.5), 2600),
]
for name, win, px in cortes:
    x0, y0, x1, y1 = win
    pp = [p for p in sec if any(x0 <= x <= x1 and y0 <= y <= y1 for x, y in p[4][:3])]
    render(pp, win, px, os.path.join(outd, name), line_fn=sec_line, quality=86)

json.dump({'piso': {'win': FLOOR_WIN}}, open(os.path.join(outd, 'sheets.json'), 'w'))
