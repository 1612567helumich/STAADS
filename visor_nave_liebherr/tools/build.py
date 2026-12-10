"""Arma index.html autocontenido: plantilla + datos de la nave + láminas WebP + three.js + app.

uso: python3 tools/build.py            (desde la carpeta visor_nave_liebherr/)
Lee  src/visor.html, src/app.js, vendor/three-0.160.0.bundle.js, data/nave.json, planos/*.webp, planos/sheets.json
Escribe index.html
"""
import base64, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
P = lambda *a: os.path.join(ROOT, *a)

SHEETS = [  # clave, título, nombre corto (botón del inspector)
    ('lam_planta', 'Planta baja con ejes', 'planta'),
    ('lam_cubierta', 'Planta de cubierta', 'cubierta'),
    ('lam_corte_long_A', 'Corte longitudinal A · mirando al sur', 'corte A'),
    ('lam_corte_trans_B', 'Corte transversal B · mirando al este', 'corte B'),
    ('lam_corte_long_C', 'Corte longitudinal C · mirando al norte', 'corte C'),
    ('lam_corte_trans_D', 'Corte transversal D', 'corte D'),
]


THREE_NOTICE = '/* three.js r160 (con OrbitControls y CSS2DRenderer) · MIT License · Copyright © 2010-2023 three.js authors · ver vendor/LICENSE-three.txt */\n'


def webp_size(b):
    """Ancho y alto de un WebP (VP8, VP8L o VP8X)."""
    if b[12:16] == b'VP8X':
        return 1 + int.from_bytes(b[24:27], 'little'), 1 + int.from_bytes(b[27:30], 'little')
    if b[12:16] == b'VP8L':
        v = int.from_bytes(b[21:25], 'little')
        return (v & 0x3FFF) + 1, ((v >> 14) & 0x3FFF) + 1
    if b[12:16] == b'VP8 ':
        return int.from_bytes(b[26:28], 'little') & 0x3FFF, int.from_bytes(b[28:30], 'little') & 0x3FFF
    raise ValueError('WebP no reconocido')


def data_uri(path):
    b = open(path, 'rb').read()
    return 'data:image/webp;base64,' + base64.b64encode(b).decode('ascii'), webp_size(b)


def safe_json(obj):
    s = json.dumps(obj, ensure_ascii=False, separators=(',', ':'))
    return s.replace('</', '<\\/')  # nunca cerrar el <script> por accidente


def main():
    html = open(P('src', 'visor.html'), encoding='utf-8').read()
    app = open(P('src', 'app.js'), encoding='utf-8').read()
    three = open(P('vendor', 'three-0.160.0.bundle.js'), encoding='utf-8').read()
    nave = json.load(open(P('data', 'nave.json'), encoding='utf-8'))
    meta = json.load(open(P('planos', 'sheets.json'), encoding='utf-8'))

    planos = {}
    for key, title, short in SHEETS:
        src, (w, h) = data_uri(P('planos', key + '.webp'))
        planos[key] = {'title': title, 'short': short, 'src': src, 'w': w, 'h': h}
    src, (w, h) = data_uri(P('planos', 'piso.webp'))
    planos['piso'] = {'title': 'Planta baja (textura de piso)', 'src': src, 'w': w, 'h': h, 'win': meta['piso']['win']}

    for name, code in (('three', three), ('app', app)):
        if '</script' in code.lower():
            sys.exit(f'{name} contiene "</script": no se puede incrustar')
    for ph in ('__NAVE_DATA__', '__PLANOS_DATA__', '<!--THREE_BUNDLE-->', '<!--APP-->'):
        if html.count(ph) != 1:
            sys.exit(f'falta el marcador {ph} en la plantilla')

    out = (html.replace('__NAVE_DATA__', safe_json(nave))
               .replace('__PLANOS_DATA__', safe_json(planos))
               .replace('<!--THREE_BUNDLE-->', '<script>' + THREE_NOTICE + three + '</script>')
               .replace('<!--APP-->', '<script>\n' + app + '\n</script>'))
    open(P('index.html'), 'w', encoding='utf-8').write(out)
    print(f'index.html {len(out.encode("utf-8")) / 1048576:.2f} MiB')


if __name__ == '__main__':
    main()
