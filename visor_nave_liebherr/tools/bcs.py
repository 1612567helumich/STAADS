"""Transform helpers: site/native coords -> building coordinate system (BCS).
BCS: origin at axis DE / 6E (SW column center), X along DE->LE, Y along 6E->1E, meters."""
import math
TH = math.radians(1.946365302669859)
C_SITE = (345600.638, 2277151.084)     # SW column center in site coords (PLANTA/ESTRUCTURA/CUBIERTA xrefs)
C_EJES = (345599.535, 2277151.043)     # DE/6E intersection in EJES xref native coords (axis-aligned)
c, s = math.cos(TH), math.sin(TH)
def site2b(x, y):
    dx, dy = x - C_SITE[0], y - C_SITE[1]
    return (dx * c + dy * s, -dx * s + dy * c)
def ejes2b(x, y):
    return (x - C_EJES[0], y - C_EJES[1])
