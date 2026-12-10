# Visor 3D · nave industrial Liebherr (2601 LB)

Visor web autocontenido (un solo `index.html`) de la nave industrial, generado a partir de dos DXF del proyecto. Sigue el diseño del visor de conexiones de Villahermosa: barra de vistas arriba, escena 3D, panel lateral con pestañas y visor de láminas.

Abre `index.html` en cualquier navegador moderno; no necesita servidor ni internet (las fuentes de Google son opcionales).

> Modelo aproximado para revisión visual. No sustituye los planos ejecutivos ni la ingeniería estructural.

## Qué muestra

- **Estructura:** 26 columnas W 457 × 191 con ménsulas de grúa, 7 armaduras de dos aguas (ejes DE, EE, FE, GE, HE, KE, LE), armaduras de liga en ambos aleros y 28 líneas de largueros.
- **Grúas:** 2 grúas viajeras birriel (GV-1, GV-2) sobre trabes carril y 2 plumas giratorias de muro (PG-1, PG-2). Se mueven arrastrándolas en el modelo, desde el inspector o desde la pestaña *Elementos*.
- **Envolvente:** fachadas con muro bajo de concreto, lámina, pretil y remate; 6 cortinas, 12 puertas peatonales, 8 ventanales al norte, 6 marquesinas y la escalera marina.
- **Interior:** muros divisorios en HE y KE, tablaroca de planta baja, mezzanine en L con 3 oficinas, escaleras E-1 a E-4, montacargas, fosa de inspección y canal de drenaje.
- **Cubierta:** 400 módulos fotovoltaicos en 30 arreglos, 24 domos, ventilas tipo louver y ventilador de cumbrera.
- **Láminas:** planta baja, cubierta y los cortes A–D redibujados desde los DXF; la planta baja también se proyecta sobre el piso.

Controles: vistas Iso / Planta / Sur / Este / Interior, envolvente sólida / translúcida / oculta, cortes horizontales (Grúas +21.80, Mezz. +7.50, Piso +1.30, o con el deslizador), capas, búsqueda de elementos y mini planta clicable.

## Uso

| | Mouse / trackpad | iPad |
| --- | --- | --- |
| Girar | arrastrar | 1 dedo |
| Mover | rueda presionada o clic derecho | 2 dedos juntos |
| Zoom | rueda o pellizco del trackpad, hacia el punto bajo el cursor | pellizco, hacia el punto entre los dedos |
| Seleccionar | clic (doble clic: acercar) | toque |
| Mover una grúa | arrastrar el puente (corre por el carril) o el carro (sigue al cursor) | mantener presionada ~⅓ s y arrastrar |
| Subir o bajar el gancho | arrastrar el cable o el gancho hacia arriba o abajo | mantener presionado el cable y arrastrar |
| Pluma | arrastrar el brazo (gira) o el polipasto (gira y corre por el brazo) | mantener presionada y arrastrar |

**Zoom.** El zoom lo hace el visor, no OrbitControls: el de three.js r160 salta al tope cuando `devicePixelRatio` es menor que 1 (navegador al 90 %, algunas pantallas de Windows), casi no responde a la rueda por líneas de Firefox y se atora cerca del objetivo. El visor normaliza la rueda (píxeles, líneas, páginas, rueda de Mac, pellizco de trackpad con Ctrl y `gesture*` de Safari), la suaviza y acerca hacia el punto bajo el cursor; pegado a una superficie la atraviesa (muros, cubierta).

**Dibujo.** «✎ Dibujar» abre la barra: lápiz o borrador, 5 colores, 3 grosores, deshacer / rehacer (Ctrl+Z / Ctrl+Mayús+Z), borrar todo (pide confirmación en el mismo botón), «Imagen» y «Listo» (o Esc). Los trazos se pegan a la superficie que está bajo el cursor y se quedan en su lugar al girar, como en el visor de Villahermosa. En iPad dibuja el Apple Pencil y los dedos siguen girando y haciendo zoom; el botón «Dedo» permite dibujar también con un dedo (dos dedos siguen haciendo zoom). «Imagen» muestra la vista con los trazos y los rótulos: se guarda con clic derecho → «Guardar imagen como…» o manteniéndola presionada en iPad. Los trazos se guardan en el navegador (`localStorage`, clave `visor-nave-industrial-trazos3d`) y tienen su capa, «Trazos dibujados», en *Capas*.

## Archivos

| Ruta | Contenido |
| --- | --- |
| `index.html` | Visor armado (plantilla + datos + láminas + three.js + app) |
| `src/visor.html` | Plantilla HTML y CSS con marcadores `__NAVE_DATA__`, `__PLANOS_DATA__`, `<!--THREE_BUNDLE-->`, `<!--APP-->` |
| `src/app.js` | Lógica del visor (modelo 3D, vistas, selección, panel, zoom, arrastre de grúas y dibujo) |
| `data/nave.json` | Geometría extraída, en metros y coordenadas del edificio |
| `planos/*.webp`, `planos/sheets.json` | Láminas y textura de piso; ventana de la textura en `sheets.json` |
| `vendor/three-0.160.0.bundle.js` | three.js r160 + OrbitControls + CSS2DRenderer en un IIFE (`window.__THREE`) |
| `vendor/three_entry.js`, `vendor/LICENSE-three.txt` | Entrada del bundle y licencia MIT de three.js |
| `tools/*.py` | Extracción, láminas y armado |

## Fuentes y sistema de coordenadas

- `2601_LB_NV_A1_01.dxf`: planta baja, estructura, ejes y cubierta (xrefs `XREF_NV_*`, `XREF_AB_*`, `XREF_IB_CUBIERTA`).
- `2601_LB_MP_A1_03.dxf`: master plan con los cortes de la nave (bloque `_XREF_IB_SECCIONES`), de donde salen todas las alturas.

Los DXF no se incluyen en el repositorio.

Coordenadas del edificio: origen en el cruce de ejes DE / 6E, X hacia LE (este), Y hacia 1E (norte), Z = nivel (NPT ±0.00). Las xrefs de planta, estructura y cubierta están en coordenadas de sitio y se giran 1.946365° alrededor de (345600.638, 2277151.084); la xref de ejes está alineada y solo se traslada a (345599.535, 2277151.043). Ver `tools/bcs.py`.

En la escena three.js: `(x, y, z) → (x − LX/2, z, LY/2 − y)`, con el norte hacia −Z.

## Regenerar

Requiere Python 3 con `ezdxf` y `Pillow`. Para reconstruir el bundle de three.js también se necesita Node con `three@0.160.0` y `esbuild`.

```bash
cd visor_nave_liebherr
```

1. Explotar los bloques de los DXF a pickles (unos 30 s cada uno):

```bash
python3 tools/explode_blocks.py RUTA/2601_LB_NV_A1_01.dxf /tmp/NVb.pkl "XREF_NV_PLANTA BAJA" "XREF_NV_ESTRUCTURA" "XREF_NV_EJES_COTAS" "XREF_IB_CUBIERTA" "XREF_AB_PLANTA BAJA" "XREF_AB_ESTRUCTURA" "XREF_AB_EJES_COTAS - 1_150" "XREF_IB_TEXTOS_ESP"
```

```bash
python3 tools/explode_blocks.py RUTA/2601_LB_MP_A1_03.dxf /tmp/MPb.pkl XREF_MP_CORTES XREF_AB_SECCIONES _XREF_IB_SECCIONES _XREF_PABELLON_SECCIONES
```

2. Extraer la geometría:

```bash
python3 tools/prep_nave.py /tmp/NVb.pkl data/nave.json
```

3. Dibujar las láminas y la textura de piso:

```bash
python3 tools/render_sheets.py /tmp/NVb.pkl /tmp/MPb.pkl planos
```

4. Armar `index.html`:

```bash
python3 tools/build.py
```

Bundle de three.js (solo si cambia la versión):

```bash
npx esbuild vendor/three_entry.js --bundle --minify --format=iife --legal-comments=none --outfile=vendor/three-0.160.0.bundle.js
```

## Supuestos y discrepancias

- **Pendiente de cubierta:** los cortes dan ≈ 5 % (cubierta +23.855 en alero → +24.637 en cumbrera); el plano de cubierta rotula «PENDIENTE 2 %». Se modeló según los cortes.
- **Paneles en cubierta:** los rectángulos de 2.28 × 1.13 m con relleno azul (capa A-0-252) se interpretan como módulos fotovoltaicos a ≈ 0.25 m sobre la lámina. Cada uno viene dibujado con doble contorno; se cuenta una vez (400 módulos).
- **Perfiles:** no hay cédula estructural en los DXF. El W 457 × 191 de columnas y las secciones de armaduras y largueros se midieron del dibujo.
- **Grúas y plumas:** la capacidad no aparece en los DXF. Se dibujan en la posición del plano. Los topes del gancho (+0.60 a +18.34 en grúas, +0.60 a +13.37 en plumas) y el giro de ±90° de las plumas son supuestos.
- **Armaduras de liga:** se infieren de los cortes longitudinales (cuerdas +22.30 y +23.39, 5 paneles por crujía).
- **Oficinas en mezzanine:** muros, puertas y ventanas salen del corte C; la distribución interior de la planta alta no viene en los DXF. La puerta de MI-1 a nivel mezzanine se infiere por la llegada de la escalera E-1.
- **Columnas IE-1E y JE-1E:** se tratan como columnas de mezzanine.
- **Alturas supuestas:** puertas peatonales 2.40 m, marquesinas de cortinas chicas +6.90, fondo del canal −0.05 m.
- Los DXF no traen nombres de locales; las zonas («área de grúas», «oficinas», «área este») son descriptivas.
