"""Explode a DXF modelspace (with nested blocks) into WCS polylines + texts. Output: pickle."""
import sys, ezdxf, pickle, time, math, collections
from ezdxf import path as zpath
from ezdxf.math import Matrix44
src, out = sys.argv[1], sys.argv[2]
t0=time.time()
doc = ezdxf.readfile(src)
msp = doc.modelspace()
polys = []   # (top, layer, kind, closed, [(x,y),...])
texts = []   # (top, layer, kind, x, y, h, rot, text)
cnt = collections.Counter()
def layer_of(e, parent_layer):
    l = e.dxf.layer
    return parent_layer if l == '0' and parent_layer else l
def add_path(top, layer, kind, p, closed=False):
    try:
        pts = [(v.x, v.y) for v in p.flattening(0.01, segments=8)]
    except Exception:
        return
    if len(pts) >= 2:
        polys.append((top, layer, kind, closed, pts))
def walk(entities, top, parent_layer, depth=0):
    for e in entities:
        t = e.dxftype()
        cnt[t] += 1
        try:
            lay = layer_of(e, parent_layer)
        except Exception:
            lay = parent_layer or '?'
        if t == 'INSERT':
            nt = top or e.dxf.name
            for a in e.attribs:
                try:
                    if not a.is_invisible:
                        texts.append((nt, layer_of(a, lay), 'ATTRIB', a.dxf.insert.x, a.dxf.insert.y, a.dxf.get('height', 0.2), a.dxf.get('rotation', 0), a.dxf.text))
                except Exception: pass
            if depth < 14:
                try:
                    walk(list(e.virtual_entities()), nt, lay, depth + 1)
                except Exception as ex:
                    print('ERR', e.dxf.name, ex, file=sys.stderr)
        elif t in ('LINE', 'ARC', 'CIRCLE', 'ELLIPSE', 'SPLINE', 'LWPOLYLINE', 'POLYLINE', 'SOLID', 'TRACE', '3DFACE', 'WIPEOUT'):
            try:
                p = zpath.make_path(e)
            except Exception as ex:
                continue
            closed = t in ('CIRCLE', 'SOLID', 'TRACE', '3DFACE', 'WIPEOUT') or (t == 'LWPOLYLINE' and e.closed) or (t == 'POLYLINE' and e.is_closed)
            for sp in (p.sub_paths() if p.has_sub_paths else [p]):
                add_path(top, lay, t, sp, closed)
        elif t == 'HATCH':
            try:
                solid = bool(e.dxf.solid_fill)
                for sp in zpath.from_hatch(e):
                    add_path(top, lay, 'HATCH_S' if solid else 'HATCH', sp, True)
            except Exception:
                pass
        elif t == 'TEXT':
            texts.append((top, lay, t, e.dxf.insert.x, e.dxf.insert.y, e.dxf.get('height', 0.2), e.dxf.get('rotation', 0), e.dxf.text))
        elif t == 'MTEXT':
            texts.append((top, lay, t, e.dxf.insert.x, e.dxf.insert.y, e.dxf.get('char_height', 0.2), e.get_rotation() if hasattr(e,'get_rotation') else 0, e.plain_text()))
        elif t == 'DIMENSION':
            try:
                for ve in e.virtual_entities():
                    tt = ve.dxftype()
                    if tt == 'MTEXT':
                        texts.append((top, lay, 'DIM', ve.dxf.insert.x, ve.dxf.insert.y, ve.dxf.get('char_height', 0.2), ve.dxf.get('rotation', 0) if ve.dxf.hasattr('rotation') else 0, ve.plain_text()))
                    elif tt == 'TEXT':
                        texts.append((top, lay, 'DIM', ve.dxf.insert.x, ve.dxf.insert.y, ve.dxf.get('height', 0.2), ve.dxf.get('rotation', 0), ve.dxf.text))
                    else:
                        try:
                            p = zpath.make_path(ve)
                            add_path(top, lay, 'DIM', p, False)
                        except Exception: pass
            except Exception: pass
import os
names = sys.argv[3:]
if names:
    for n in names:
        blk = doc.blocks.get(n)
        walk(list(blk), n, None)
else:
    walk(msp, None, None)
pickle.dump({'polys': polys, 'texts': texts}, open(out, 'wb'))
print('entities', dict(cnt), 'polys', len(polys), 'texts', len(texts), '%.1fs' % (time.time() - t0))
