# Resumen SAYER Villahermosa (para seguir en otro chat)

**Repo:** `1612567helumich/STAADS`, rama `claude/modest-volta-p1cfkh`. Todo lo de abajo está subido ahí.

**Reglas:**
- No abrir ni convertir el DWG; solo trabajar con el DXF.
- En los Excel, nada de notas extra que no se pidan.
- Respuestas cortas y directas.

## 1. Placas base y anclas (edificio EMPO)
- **Vigente:** `001_PLACA_BASE_SAYER_EMPO_R2.0.xlsx`, en el formato REV_ANCLAS de Molinos: 12 hojas PB, REACC, CROQUIS y RESUMEN.
- **Hoja del usuario con todas las placas de 40 × 40:** anclas a 30 cm y hef 15 cm; el máximo da 65%.
- **Anclas:** varilla de 3/4" de acero cold rolled 1018 con epóxico fischer FIS EM Plus (ESR-1990). Con placas de 40 × 40 pasa todo:
  - cono 73%
  - adherencia 65%
  - interacción 83% (PB-1386 y PB-1408)
- **Criterio de cálculo:**
  - Desprendimiento con solo las 2 anclas en tensión (ACI 318-19, 17.6.2.3.2).
  - φ = 0.65 (Condición B).
  - τk,cr = 11.4 MPa a corto plazo (rango de temperatura A) y 9.1 MPa con carga sostenida.
  - α_N,seis = 0.93 y φ_d = 0.55.
- **ESR-1990:** tablas 22, 23 y 24 en las páginas 32, 34 y 35 del PDF; Fig. 4 en la página 11.
- **Fester CF-1000:** no tiene reporte ICC-ES; pediría hef de 16.8 cm y un firme de 21.6 cm.

## 2. Edificio EMPO R1.1 (STAAD)
- **Distorsiones:** pasan.
  - Sismo 0.0021; × 4 = 0.0084, el 56% de 0.015.
  - Viento 0.0011.
- **Flechas:** pasan para uso de oficinas.
- **Fallan 5 barras:**
  - 4 POSTE-C16 por viento (~142%).
  - La D-14 3772 por sismo (103%).

## 3. Piso elevado
- **Modelo vigente:** `piso_elevado/001_PISO_ELEVADO_VILLAHERMOSA_SAYER_R1.4.STD`. El "R1.0" que subió el usuario al final es idéntico.
  - Combinaciones 11 a 47 iguales a las del edificio, con sus detalles: la 44 usa la carga 5 en lugar de la 7, la 23 repite la 22 y el título de la 39 dice CV.
  - Cargas 6 a 10 (viento y granizo) vacías.
  - Tecnodry de 0.37427 kg/cm en CV y CVR, en 12 barras.
  - Tiras de orilla de arriba y de abajo como en el plano; cada orilla con su carga en CM, CV, CVR y sismo.
  - Sismo: 0.37 × (CM + CVR), en X y en Z.
  - Pedestales de tubo de Ø4.8 cm con pared de 2.28 mm, empotrados abajo. Miden de 63.16 cm (eje 1) a 29.20 cm (eje 9) por la pendiente de 2° de la losa.
  - Largueros C-16 y C-14 articulados en los dos extremos (MY MZ liberados), así que la retícula no amarra en planta.
- **Resistencia:**
  - Las C-16 123, 125 y 127 están al 112%; pasándolas a C-14 quedan en ~86%.
  - El pedestal 1054 está al 99.6%.
  - Falta confirmar el espesor real del tubo: el plano dice 1½" cédula 30 (3.18 mm).
- **Distorsión sin amplificar:** X 0.0050 y Z 0.0071. Pasan.
- **Distorsión × 4** (Q·R = 2 × 2, NTC Sismo 2020) contra 0.015. No pasa:
  - **En Z:** fallan los ejes 1 a 5 (46 cm o más) en todas las filas; el máximo es 190%.
  - **En X:** fallan los apoyos chaparros. Máximo 132% en la fila F, eje 9.

    | Filas | Ejes que fallan |
    |---|---|
    | E y F | 6 a 9 |
    | C, D y G | 7 a 9 |
    | B | 8 y 9 |
    | A y H | ninguno |

  - **Por qué:** en Z cada eje se mueve solo; todo el eje se mueve igual y entre más alto, más se distorsiona. En X cada fila se mueve sola; sus apoyos se mueven casi igual, así que entre más chaparro, más se distorsiona. Las dos curvas se cruzan en ~43 a 44 cm.
- **Excel de desplazamientos:** `piso_elevado/001_PISO_ELEVADO_VILLAHERMOSA_SAYER_DESPLAZAMIENTOS_R1.2.xlsx`, con las pestañas X, Z, DESP X, DESP Z y Hoja1. Trae el factor en D2 de cada pestaña, las columnas × factor, y los % mayores a 100% se pintan de rojo solos (formato condicional).
- **Plano:** `planos/001_VILLAHERMOSA_PLANTA_R1.3.dxf`, con el desglose de cargas de las 4 orillas.

## 4. Pendientes
1. Confirmar con el ingeniero que el 4 es Q·R y que el 0.37 ya viene reducido. Si es así, hay que rigidizar el piso (contraventeo, tubo más grueso o amarrar la retícula en planta) y volver a correr.
2. Edificio: reforzar las 4 POSTE-C16 y la D-14 3772.
3. Piso: cambiar las C-16 123, 125 y 127 a C-14 y corregir la combinación 44 en los dos modelos.
4. DXF (en pausa): en la nota de sismo,
   - cambiar el "?" por "x";
   - poner como títulos Izquierda, Derecha, Arriba, Abajo e interior;
   - tratar el Tecnodry igual que los demás.

**Otros en el repo:**
- Placas CCT Villahermosa (R1.6).
- NOSE DOCK H5-H6 (R3.2).
- Visor 3D de conexiones (`visor_villahermosa/`).
