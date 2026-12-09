# Tensores (cable de acero)

`CABLE_ACERO_CARGA_RUPTURA.png`: tabla de carga mínima de ruptura del cable de acero.

## Criterio

- Cable de **1/2" (12 mm)**, área metálica 66.55 mm².
- Carga mínima de ruptura: 100.21 kN = **10.22 t**.
- Se considera el **50 %** por seguridad: capacidad = **5.11 t**.

## Revisión, NOSE DOCK H1 R1.3

Tensión máxima factorizada en las combinaciones 33 a 66 (corrida R1.3, PARAMETER simplificado):

| Miembro | Ubicación | T máx (t) | LC | T / 5.11 t |
|---|---|---|---|---|
| 673 | Muro | 4.09 | 53 | 0.80 |
| 672 | Muro | 4.08 | 51 | 0.80 |
| 635 | Muro | 3.80 | 63 | 0.74 |
| 641 | Muro | 2.96 | 63 | 0.58 |
| 639 | Muro | 2.82 | 63 | 0.55 |
| 638 | Muro | 2.79 | 65 | 0.55 |
| 642 | Muro | 2.71 | 65 | 0.53 |
| 636 | Muro | 2.60 | 65 | 0.51 |
| 640 | Muro | 2.52 | 65 | 0.49 |
| 644 | Cubierta | 1.51 | 53 | 0.30 |
| 645 | Cubierta | 1.51 | 51 | 0.30 |
| 637 | Muro | 1.47 | 63 | 0.29 |
| 646 | Cubierta | 1.25 | 63 | 0.24 |
| 649 | Cubierta | 1.17 | 63 | 0.23 |
| 650 | Cubierta | 0.97 | 65 | 0.19 |
| 643 | Cubierta | 0.96 | 63 | 0.19 |
| 647 | Cubierta | 0.96 | 65 | 0.19 |
| 648 | Cubierta | 0.91 | 63 | 0.18 |

Todos pasan. La máxima es 0.80, en los miembros 672 y 673 (muro Z = 0, viento en X).
STAAD no diseña los tensores (sección PRIS: "DESIGN OF SECTION ... NOT SUPPORTED"), por eso se revisan aquí aparte.
