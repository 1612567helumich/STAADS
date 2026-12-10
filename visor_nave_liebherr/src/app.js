{
'use strict';
const { THREE, OrbitControls, CSS2DRenderer, CSS2DObject } = window.__THREE;
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const N = JSON.parse($('#nave-data').textContent);
const PLANOS = JSON.parse($('#planos-data').textContent);
const LV = N.niveles;
const [LX, LY] = N.L;
const HALF = LY / 2;
const CX = LX / 2, CY = LY / 2;
// Coordenadas del edificio (X este, Y norte, Z arriba; origen eje DE/6E) -> escena (Y arriba, norte = -Z)
const V = (x, y, z) => new THREE.Vector3(x - CX, z, CY - y);
const nf = (v, d = 2) => Number(v).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
const lvl = v => (v >= 0 ? '+' : '−') + nf(Math.abs(v));
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const ENV = N.envolvente;

/* =====================================================================
   1. Geometría de cubierta (pendiente medida en el corte transversal)
   ===================================================================== */
const SLOPE = (LV.cubiertaCumbrera - LV.cubiertaAlero) / HALF;
const sAx = y => Math.max(-0.6, Math.min(HALF, Math.min(y, LY - y)));          // distancia al eje de columnas, hacia la cumbrera
const zDeck = y => LV.cubiertaAlero + SLOPE * sAx(y);
const zTop = s => LV.cuerdaSupApoyo + 0.05 * (s + 0.095);                        // eje de la cuerda superior
const ALPHA = Math.atan(SLOPE);

/* =====================================================================
   2. Escena, cámara y controles (navegación tipo CAD, igual que el visor de Villahermosa)
   ===================================================================== */
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.localClippingEnabled = false;
stage.prepend(renderer.domElement);
const labelRenderer = new CSS2DRenderer();
labelRenderer.domElement.className = 'labels';
stage.appendChild(labelRenderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 900);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.09; controls.screenSpacePanning = true;
// El zoom (rueda, trackpad y pellizco) lo hace el visor, ver 7b: el de OrbitControls r160 salta al tope con
// devicePixelRatio < 1 (navegador al 90 %), casi no responde a la rueda por líneas (Firefox) y se atora cerca del objetivo.
controls.enableZoom = false; controls.minDistance = 0.05; controls.maxDistance = 5000;
controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: -1 };       // dos dedos: zoom y desplazamiento propios (7b)
// Detiene la inercia del último giro (amortiguación) sin mover la cámara: al volar a una vista, tomar una grúa o dibujar
const _iP = new THREE.Vector3(), _iT = new THREE.Vector3();
function stopInertia() {
  _iP.copy(camera.position); _iT.copy(controls.target);
  controls.enableDamping = false; controls.update(); controls.enableDamping = true;
  camera.position.copy(_iP); controls.target.copy(_iT); camera.lookAt(_iT);
}
renderer.domElement.addEventListener('mousedown', ev => { if (ev.button === 1) ev.preventDefault(); });
renderer.domElement.addEventListener('auxclick', ev => { if (ev.button === 1) ev.preventDefault(); });
scene.add(new THREE.HemisphereLight(0xffffff, 0x7d8b95, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.65); sun.position.set(-40, 80, 55); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(60, 30, -50); scene.add(fill);
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
let dirty = true; const markDirty = () => { dirty = true; };

/* ---------- materiales ---------- */
const edgeMat = new THREE.LineBasicMaterial({ color: 0x1b2329, transparent: true, opacity: 0.35 });
const M = {};
function mat(key, color, o = {}) {
  M[key] = new THREE.MeshStandardMaterial({ color, roughness: o.r ?? 0.62, metalness: o.m ?? 0.12, side: o.side ?? THREE.FrontSide,
    transparent: !!o.t, opacity: o.op ?? 1, depthWrite: o.dw ?? !o.t, map: o.map || null, polygonOffset: !!o.po, polygonOffsetFactor: o.po || 0 });
  M[key].userData.key = key;
  return M[key];
}
function stripes(dir, n, a = '#8e9aa4', b = '#7b8792') {          // textura de lámina acanalada / cortina
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = a; g.fillRect(0, 0, 64, 64); g.fillStyle = b;
  for (let i = 0; i < n; i++) dir === 'h' ? g.fillRect(0, i * 64 / n, 64, 64 / n / 3) : g.fillRect(i * 64 / n, 0, 64 / n / 3, 64);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const COL = {
  columna: '#2f5d8a', armadura: '#4f7ca3', liga: '#6c8eab', larguero: '#9aaebe', carril: '#5c6b78', mensula: '#3f5161',
  grua: '#e0ad2a', carro: '#c98a12', gancho: '#2b3034', pluma: '#d77a1f',
  fachada: '#c7cfd6', muroBajo: '#b5b1a7', remate: '#8e989f', muroInt: '#d5dadf', cubierta: '#aeb9c3', fv: '#22406b', domo: '#d8efff', louver: '#9aa5ae', ventila: '#7f8d99', canalon: '#7d8790',
  cortina: '#8e9aa4', caja: '#6f7b85', peatonal: '#55636e', vidrio: '#8fc6e6', marquesina: '#8b97a1', tensor: '#3c464e',
  losa: '#c9c5bc', trabeMz: '#5d7086', tabla: '#ece7dc', barandal: '#47545e', escalera: '#5e6e7a', montacargas: '#7d9bb3',
  piso: '#cfd2cd', fosa: '#8a857c', canal: '#3f4549', anden: '#bdbbb4', marina: '#46525b',
};
mat('columna', COL.columna, { m: 0.2, r: 0.5 });
mat('mensula', COL.mensula, { m: 0.2, r: 0.5 });
mat('carril', COL.carril, { m: 0.25, r: 0.5 });
mat('grua', COL.grua, { m: 0.15, r: 0.45 });
mat('carro', COL.carro, { m: 0.2, r: 0.45 });
mat('gancho', COL.gancho, { m: 0.4, r: 0.4 });
mat('pluma', COL.pluma, { m: 0.15, r: 0.45 });
mat('fachada', COL.fachada, { map: stripes('v', 4, '#c9d1d8', '#b7c0c8'), t: true, op: 0.22, side: THREE.DoubleSide });
mat('muroBajo', COL.muroBajo, { t: true, op: 0.35, r: 0.85, m: 0 });
mat('remate', COL.remate, { t: true, op: 0.4 });
mat('muroInt', COL.muroInt, { map: stripes('v', 4, '#d7dce1', '#c6ccd2'), t: true, op: 0.25, side: THREE.DoubleSide });
mat('cubierta', COL.cubierta, { map: stripes('h', 3, '#b2bdc7', '#9eaab5'), t: true, op: 0.2, side: THREE.DoubleSide });
mat('fv', COL.fv, { m: 0.35, r: 0.25 });
mat('domo', COL.domo, { t: true, op: 0.6, r: 0.15, m: 0 });
mat('louver', COL.louver, { m: 0.3 });
mat('ventila', COL.ventila, { m: 0.35 });
mat('canalon', COL.canalon, { m: 0.3 });
mat('cortina', COL.cortina, { map: stripes('h', 10), side: THREE.DoubleSide });
mat('caja', COL.caja, { m: 0.3 });
mat('peatonal', COL.peatonal, { side: THREE.DoubleSide });
mat('vidrio', COL.vidrio, { t: true, op: 0.38, r: 0.1, m: 0.1, side: THREE.DoubleSide });
mat('marquesina', COL.marquesina, { m: 0.25 });
mat('losa', COL.losa, { r: 0.9, m: 0 });
mat('trabeMz', COL.trabeMz, { m: 0.2 });
mat('tabla', COL.tabla, { r: 0.9, m: 0 });
mat('montacargas', COL.montacargas, { t: true, op: 0.28, side: THREE.DoubleSide });
mat('piso', COL.piso, { r: 0.95, m: 0 });
mat('fosa', COL.fosa, { r: 0.95, m: 0 });
mat('canal', COL.canal, { r: 0.8, m: 0.2 });
mat('anden', COL.anden, { r: 0.95, m: 0 });
const ENV_MATS = ['fachada', 'muroBajo', 'remate', 'muroInt', 'cubierta'];

/* =====================================================================
   3. Registro de elementos (cada pieza 3D apunta a un elemento con nombre y propiedades)
   ===================================================================== */
const EL = new Map();
const pickables = [];
function el(id, name, cat, kv = [], o = {}) {
  const e = { id, name, cat, kv, parts: [], note: o.note || '', src: o.src || '', sheet: o.sheet || null, color: o.color || '#888', short: o.short || '', layer: o.layer || '' };
  EL.set(id, e); return e;
}
function reg(obj, id) {
  if (!id) return obj;
  obj.userData.el = id; EL.get(id).parts.push([obj, null]); pickables.push(obj); return obj;
}
const G = {};
const LAYERS = [
  ['estructura', 'Columnas y ménsulas', COL.columna],
  ['armaduras', 'Armaduras principales y de liga', COL.armadura],
  ['largueros', 'Largueros de cubierta', COL.larguero],
  ['gruas', 'Grúas viajeras y trabes carril', COL.grua],
  ['plumas', 'Plumas giratorias', COL.pluma],
  ['fachadas', 'Fachadas y pretil', COL.fachada],
  ['murosInt', 'Muros divisorios (ejes HE y KE)', COL.muroInt],
  ['accesos', 'Cortinas, puertas y ventanas', COL.cortina],
  ['marquesinas', 'Marquesinas', COL.marquesina],
  ['mezz', 'Mezzanine, oficinas y tablaroca', COL.losa],
  ['escaleras', 'Escaleras y montacargas', COL.escalera],
  ['cubierta', 'Lámina de cubierta y canalones', COL.cubierta],
  ['fv', 'Paneles fotovoltaicos', COL.fv],
  ['domos', 'Domos, ventilas y ventilador de cumbrera', COL.domo],
  ['piso', 'Losa de piso, fosa y andenes', COL.piso],
  ['plano', 'Planta baja sobre el piso', '#3b4046'],
  ['ejes', 'Ejes y niveles', '#c4561a'],
  ['rotulos', 'Rótulos', '#19222a'],
  ['trazos', 'Trazos dibujados', '#e0262b'],
];
for (const [k] of LAYERS) { G[k] = new THREE.Group(); G[k].name = k; scene.add(G[k]); }

function addEdges(mesh, g) {
  const ls = new THREE.LineSegments(new THREE.EdgesGeometry(g, 25), edgeMat); ls.raycast = () => {}; mesh.add(ls); return mesh;
}
function box(x0, y0, z0, x1, y1, z1, m, id, grp, edges = true) {
  const g = new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0), Math.abs(y1 - y0));
  const mesh = new THREE.Mesh(g, M[m]); mesh.position.copy(V((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
  if (edges) addEdges(mesh, g);
  reg(mesh, id); G[grp].add(mesh); return mesh;
}
// Prisma vertical a partir de un polígono en planta (x, y), entre z0 y z1
function prism(poly, z0, z1, m, id, grp, holes = [], edges = true) {
  const sh = new THREE.Shape(poly.map(([x, y]) => new THREE.Vector2(x - CX, y - CY)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x - CX, y - CY))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: 4 });
  g.rotateX(-Math.PI / 2); g.translate(0, z0, 0);
  const mesh = new THREE.Mesh(g, M[m]); if (edges) addEdges(mesh, g);
  reg(mesh, id); G[grp].add(mesh); return mesh;
}
// Placa en un plano vertical: "eje" 'x' (plano Y-Z, espesor en X) o 'y' (plano X-Z, espesor en Y); contorno y huecos en (a, z)
function plate(axis, t0, t1, outer, holes, m, id, grp, edges = true) {
  const sh = new THREE.Shape(outer.map(([a, z]) => new THREE.Vector2(axis === 'y' ? a - CX : a - CY, z)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([a, z]) => new THREE.Vector2(axis === 'y' ? a - CX : a - CY, z))));
  const g = new THREE.ExtrudeGeometry(sh, { depth: t1 - t0, bevelEnabled: false, curveSegments: 2 });
  if (axis === 'y') g.translate(0, 0, CY - t1);
  else { g.rotateY(Math.PI / 2); g.translate(t0 - CX, 0, 0); }
  const mesh = new THREE.Mesh(g, M[m]); if (edges) addEdges(mesh, g);
  reg(mesh, id); G[grp].add(mesh); return mesh;
}
// Muro con vanos: los vanos que nacen en la base del muro se recortan como muescas, los demás como huecos
function wallOutline(a0, a1, z0, z1, ops) {
  const out = [[a0, z0]]; const holes = [];
  for (const o of [...ops].sort((p, q) => p.a0 - q.a0)) {
    if (o.z1 <= z0 + 1e-6 || o.z0 >= z1 - 1e-6) continue;
    if (o.z0 <= z0 + 1e-6) { out.push([o.a0, z0], [o.a0, Math.min(o.z1, z1 - 0.01)], [o.a1, Math.min(o.z1, z1 - 0.01)], [o.a1, z0]); }
    else holes.push([[o.a0, o.z0], [o.a1, o.z0], [o.a1, Math.min(o.z1, z1 - 0.01)], [o.a0, Math.min(o.z1, z1 - 0.01)]]);
  }
  out.push([a1, z0], [a1, z1], [a0, z1]);
  return [out, holes];
}
// Barras (instanciadas) para armaduras, largueros, barandales, etc.
const instMats = {};
function instMat(m, color) {            // material blanco: el color real va en el color de instancia (así el resaltado es naranja puro)
  if (!M[m]) mat(m, color, { m: 0.2, r: 0.5 });
  if (!instMats[m]) { instMats[m] = M[m].clone(); instMats[m].color.set(0xffffff); }
  return instMats[m];
}
class Bars {
  constructor(grp, m, color) { this.grp = grp; this.items = []; this.mat = instMat(m, color); this.color = new THREE.Color(color); }
  add(a, b, w, h, id, color) { this.items.push({ a, b, w, h, id, color }); return this; }
  build() {
    if (!this.items.length) return null;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), this.mat, this.items.length);
    const X = new THREE.Vector3(1, 0, 0), q = new THREE.Quaternion(), mtx = new THREE.Matrix4(), sc = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3();
    const base = [];
    this.items.forEach((it, i) => {
      d.copy(it.b).sub(it.a); const L = d.length(); d.normalize();
      if (Math.abs(d.y) > 0.999) q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), d.y > 0 ? Math.PI / 2 : -Math.PI / 2); else q.setFromUnitVectors(X, d);
      p.copy(it.a).add(it.b).multiplyScalar(0.5);
      mtx.compose(p, q, sc.set(L, it.h, it.w)); im.setMatrixAt(i, mtx);
      const c = it.color ? new THREE.Color(it.color) : this.color; base.push(c); im.setColorAt(i, c);
      if (it.id) EL.get(it.id).parts.push([im, i]);
    });
    im.userData.els = this.items.map(it => it.id); im.userData.base = base;
    im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere();
    pickables.push(im); G[this.grp].add(im); return im;
  }
}
function instBoxes(grp, m, list, id) {   // list: [{p: Vector3, s:[sx,sy,sz], rx}]
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), instMat(m), list.length);
  const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), base = [], col = M[m].color.clone();
  list.forEach((it, i) => {
    q.setFromEuler(e.set(it.rx || 0, it.ry || 0, 0)); mtx.compose(it.p, q, new THREE.Vector3(...it.s)); im.setMatrixAt(i, mtx);
    im.setColorAt(i, col); base.push(col);
    const eid = typeof id === 'function' ? id(it, i) : id; if (eid) EL.get(eid).parts.push([im, i]);
  });
  im.userData.els = list.map((it, i) => (typeof id === 'function' ? id(it, i) : id)); im.userData.base = base;
  im.instanceMatrix.needsUpdate = true; im.computeBoundingSphere(); pickables.push(im); G[grp].add(im); return im;
}

/* =====================================================================
   4. Construcción del modelo
   ===================================================================== */
const gx = Object.fromEntries(N.grid.x), gy = Object.fromEntries(N.grid.y);
const TRUSS_X = N.armaduras.ejes;                      // ejes con armadura principal (DE..LE sin IE/JE)

/* ---------- 4.1 Piso, fosa, canal y andenes ---------- */
el('PISO', 'Losa de piso', 'Piso', [['Nivel', 'NPT ±0.00'], ['Espesor', '≈ 0.30 m (corte)'], ['Superficie', `${nf((ENV.x1 - ENV.x0) * (ENV.y1 - ENV.y0), 1)} m² (paños exteriores)`]], { color: COL.piso, src: 'Cortes 01-02 · losa NPT 0.00', layer: 'piso' });
const F = N.fosa, CA = N.canal;
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
prism(rect(ENV.x0, ENV.y0, ENV.x1, ENV.y1), -0.30, 0, 'piso', 'PISO', 'piso', [rect(...F.ext), rect(...CA.ext)], false);
el('FOSA', 'Fosa de inspección', 'Interior', [['Interior', `${nf(F.int[2] - F.int[0])} × ${nf(F.int[3] - F.int[1])} m`], ['Fondo', lvl(F.z)], ['Escaleras', '2 (una en cada extremo, 10 huellas)'], ['Ubicación', 'área de grúas, entre ejes DE y EE']], { color: COL.fosa, src: 'Planta baja · A-PLA-MURO / A-PLA-ESCALERA · corte C', sheet: 'lam_corte_long_C', layer: 'piso' });
prism(rect(...F.ext), F.z, 0, 'fosa', 'FOSA', 'piso', [rect(...F.int)]);
box(F.int[0], F.int[1], F.z - 0.2, F.int[2], F.int[3], F.z, 'fosa', 'FOSA', 'piso');
el('CANAL', 'Canal de drenaje', 'Interior', [['Ancho', `${nf(CA.ext[2] - CA.ext[0])} m`], ['Largo', `${nf(CA.ext[3] - CA.ext[1])} m`], ['Ubicación', 'área este, X ≈ 68.75']], { color: COL.canal, src: 'Planta baja · A-0-253', layer: 'piso' });
box(CA.ext[0], CA.ext[1], -0.05, CA.ext[2], CA.ext[3], -0.01, 'canal', 'CANAL', 'piso', false);
el('ANDEN', 'Andenes exteriores', 'Piso', [['Sur', 'banqueta de 3.0 m frente a las cortinas'], ['Norte', 'franja de 1.2 m entre DE y HE']], { color: COL.anden, src: 'Planta baja · A-0-PRO / A-0-253', layer: 'piso' });
box(-0.63, -3.55, -0.12, 75.40, ENV.y0, 0.0, 'anden', 'ANDEN', 'piso', false);
box(-0.63, ENV.y1, -0.12, 52.44, 32.57, 0.0, 'anden', 'ANDEN', 'piso', false);
const groundMat = new THREE.MeshBasicMaterial({ color: 0xd3d9d6 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(150, 72), groundMat);
const ringGeo = new THREE.RingGeometry(150, 1000, 72, 1);
ringGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(ringGeo.attributes.position.count * 3), 3));
const groundRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
for (const g of [ground, groundRing]) { g.rotation.x = -Math.PI / 2; g.position.y = -0.32; g.raycast = () => {}; scene.add(g); }
function paintGround(cIn, cOut) {      // anillo interior = color de piso, exterior = color de fondo
  const a = ringGeo.attributes.color, n = a.count / 2;
  for (let i = 0; i < a.count; i++) { const c = i < n ? cIn : cOut; a.setXYZ(i, c.r, c.g, c.b); }
  a.needsUpdate = true;
}

/* ---------- 4.2 Planta baja como textura sobre el piso ---------- */
if (PLANOS.piso) {
  const [wx0, wy0, wx1, wy1] = PLANOS.piso.win;
  const img = new Image();
  img.onload = () => {
    const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = renderer.capabilities.getMaxAnisotropy(); tex.needsUpdate = true;
    const mp = new THREE.Mesh(new THREE.PlaneGeometry(wx1 - wx0, wy1 - wy0), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
    mp.rotation.x = -Math.PI / 2; mp.position.copy(V((wx0 + wx1) / 2, (wy0 + wy1) / 2, 0.012)); mp.raycast = () => {}; mp.renderOrder = 2;
    G.plano.add(mp); markDirty();
  };
  img.src = PLANOS.piso.src;
}

/* ---------- 4.3 Columnas (perfil W medido en la planta de estructura) ---------- */
function wShape(cx, cy, d, bf) {
  const hd = d / 2, hb = bf / 2, tf = 0.016, tw = 0.011;
  return [[-hd, -hb], [-hd + tf, -hb], [-hd + tf, -tw / 2], [hd - tf, -tw / 2], [hd - tf, -hb], [hd, -hb], [hd, hb], [hd - tf, hb], [hd - tf, tw / 2], [-hd + tf, tw / 2], [-hd + tf, hb], [-hd, hb]].map(([x, y]) => [cx + x, cy + y]);
}
const TIPO = { crujia: 'Columna de marco (fachada larga)', cabecera: 'Columna de cabecera (viento)', mezzanine: 'Columna de mezzanine' };
const RUN = N.carril;                                  // trabes carril [sur, norte]
for (const c of N.columnas) {
  const id = 'C-' + c.id;
  const kv = [['Eje', c.id], ['Perfil', c.perfil + ' (medido del dibujo)'], ['Peralte × patín', `${nf(c.d * 1000, 0)} × ${nf(c.bf * 1000, 0)} mm`], ['Altura', `${lvl(0)} → ${lvl(c.z1)}`], ['Coordenadas', `X ${nf(c.x, 3)} · Y ${nf(c.y, 3)}`]];
  if (c.grua) kv.push(['Ménsula de grúa', `${lvl(LV.mensula[0])} a ${lvl(LV.mensula[1])}`]);
  el(id, 'Columna ' + c.id, 'Estructura', kv, { color: COL.columna, src: 'XREF_NV_ESTRUCTURA · A-PLA-ACERO', sheet: 'lam_planta', short: TIPO[c.tipo], layer: 'estructura' });
  prism(wShape(c.x, c.y, c.d, c.bf), 0, c.z1, 'columna', id, 'estructura', [], false);
  box(c.x - 0.3, c.y - 0.3, -0.06, c.x + 0.3, c.y + 0.3, 0.02, 'mensula', id, 'estructura', false);       // placa base
  if (c.grua) {
    const r = c.y < HALF ? RUN[0] : RUN[1];
    const ya = c.y < HALF ? c.y + c.bf / 2 : r.y0 - 0.05, yb = c.y < HALF ? r.y1 + 0.05 : c.y - c.bf / 2;
    box(c.x - 0.22, ya, LV.mensula[0], c.x + 0.22, yb, LV.mensula[1], 'mensula', id, 'estructura');
  }
}

/* ---------- 4.4 Armaduras principales (patrón del corte transversal) ---------- */
const TM = N.armaduras.medio;
const trussBars = new Bars('armaduras', 'armadura', COL.armadura);
for (const [ax, x] of TRUSS_X) {
  const id = 'AR-' + ax;
  el(id, `Armadura eje ${ax}`, 'Estructura', [['Eje', `${ax} (X = ${nf(x, 3)})`], ['Claro', `${nf(LY, 3)} m (6E–1E)`], ['Tipo', 'Warren con montantes, dos aguas'], ['Peralte', `${nf(N.armaduras.peralteApoyo)} m en apoyo · ${nf(N.armaduras.peralteCumbrera)} m en cumbrera`], ['Cuerda inferior', `${lvl(LV.cuerdaInfApoyo)} → ${lvl(LV.cuerdaInfCumbrera)}`], ['Cuerda superior', `${lvl(LV.cuerdaSupApoyo)} → ${lvl(LV.cuerdaSupCumbrera)}`], ['Paneles', `${nf(N.armaduras.panel)} m`], ['Pendiente', `${nf(SLOPE * 100, 1)} % (corte)`]], { color: COL.armadura, src: '_XREF_IB_SECCIONES · corte transversal', sheet: 'lam_corte_trans_B', layer: 'armaduras' });
  for (const mirror of [false, true]) {
    const P = ([s, z]) => V(x, mirror ? LY - s : s, z);
    const ch = (a, b, w) => trussBars.add(P(a), P(b), w, w, id);
    ch(TM.cuerdaInf[0], TM.cuerdaInf[1], 0.13); ch(TM.cuerdaSup[0], TM.cuerdaSup[1], 0.15);
    for (const [a, b] of TM.montantes) ch(a, b, 0.07);
    for (const [a, b] of TM.diagonales) ch(a, b, 0.08);
  }
}
trussBars.build();

/* ---------- 4.5 Armaduras de liga (corte longitudinal) y largueros ---------- */
const ligaBars = new Bars('armaduras', 'liga', COL.liga);
for (const [side, yy] of [['S', 0], ['N', LY]]) {
  const id = 'AL-' + side;
  el(id, `Armadura de liga ${side === 'S' ? 'sur (eje 6E)' : 'norte (eje 1E)'}`, 'Estructura', [['Tipo', 'Warren, 5 paneles por crujía'], ['Cuerdas', `${lvl(N.liga.z0)} y ${lvl(N.liga.z1)}`], ['Longitud', `${nf(LX, 3)} m (DE–LE)`]], { color: COL.liga, src: '_XREF_IB_SECCIONES · cortes longitudinales', sheet: side === 'S' ? 'lam_corte_long_A' : 'lam_corte_long_C', layer: 'armaduras' });
  for (let i = 0; i < TRUSS_X.length - 1; i++) {
    const xa = TRUSS_X[i][1] + 0.23, xb = TRUSS_X[i + 1][1] - 0.23, n = N.liga.paneles * 2;
    ligaBars.add(V(xa, yy, N.liga.z0), V(xb, yy, N.liga.z0), 0.09, 0.09, id).add(V(xa, yy, N.liga.z1), V(xb, yy, N.liga.z1), 0.09, 0.09, id);
    for (let k = 0; k < n; k++) {
      const z0 = k % 2 ? N.liga.z0 : N.liga.z1, z1 = k % 2 ? N.liga.z1 : N.liga.z0;
      ligaBars.add(V(xa + (xb - xa) * k / n, yy, z0), V(xa + (xb - xa) * (k + 1) / n, yy, z1), 0.06, 0.06, id);
    }
  }
}
ligaBars.build();
el('LG', 'Largueros de cubierta', 'Estructura', [['Cantidad', `${N.largueros.length} líneas (14 por agua)`], ['Separación', '≈ 1.15 m'], ['Sección', 'montén ≈ 0.10 × 0.31 m (corte)'], ['Longitud', `${nf(ENV.x1 - ENV.x0 - 0.4)} m cada línea`]], { color: COL.larguero, src: '_XREF_IB_SECCIONES · corte transversal', sheet: 'lam_corte_trans_B', layer: 'largueros' });
const purl = new Bars('largueros', 'larguero', COL.larguero);
for (const y of N.largueros) { const z = zTop(sAx(y)) + 0.075 + 0.145; purl.add(V(ENV.x0 + 0.2, y, z), V(ENV.x1 - 0.2, y, z), 0.10, 0.29, 'LG'); }
purl.build();

/* ---------- 4.6 Trabes carril, grúas viajeras y plumas ---------- */
const railY = RUN.map(r => (r.y0 + r.y1) / 2);
RUN.forEach((r, i) => {
  const id = i ? 'TC-N' : 'TC-S';
  el(id, `Trabe carril ${i ? 'norte (1E)' : 'sur (6E)'}`, 'Grúas', [['Tramo', `X ${nf(Math.max(r.x0, ENV.x0 + ENV.t))} → ${nf(r.x1)} (DE–HE)`], ['Ancho en planta', `${nf(r.y1 - r.y0)} m · eje Y ${nf(railY[i])}`], ['Trabe', `${lvl(LV.trabeCarrilInf)} a ${lvl(LV.trabeCarrilSup)}`], ['Riel (corona)', lvl(LV.rielSup)]], { color: COL.carril, src: 'Planta baja · A-0-PRO-SECUNDARIA · corte transversal', sheet: 'lam_corte_trans_B', layer: 'gruas' });
  const rx0 = Math.max(r.x0, ENV.x0 + ENV.t);
  box(rx0, r.y0, LV.trabeCarrilInf, r.x1, r.y1, LV.trabeCarrilSup, 'carril', id, 'gruas');
  box(rx0, railY[i] - 0.05, LV.trabeCarrilSup, r.x1, railY[i] + 0.05, LV.rielSup, 'gancho', id, 'gruas', false);
});
const SPAN = railY[1] - railY[0];
const TRAVEL = [ENV.x0 + ENV.t + 2.1, N.murosInt[0].x0 - 2.1];     // tope con muro oeste y con el muro divisorio
const cranes = {};
function girderGeo(y0, y1, w) {
  const zt = LV.gruaPuenteSup, zc = LV.gruaPuenteInfCentro, ze = LV.gruaPuenteInfExtremo;
  const pts = [[y0, ze], [y0 + 2.4, zc], [y1 - 2.4, zc], [y1, ze], [y1, zt], [y0, zt]].map(([y, z]) => new THREE.Vector2(y - CY, z));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: w, bevelEnabled: false });
  g.rotateY(Math.PI / 2); g.translate(-w / 2, 0, 0); return g;
}
// Zonas de agarre invisibles a lo largo del cable: se toman con el cursor aunque no se dibujen
const gripMat = new THREE.MeshBasicMaterial({ visible: false });
const gripGeo = new THREE.CylinderGeometry(0.45, 0.45, 1, 8);
const HOOK_Z0 = 15.6;                                          // lecho bajo del bloque del gancho, como se dibujó
function setCraneHook(c, hz) {
  c.hz = clamp(hz, c.hzMin, c.hzMax);
  c.hookG.position.y = c.hz - HOOK_Z0;
  const top = LV.gruaCarro[0], bot = c.hz + 0.7, a = c.cable.geometry.attributes.position;
  for (let i = 0; i < 4; i++) a.setY(i, i % 2 ? bot : top);
  a.needsUpdate = true; c.cable.geometry.computeBoundingSphere();
  c.grip.scale.y = Math.max(0.05, top - bot); c.grip.position.y = (top + bot) / 2;
}
for (const c of N.gruas) {
  const grp = new THREE.Group(); grp.position.x = c.xc - CX; G.gruas.add(grp);
  const trolley = new THREE.Group(); grp.add(trolley);
  const ty0 = c.carro.y0, ty1 = c.carro.y1;
  el(c.id, c.nombre, 'Grúas', [['Tipo', 'Grúa viajera birriel, puente de dos trabes'], ['Claro entre rieles', `${nf(SPAN)} m`], ['Riel', lvl(LV.rielSup)], ['Puente', `${lvl(LV.gruaPuenteInfCentro)} a ${lvl(LV.gruaPuenteSup)}`], ['Testeros', `${nf(c.testero[1] - c.testero[0])} m entre ejes de ruedas · ${lvl(LV.gruaTesteros[0])} a ${lvl(LV.gruaTesteros[1])}`], ['Carro', `${nf(c.carro.x1 - c.carro.x0)} × ${nf(ty1 - ty0)} m · ${lvl(LV.gruaCarro[0])} a ${lvl(LV.gruaCarro[1])}`], ['Posición dibujada', `X ${nf(c.xc, 3)}`], ['Recorrido', `X ${nf(TRAVEL[0])} → ${nf(TRAVEL[1])} (eje del puente)`], ['Capacidad', 'no indicada en los DXF']], { color: COL.grua, src: 'Planta baja · A-0-PRO-SECUNDARIA · cortes', sheet: 'lam_corte_trans_B', layer: 'gruas' });
  // arrastre: 'bridge' corre por el carril · 'trolley' sigue al cursor (carro y puente) · 'hook' sube o baja el gancho
  const add = (mesh, parent = grp, drag = 'bridge') => { mesh.userData.drag = drag; reg(mesh, c.id); parent.add(mesh); return mesh; };
  const lbox = (x0, y0, z0, x1, y1, z1, m, parent = grp, drag = 'bridge', edges = true) => {
    const g = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0); const mesh = new THREE.Mesh(g, M[m]);
    mesh.position.set((x0 + x1) / 2, (z0 + z1) / 2, CY - (y0 + y1) / 2); if (edges) addEdges(mesh, g); return add(mesh, parent, drag);
  };
  const tx0 = c.testero[0] - c.xc, tx1 = c.testero[1] - c.xc;
  for (const ry of railY) lbox(tx0, ry - 0.32, LV.gruaTesteros[0], tx1, ry + 0.32, LV.gruaTesteros[1], 'carro');
  for (const [a, b] of c.vigas) { const m = new THREE.Mesh(girderGeo(railY[0], railY[1], b - a), M.grua); m.position.x = (a + b) / 2 - c.xc; addEdges(m, m.geometry); add(m); }
  const cx0 = c.carro.x0 - c.xc, cx1 = c.carro.x1 - c.xc;
  lbox(cx0, ty0, LV.gruaCarro[0], cx1, ty1, LV.gruaCarro[0] + 0.35, 'carro', trolley, 'trolley');
  lbox(cx0 + 0.35, ty0 + 0.4, LV.gruaCarro[0] + 0.35, cx1 - 0.35, ty1 - 0.9, LV.gruaCarro[1], 'carro', trolley, 'trolley');
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, cx1 - cx0 - 0.5, 20), M.gancho); drum.rotation.z = Math.PI / 2;
  drum.position.set((cx0 + cx1) / 2, LV.gruaCarro[0] + 0.75, CY - (ty1 - 0.45)); add(drum, trolley, 'trolley');
  const hy = (ty0 + ty1) / 2;
  const hookG = new THREE.Group(); trolley.add(hookG);
  lbox(-0.35, hy - 0.25, HOOK_Z0, 0.35, hy + 0.25, HOOK_Z0 + 0.7, 'gancho', hookG, 'hook');
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 18, Math.PI * 1.4), M.gancho); hook.position.set(0, HOOK_Z0 - 0.22, CY - hy); hook.rotation.z = Math.PI * 0.8; add(hook, hookG, 'hook');
  const cable = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.15, 0, CY - hy), new THREE.Vector3(-0.15, 0, CY - hy), new THREE.Vector3(0.15, 0, CY - hy), new THREE.Vector3(0.15, 0, CY - hy)]), new THREE.LineBasicMaterial({ color: 0x23292e }));
  cable.raycast = () => {}; trolley.add(cable);
  const grip = new THREE.Mesh(gripGeo, gripMat); grip.position.z = CY - hy; grip.userData.proxy = true; add(grip, trolley, 'hook');
  const k = cranes[c.id] = { grp, trolley, hookG, cable, grip, x: c.xc, y: hy, y0: hy, x0: c.xc, min: TRAVEL[0], max: TRAVEL[1], ymin: railY[0] + 1.3 + (ty1 - ty0) / 2, ymax: railY[1] - 1.3 - (ty1 - ty0) / 2, hz: HOOK_Z0, hz0: HOOK_Z0, hzMin: 0.6, hzMax: +(LV.gruaCarro[0] - 1.25).toFixed(2) };
  setCraneHook(k, HOOK_Z0);
}
const jibs = {};
function setJibHook(j, hz) {
  j.hz = clamp(hz, j.hzMin, j.hzMax);
  j.hookG.position.y = j.hz - j.hzModel;
  const top = LV.plumaBrazo[0] - 0.45, bot = j.hz + 0.35, a = j.cable.geometry.attributes.position;
  a.setY(0, top); a.setY(1, bot); a.needsUpdate = true; j.cable.geometry.computeBoundingSphere();
  j.grip.scale.set(0.6, Math.max(0.05, top - bot), 0.6); j.grip.position.y = (top + bot) / 2;
}
for (const p of N.plumas) {
  const pivotY = p.y0;
  const grp = new THREE.Group(); grp.position.copy(V(p.x, pivotY, 0)); G.plumas.add(grp);
  el(p.id, p.nombre, 'Grúas', [['Tipo', 'Pluma giratoria de muro (fachada norte)'], ['Alcance', `${nf(p.y0 - p.y1)} m`], ['Brazo', `${lvl(LV.plumaBrazo[0])} a ${lvl(LV.plumaBrazo[1])}`], ['Ménsula de giro', `${lvl(LV.plumaMensula[0])} a ${lvl(LV.plumaMensula[1])}`], ['Eje de giro', `X ${nf(p.x)} · Y ${nf(p.y0)}`], ['Capacidad', 'no indicada en los DXF']], { color: COL.pluma, src: 'Planta baja · A-0-PRO-SECUNDARIA · corte transversal', sheet: 'lam_corte_trans_B', layer: 'plumas' });
  // arrastre: 'slew' gira el brazo · 'hoist' lleva el polipasto por el brazo · 'hook' sube o baja el gancho
  const add = (mesh, parent, drag) => { if (drag) mesh.userData.drag = drag; reg(mesh, p.id); parent.add(mesh); return mesh; };
  const mk = (x0, y0, z0, x1, y1, z1, m) => { const g = new THREE.BoxGeometry(x1 - x0, z1 - z0, y1 - y0); const mesh = new THREE.Mesh(g, M[m]); mesh.position.set((x0 + x1) / 2, (z0 + z1) / 2, -(y0 + y1) / 2); addEdges(mesh, g); return mesh; };
  add(mk(-0.2, 0.0, LV.plumaMensula[0], 0.2, 0.75, LV.plumaMensula[1], 'pluma'), grp, null);          // ménsula de giro: fija
  const arm = new THREE.Group(); grp.add(arm);
  const L = p.y0 - p.y1;
  add(mk(-0.12, -L, LV.plumaBrazo[0], 0.12, 0, LV.plumaBrazo[1], 'pluma'), arm, 'slew');
  const r0 = p.y0 - p.polipasto, hz0 = LV.plumaBrazo[0] - 2.6;
  const hoistG = new THREE.Group(); hoistG.position.z = r0; arm.add(hoistG);
  add(mk(-0.2, -0.25, LV.plumaBrazo[0] - 0.45, 0.2, 0.25, LV.plumaBrazo[0], 'gancho'), hoistG, 'hoist');
  const hookG = new THREE.Group(); hoistG.add(hookG);
  add(mk(-0.1, -0.12, hz0, 0.1, 0.12, hz0 + 0.35, 'gancho'), hookG, 'hook');
  const jh = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.03, 6, 14, Math.PI * 1.4), M.gancho); jh.position.y = hz0 - 0.13; jh.rotation.z = Math.PI * 0.8; add(jh, hookG, 'hook');
  const cable = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, 0)]), new THREE.LineBasicMaterial({ color: 0x23292e }));
  cable.raycast = () => {}; hoistG.add(cable);
  const grip = new THREE.Mesh(gripGeo, gripMat); grip.userData.proxy = true; add(grip, hoistG, 'hook');
  // tirante del brazo a la ménsula
  const tg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, LV.plumaMensula[1], -0.2), new THREE.Vector3(0, LV.plumaBrazo[1], L * 0.55)]);
  const tie = new THREE.Line(tg, new THREE.LineBasicMaterial({ color: 0x8a4a12 })); tie.raycast = () => {}; arm.add(tie);
  const j = jibs[p.id] = { grp, arm, hoistG, hookG, cable, grip, ang: 0, r: r0, r0, rMin: 0.9, rMax: +(L - 0.35).toFixed(2), hz: hz0, hz0, hzModel: hz0, hzMin: 0.6, hzMax: +(LV.plumaBrazo[0] - 1.3).toFixed(2), pivot: grp.position.clone() };
  setJibHook(j, hz0);
}

/* ---------- 4.7 Fachadas, pretil y muros divisorios ---------- */
const doorsS = [...N.cortinas.map(c => ({ a0: c.x0, a1: c.x1, z0: 0, z1: c.h })), ...N.peatonales.filter(p => p.lado === 'S').map(p => ({ a0: p.x0, a1: p.x1, z0: 0, z1: LV.puertaPeatonal }))];
const doorsN = [...N.peatonales.filter(p => p.lado === 'N').map(p => ({ a0: p.x0, a1: p.x1, z0: 0, z1: LV.puertaPeatonal })), ...N.ventanas.map(v => ({ a0: v.x0, a1: v.x1, z0: v.z0, z1: v.z1 }))];
const FACES = [
  { id: 'FS', name: 'Fachada sur (6E)', axis: 'y', t: [ENV.y0, ENV.y0 + ENV.t], a: [ENV.x0, ENV.x1], ops: doorsS },
  { id: 'FN', name: 'Fachada norte (1E)', axis: 'y', t: [ENV.y1 - ENV.t, ENV.y1], a: [ENV.x0, ENV.x1], ops: doorsN },
  { id: 'FO', name: 'Fachada oeste (DE)', axis: 'x', t: [ENV.x0, ENV.x0 + ENV.t], a: [ENV.y0 + ENV.t, ENV.y1 - ENV.t], ops: [] },
  { id: 'FE', name: 'Fachada este (LE)', axis: 'x', t: [ENV.x1 - ENV.t, ENV.x1], a: [ENV.y0 + ENV.t, ENV.y1 - ENV.t], ops: [] },
];
for (const f of FACES) {
  const len = f.a[1] - f.a[0];
  el(f.id, f.name, 'Envolvente', [['Longitud', `${nf(len)} m`], ['Muro bajo de concreto', `${lvl(0)} a ${lvl(LV.muroBajo)}`], ['Lámina', `${lvl(LV.muroBajo)} a ${lvl(LV.pretil)} (pretil)`], ['Remate', lvl(LV.remate)], ['Vanos', String(f.ops.length)]], { color: COL.fachada, src: 'Planta baja · A-PLA-MURO-BAJO · cortes', sheet: f.axis === 'y' ? (f.id === 'FS' ? 'lam_corte_long_A' : 'lam_corte_long_C') : 'lam_corte_trans_B', layer: 'fachadas' });
  // muro bajo: tramos entre vanos que llegan al piso
  const cuts = f.ops.filter(o => o.z0 <= 0.01).sort((p, q) => p.a0 - q.a0); let cur = f.a[0];
  const seg = (a, b) => { if (b - a < 0.05) return; f.axis === 'y' ? box(a, f.t[0], 0, b, f.t[1], LV.muroBajo, 'muroBajo', f.id, 'fachadas') : box(f.t[0], a, 0, f.t[1], b, LV.muroBajo, 'muroBajo', f.id, 'fachadas'); };
  for (const o of cuts) { seg(cur, o.a0); cur = Math.max(cur, o.a1); }
  seg(cur, f.a[1]);
  const [out, holes] = wallOutline(f.a[0], f.a[1], LV.muroBajo, LV.pretil, f.ops);
  plate(f.axis, f.t[0], f.t[1], out, holes, 'fachada', f.id, 'fachadas');
  f.axis === 'y' ? box(f.a[0] - 0.05, f.t[0] - 0.05, LV.pretil, f.a[1] + 0.05, f.t[1] + 0.05, LV.remate, 'remate', f.id, 'fachadas', false)
    : box(f.t[0] - 0.05, f.a[0], LV.pretil, f.t[1] + 0.05, f.a[1], LV.remate, 'remate', f.id, 'fachadas', false);
}
M.fachada.map.repeat.set(1 / 1.2, 1 / 30);     // UV de ExtrudeGeometry en metros: una costilla cada 1.2 m
M.muroInt.map.repeat.set(1 / 1.2, 1 / 30);
M.cubierta.map.repeat.set(1 / 30, 1 / 0.9);
for (const w of N.murosInt) {
  const id = w.id;
  el(id, w.nombre, 'Envolvente', [['Espesor', `${nf(w.x1 - w.x0)} m`], ['Altura', `${lvl(0)} → bajo cubierta (${lvl(zDeck(HALF) - 0.05)} en cumbrera)`], ['Vanos', w.vanos.map(v => `${nf(v.y1 - v.y0)} × ${nf(v.z1 - v.z0)} m`).join(' · ')]], { color: COL.muroInt, src: 'Planta baja · A-0-HATCH-TABLAROCA · corte C', sheet: 'lam_corte_long_C', layer: 'murosInt' });
  const y0 = ENV.y0 + ENV.t, y1 = ENV.y1 - ENV.t;
  const out = [[y0, 0]]; const holes = [];
  for (const v of w.vanos) { if (v.z0 <= 0.01) out.push([v.y0, 0], [v.y0, v.z1], [v.y1, v.z1], [v.y1, 0]); else holes.push([[v.y0, v.z0], [v.y1, v.z0], [v.y1, v.z1], [v.y0, v.z1]]); }
  out.push([y1, 0], [y1, zDeck(y1) - 0.05], [HALF, zDeck(HALF) - 0.05], [y0, zDeck(y0) - 0.05]);
  plate('x', w.x0, w.x1, out, holes, 'muroInt', id, 'murosInt');
}

/* ---------- 4.8 Cortinas, puertas, ventanas y marquesinas ---------- */
for (const c of N.cortinas) {
  const w = c.x1 - c.x0, big = w > 6;
  el(c.id, `Cortina ${c.id}`, 'Accesos', [['Vano', `${nf(w)} × ${nf(c.h)} m`], ['Ubicación', `fachada sur, X ${nf(c.x0)} → ${nf(c.x1)}`], ['Caja de enrollado', `${lvl(c.h + 0.57)} a ${lvl(c.cab)}`], ['Zona de maniobra', `${nf(c.zona + 0.53)} m hacia el interior`], ['Marquesina', lvl(big ? LV.marquesinaGrande : LV.marquesinaChica)]], { color: COL.cortina, src: 'Planta baja · A-0-253 · corte A', sheet: 'lam_corte_long_A', short: `${nf(w)} × ${nf(c.h)} m`, layer: 'accesos' });
  box(c.x0, ENV.y0 + 0.06, 0, c.x1, ENV.y0 + 0.12, c.h, 'cortina', c.id, 'accesos');
  box(c.x0 - 0.1, ENV.y0 + ENV.t, c.h + 0.57, c.x1 + 0.1, ENV.y0 + ENV.t + 0.6, c.cab, 'caja', c.id, 'accesos');
}
M.cortina.map.repeat.set(1, 6);
N.peatonales.forEach((p, i) => {
  const id = 'PP-' + (i + 1);
  let kv, a;
  if (p.lado === 'S' || p.lado === 'N') { kv = [['Fachada', p.lado === 'S' ? 'sur' : 'norte'], ['Hoja', `${nf(p.x1 - p.x0)} × ${nf(LV.puertaPeatonal)} m (altura supuesta)`], ['X', `${nf(p.x0)} → ${nf(p.x1)}`]]; }
  else if (p.lado === 'T') { kv = [['Ubicación', `tablaroca de oficinas, Y ${nf(p.y)}`], ['Hoja', `${nf(p.x1 - p.x0)} m`]]; }
  else { kv = [['Ubicación', `muro divisorio X ${nf(p.x)}`], ['Hoja', `${nf(p.y1 - p.y0)} × ${nf(LV.puertaPeatonal)} m`]]; }
  el(id, `Puerta peatonal ${id}`, 'Accesos', kv, { color: COL.peatonal, src: 'Planta baja · A-PLA-PTA / A-0-PRO-SECUNDARIA', short: kv[0][1], layer: 'accesos' });
  if (p.lado === 'S') box(p.x0, ENV.y0 + 0.07, 0, p.x1, ENV.y0 + 0.13, LV.puertaPeatonal, 'peatonal', id, 'accesos');
  else if (p.lado === 'N') box(p.x0, ENV.y1 - 0.13, 0, p.x1, ENV.y1 - 0.07, LV.puertaPeatonal, 'peatonal', id, 'accesos');
  else if (p.lado === 'T') box(p.x0, p.y - 0.03, 0, p.x1, p.y + 0.03, 2.1, 'peatonal', id, 'accesos');
  else box(p.x - 0.03, p.y0, 0, p.x + 0.03, p.y1, LV.puertaPeatonal, 'peatonal', id, 'accesos');
});
N.ventanas.forEach((v, i) => {
  const id = 'VN-' + (i + 1);
  el(id, `Ventana ${id}`, 'Accesos', [['Fachada', 'norte'], ['Vano', `${nf(v.x1 - v.x0)} × ${nf(v.z1 - v.z0)} m`], ['Altura', `${lvl(v.z0)} a ${lvl(v.z1)}`], ['Paños', '4 vidrios de ≈ 2.0 m']], { color: COL.vidrio, src: 'Planta baja · A-PLA-VID · corte C', sheet: 'lam_corte_long_C', short: `X ${nf(v.x0)}`, layer: 'accesos' });
  box(v.x0, ENV.y1 - 0.12, v.z0, v.x1, ENV.y1 - 0.08, v.z1, 'vidrio', id, 'accesos', true);
  for (const z of [3.275, 5.325, 7.375]) box(v.x0, ENV.y1 - 0.14, z - 0.03, v.x1, ENV.y1 - 0.06, z + 0.03, 'remate', id, 'accesos', false);
});
const tieBars = new Bars('marquesinas', 'tensor', COL.tensor);
N.marquesinas.forEach((q, i) => {
  const id = 'MQ-' + (i + 1);
  el(id, `Marquesina ${id}`, 'Envolvente', [['Planta', `${nf(q.x1 - q.x0)} × ${nf(ENV.y0 - q.y0)} m`], ['Nivel', `${lvl(q.z)} (lecho bajo)`], ['Sobre', N.cortinas[i] ? `cortina ${N.cortinas[i].id}` : '—'], ['Soporte', 'tensores a muro (corte transversal)']], { color: COL.marquesina, src: 'Cubierta · A-Roof · corte transversal', sheet: 'lam_corte_trans_B', short: lvl(q.z), layer: 'marquesinas' });
  box(q.x0, q.y0, q.z, q.x1, ENV.y0, q.z + 0.22, 'marquesina', id, 'marquesinas');
  for (const x of [q.x0 + 0.6, q.x1 - 0.6]) tieBars.add(V(x, q.y0 + 0.3, q.z + 0.22), V(x, ENV.y0, q.z + LV.tensorMarquesina), 0.04, 0.04, id);
});
tieBars.build();

/* ---------- 4.9 Mezzanine, oficinas, tablaroca y escaleras ---------- */
const MZ = N.mezz, OF = N.oficinasAltas;
el('MZ', 'Mezzanine', 'Interior', [['Losa', `${lvl(MZ.z0)} a ${lvl(MZ.z1)}`], ['Planta', 'en L entre ejes HE y KE (franja norte + ala este)'], ['Área', `${nf(Math.abs(polyArea(MZ.poly)), 1)} m²`], ['Trabes', `${MZ.trabes.length} (planta de estructura)`], ['Barandal', '1.05 m en borde libre'], ['Acceso', 'escaleras E-1 y E-2, montacargas']], { color: COL.losa, src: 'Estructura · A-0-PRO · corte C', sheet: 'lam_corte_long_C', layer: 'mezz' });
function polyArea(p) { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; }
prism(MZ.poly, MZ.z0, MZ.z1, 'losa', 'MZ', 'mezz');
for (const [x0, y0, x1, y1] of MZ.trabes) box(x0, y0, MZ.z0 - 0.35, x1, y1, MZ.z0, 'trabeMz', 'MZ', 'mezz', false);
const rail = new Bars('mezz', 'barandal', COL.barandal);
function railing(path, z, id, h = 1.05, step = 1.4) {
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1]; const L = Math.hypot(bx - ax, by - ay), n = Math.max(1, Math.round(L / step));
    rail.add(V(ax, ay, z + h), V(bx, by, z + h), 0.05, 0.05, id).add(V(ax, ay, z + h * 0.5), V(bx, by, z + h * 0.5), 0.03, 0.03, id);
    for (let k = 0; k <= n; k++) { const t = k / n; rail.add(V(ax + (bx - ax) * t, ay + (by - ay) * t, z), V(ax + (bx - ax) * t, ay + (by - ay) * t, z + h), 0.04, 0.04, id); }
  }
}
railing(MZ.barandal, MZ.z1, 'MZ');
el('OF', 'Oficinas en mezzanine', 'Interior', [['Nivel de piso', lvl(OF.z0)], ['Plafón', lvl(OF.z1)], ['Puertas', `${OF.puertas.length} de ${nf(OF.puertas[0][1] - OF.puertas[0][0])} × ${nf(OF.puertaH)} m`], ['Ventanas', `${OF.ventanas.length} de 1.20 m (${lvl(OF.ventanaZ[0])} a ${lvl(OF.ventanaZ[1])})`], ['Locales', '3 sobre la franja norte']], { color: COL.tabla, src: 'Corte C · A-0-PRO-PTA / A-0-HATCH-CRISTAL', sheet: 'lam_corte_long_C', layer: 'mezz' });
{
  const [sx0, sy0, sx1, sy1] = OF.muros[0];
  const ops = [...OF.puertas.map(([a, b]) => ({ a0: a, a1: b, z0: OF.z0, z1: OF.z0 + OF.puertaH })), ...OF.ventanas.map(([a, b]) => ({ a0: a, a1: b, z0: OF.ventanaZ[0], z1: OF.ventanaZ[1] }))];
  const [out, holes] = wallOutline(sx0, sx1, OF.z0, OF.z1, ops);
  plate('y', sy0, sy1, out, holes, 'tabla', 'OF', 'mezz');
  for (const [a, b] of OF.ventanas) box(a, sy0 + 0.05, OF.ventanaZ[0], b, sy1 - 0.05, OF.ventanaZ[1], 'vidrio', 'OF', 'mezz', false);
  for (const [x0, y0, x1, y1] of OF.muros.slice(1)) box(x0, y0, OF.z0, x1, y1, OF.z1, 'tabla', 'OF', 'mezz');
  const t = OF.techo; box(t[0][0], t[0][1], OF.z1, t[2][0], t[2][1], OF.z1 + 0.12, 'tabla', 'OF', 'mezz');
}
el('TB', 'Tablaroca en planta baja', 'Interior', [['Muros', String(N.tablaroca.length)], ['Altura', `${lvl(0)} a ${lvl(MZ.z0)} (bajo losa)`], ['Espesor', '0.15 m']], { color: COL.tabla, src: 'Planta baja · A-0-HATCH-TABLAROCA', sheet: 'lam_planta', layer: 'mezz' });
for (const [x0, y0, x1, y1] of N.tablaroca) box(x0, y0, 0, x1, y1, MZ.z0, 'tabla', 'TB', 'mezz');
const stairBars = new Bars('escaleras', 'escalera', COL.escalera);
mat('peldano', COL.escalera, { m: 0.3, r: 0.5 });
for (const e of N.escaleras) {
  const n = e.tramos.filter(t => t.n).reduce((s, t) => s + t.n, 0);
  const z0 = Math.min(...e.tramos.map(t => t.z0)), z1 = Math.max(...e.tramos.map(t => t.z1));
  const t0 = e.tramos[0], huella = ((t0.dir.includes('x') ? t0.x1 - t0.x0 : t0.y1 - t0.y0) / t0.n);
  el(e.id, `Escalera ${e.id}`, 'Interior', [['Uso', e.nombre], ['Desnivel', `${lvl(z0)} → ${lvl(z1)}`], ['Peraltes', `${n} de ≈ ${nf((z1 - z0) / n, 3)} m`], ['Huella', `≈ ${nf(huella, 2)} m`], ['Tramos', String(e.tramos.filter(t => t.n).length) + (e.tramos.some(t => t.dir === 'descanso') ? ' con descanso' : '')], ['Ancho', `${nf(Math.min(...e.tramos.filter(t => t.n).map(t => (t.dir.includes('x') ? t.y1 - t.y0 : t.x1 - t.x0))))} m`]], { color: COL.escalera, src: 'Planta baja · A-PLA-ESCALERA', sheet: 'lam_planta', short: e.nombre, layer: 'escaleras' });
  for (const t of e.tramos) {
    if (t.dir === 'descanso') { box(t.x0, t.y0, t.z0 - 0.15, t.x1, t.y1, t.z0, 'peldano', e.id, 'escaleras'); continue; }
    const along = t.dir.includes('x') ? 'x' : 'y', sgn = t.dir[0] === '-' ? -1 : 1;
    const a0 = along === 'x' ? t.x0 : t.y0, a1 = along === 'x' ? t.x1 : t.y1, run = (a1 - a0) / t.n, rise = (t.z1 - t.z0) / t.n;
    for (let k = 0; k < t.n; k++) {
      const s0 = sgn > 0 ? a0 + k * run : a1 - (k + 1) * run, s1 = s0 + run, zt = t.z0 + (k + 1) * rise;
      along === 'x' ? box(s0, t.y0, zt - 0.06, s1, t.y1, zt, 'peldano', e.id, 'escaleras', false) : box(t.x0, s0, zt - 0.06, t.x1, s1, zt, 'peldano', e.id, 'escaleras', false);
    }
    const sA = sgn > 0 ? a0 : a1, sB = sgn > 0 ? a1 : a0;
    for (const side of along === 'x' ? [t.y0, t.y1] : [t.x0, t.x1]) {
      const A = along === 'x' ? V(sA, side, t.z0) : V(side, sA, t.z0), B = along === 'x' ? V(sB, side, t.z1) : V(side, sB, t.z1);
      stairBars.add(A.clone().setY(A.y - 0.12), B.clone().setY(B.y - 0.12), 0.06, 0.22, e.id);
      stairBars.add(A.clone().setY(A.y + 0.9), B.clone().setY(B.y + 0.9), 0.04, 0.04, e.id);
    }
  }
}
stairBars.build(); rail.build();
const MC = N.montacargas;
el('MC', 'Montacargas', 'Interior', [['Planta', `${nf(MC.x1 - MC.x0)} × ${nf(MC.y1 - MC.y0)} m`], ['Torre', `${lvl(0)} a ${lvl(MC.z1)}`], ['Paradas', `PB y mezzanine ${lvl(MZ.z1)}`]], { color: COL.montacargas, src: 'Planta baja · A-PLA-MOBILIARIO · corte A', sheet: 'lam_corte_long_A', layer: 'escaleras' });
box(MC.x0, MC.y0, 0, MC.x1, MC.y1, MC.z1, 'montacargas', 'MC', 'escaleras');
const mcBars = new Bars('escaleras', 'escalera', COL.escalera);
for (const [x, y] of [[MC.x0, MC.y0], [MC.x1, MC.y0], [MC.x1, MC.y1], [MC.x0, MC.y1]]) mcBars.add(V(x, y, 0), V(x, y, MC.z1), 0.12, 0.12, 'MC');
mcBars.build();

/* ---------- 4.10 Cubierta: lámina, canalones, paneles FV, domos y ventilas ---------- */
el('CUB', 'Lámina de cubierta', 'Envolvente', [['Tipo', 'dos aguas, cumbrera en eje 5E'], ['Nivel', `${lvl(LV.cubiertaAlero)} en alero → ${lvl(LV.cubiertaCumbrera)} en cumbrera`], ['Pendiente', `${nf(SLOPE * 100, 1)} % según corte · el plano de cubierta indica 2 %`], ['Área', `${nf((ENV.x1 - ENV.x0 - 0.4) * (ENV.y1 - ENV.y0 - 0.4) / Math.cos(ALPHA), 0)} m² aprox.`]], { color: COL.cubierta, src: 'IB_CUBIERTA · cortes', sheet: 'lam_cubierta', layer: 'cubierta' });
for (const [ya, yb] of [[ENV.y0 + ENV.t, HALF], [HALF, ENV.y1 - ENV.t]]) {
  plate('x', ENV.x0 + ENV.t, ENV.x1 - ENV.t, [[ya, zDeck(ya)], [yb, zDeck(yb)], [yb, zDeck(yb) + 0.04], [ya, zDeck(ya) + 0.04]], [], 'cubierta', 'CUB', 'cubierta');
}
el('CN', 'Canalones', 'Envolvente', [['Cantidad', '2 (aleros sur y norte)'], ['Sección', '≈ 0.45 × 0.22 m (corte)'], ['Longitud', `${nf(ENV.x1 - ENV.x0 - 0.4)} m c/u`]], { color: COL.canalon, src: 'Corte transversal · A-PLA-ALUMINIO', sheet: 'lam_corte_trans_B', layer: 'cubierta' });
for (const [a, b] of N.cubierta.canalones) box(ENV.x0 + ENV.t, a, LV.cubiertaAlero - 0.24, ENV.x1 - ENV.t, b, LV.cubiertaAlero - 0.02, 'canalon', 'CN', 'cubierta');
const AR = N.cubierta.arreglos;
AR.forEach((a, i) => {
  const id = 'FV-' + String(i + 1).padStart(2, '0');
  el(id, `Arreglo fotovoltaico ${id}`, 'Cubierta', [['Módulos', `${a[4]} de ${nf(N.cubierta.pv[0][2])} × ${nf(N.cubierta.pv[0][3])} m`], ['Arreglo', `${nf(a[2] - a[0])} × ${nf(a[3] - a[1])} m`], ['Agua', (a[1] + a[3]) / 2 < HALF ? 'sur' : 'norte'], ['Montaje', '≈ 0.25 m sobre la lámina (corte)']], { color: COL.fv, src: 'IB_CUBIERTA · A-0-252 / A-PSJ-AZUL-03', sheet: 'lam_cubierta', short: `${a[4]} módulos`, layer: 'fv' });
});
const arrOf = (x, y) => { const k = AR.findIndex(a => x >= a[0] - 0.05 && x <= a[2] + 0.05 && y >= a[1] - 0.05 && y <= a[3] + 0.05); return k < 0 ? null : 'FV-' + String(k + 1).padStart(2, '0'); };
const tilt = y => (y < HALF ? ALPHA : -ALPHA);
instBoxes('fv', 'fv', N.cubierta.pv.map(([x, y, sx, sy]) => ({ p: V(x, y, zDeck(y) + 0.25), s: [sx - 0.05, 0.045, sy - 0.05], rx: tilt(y), x, y })), it => arrOf(it.x, it.y));
const pvRack = new Bars('fv', 'canalon', COL.canalon);
for (const a of AR) for (const yy of [a[1] + 0.3, a[3] - 0.3]) pvRack.add(V(a[0], yy, zDeck(yy) + 0.15), V(a[2], yy, zDeck(yy) + 0.15), 0.06, 0.12, null);
pvRack.build();
el('DM', 'Domos (tragaluces)', 'Cubierta', [['Cantidad', String(N.cubierta.domos.length)], ['Medida', '0.92 × 3.99 m'], ['Material', 'policarbonato / acrílico (achurado de cristal)']], { color: COL.domo, src: 'IB_CUBIERTA · A-PLA-ALUMINIO / A-0-HATCH-CRISTAL', sheet: 'lam_cubierta', layer: 'domos' });
{
  const g = new THREE.CylinderGeometry(0.46, 0.46, 1, 16, 1, false, -Math.PI / 2, Math.PI); g.rotateX(-Math.PI / 2);
  const list = N.cubierta.domos.map(([x, y, sx, sy]) => ({ x, y, sx, sy }));
  const im = new THREE.InstancedMesh(g, instMat('domo'), list.length); const mtx = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), dc = M.domo.color.clone();
  list.forEach((d, i) => { q.setFromEuler(e.set(tilt(d.y), 0, 0)); mtx.compose(V(d.x, d.y, zDeck(d.y) + 0.12), q, new THREE.Vector3(d.sx / 0.92, 0.7, d.sy)); im.setMatrixAt(i, mtx); im.setColorAt(i, dc); EL.get('DM').parts.push([im, i]); });
  im.userData.els = list.map(() => 'DM'); im.userData.base = list.map(() => dc); im.computeBoundingSphere(); pickables.push(im); G.domos.add(im);
  instBoxes('domos', 'caja', list.map(d => ({ p: V(d.x, d.y, zDeck(d.y) + 0.06), s: [d.sx + 0.1, 0.12, d.sy + 0.1], rx: tilt(d.y) })), 'DM');
}
el('VL', 'Ventilas tipo louver', 'Cubierta', [['Cantidad', `${N.cubierta.louvers.length / 2} pares (${N.cubierta.louvers.length} módulos)`], ['Módulo', '0.79 × 2.52 m'], ['Ubicación', 'sobre ejes de armadura, a media agua']], { color: COL.louver, src: 'IB_CUBIERTA · A-0-PRO-SECUNDARIA / A-ELE-SEC-P-08', sheet: 'lam_cubierta', layer: 'domos' });
instBoxes('domos', 'louver', N.cubierta.louvers.map(([x, y, sx, sy]) => ({ p: V(x, y, zDeck(y) + 0.2), s: [sx - 0.04, 0.4, sy], rx: tilt(y) })), 'VL');
const ridge = N.cubierta.cumbrera; const rg = [];
for (const r of ridge) { const last = rg[rg.length - 1]; if (last && r[0] - last[last.length - 1][0] < 3.3) last.push(r); else rg.push([r]); }
rg.forEach((g, i) => {
  const id = 'VC-' + (i + 1);
  el(id, `Ventilador de cumbrera ${id}`, 'Cubierta', [['Módulos', `${g.length} de ${nf(g[0][2])} m`], ['Tramo', `X ${nf(g[0][0] - g[0][2] / 2)} → ${nf(g[g.length - 1][0] + g[0][2] / 2)}`], ['Altura', `${lvl(LV.cubiertaCumbrera)} a ≈ ${lvl(LV.cubiertaCumbrera + 0.75)}`]], { color: COL.ventila, src: 'IB_CUBIERTA · A-0-252 · corte A', sheet: 'lam_corte_long_A', layer: 'domos' });
  instBoxes('domos', 'ventila', g.map(([x, y, sx, sy]) => ({ p: V(x, y, LV.cubiertaCumbrera + 0.38), s: [sx - 0.06, 0.75, sy] })), id);
});
el('EM', 'Escalera marina', 'Envolvente', [['Ubicación', 'fachada este, Y ≈ 28.0–29.0'], ['Altura', `${lvl(0)} → ${lvl(LV.remate)} + pasamanos`], ['Jaula', 'aros a cada 1.2 m desde 2.4 m']], { color: COL.marina, src: 'Planta baja / cubierta · A-PLA-ACERO', sheet: 'lam_cubierta', layer: 'fachadas' });
{
  const lad = new Bars('fachadas', 'marina', COL.marina); const [lx0, ly0, lx1, ly1] = N.escaleraMarina; const xr = ENV.x1 + 0.25, ya = ly0 + 0.25, yb = ly1 - 0.25, top = LV.remate + 1.05;
  for (const y of [ya, yb]) lad.add(V(xr, y, 0.2), V(xr, y, top), 0.05, 0.05, 'EM');
  for (let z = 0.45; z < top - 0.2; z += 0.3) lad.add(V(xr, ya, z), V(xr, yb, z), 0.03, 0.03, 'EM');
  for (let z = 2.4; z < top; z += 1.2) { const xo = xr + 0.72; lad.add(V(xr, ya - 0.1, z), V(xo, ya - 0.1, z), 0.03, 0.03, 'EM').add(V(xo, ya - 0.1, z), V(xo, yb + 0.1, z), 0.03, 0.03, 'EM').add(V(xo, yb + 0.1, z), V(xr, yb + 0.1, z), 0.03, 0.03, 'EM'); }
  lad.build();
}

/* ---------- 4.11 Ejes, niveles y rótulos ---------- */
let northArrow = null;
const gridMat = new THREE.LineDashedMaterial({ color: 0xc4561a, dashSize: 0.9, gapSize: 0.5, transparent: true, opacity: 0.55 });
const LABELS = [];
function cssLabel(html, cls, pos, parent, meta = {}, center = null) {
  const d = document.createElement('div'); d.className = cls; d.innerHTML = html;
  const o = new CSS2DObject(d); o.position.copy(pos); if (center) o.center.set(...center); parent.add(o);
  LABELS.push({ o, kind: meta.kind || 'misc', ax: meta.ax, side: meta.side }); return o;
}
{
  const pts = [];
  const ys = [-6.5, LY + 6.5], xs = [-6.5, LX + 6.5];
  for (const [n, x] of N.grid.x) { pts.push(V(x, ys[0], 0.03), V(x, ys[1], 0.03)); cssLabel(esc(n), 'bubble', V(x, ys[0] - 1.4, 0.03), G.ejes, { kind: 'bub', ax: 'x', side: 'S' }); cssLabel(esc(n), 'bubble', V(x, ys[1] + 1.4, 0.03), G.ejes, { kind: 'bub', ax: 'x', side: 'N' }); }
  for (const [n, y] of N.grid.y) { pts.push(V(xs[0], y, 0.03), V(xs[1], y, 0.03)); cssLabel(esc(n), 'bubble', V(xs[0] - 1.4, y, 0.03), G.ejes, { kind: 'bub', ax: 'y', side: 'W' }); cssLabel(esc(n), 'bubble', V(xs[1] + 1.4, y, 0.03), G.ejes, { kind: 'bub', ax: 'y', side: 'E' }); }
  const ls = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), gridMat); ls.computeLineDistances(); ls.raycast = () => {}; G.ejes.add(ls);
  // regla de niveles en la esquina suroeste
  // regla de niveles en la esquina noroeste (fuera de la simbología en la vista iso)
  const rx = -9.5, ry = LY + 9.5, LVL = [[0, 'NPT ±0.00'], [LV.mezzLosaSup, 'Mezzanine +3.75'], [LV.oficinasAltasTecho, 'Plafón oficinas +6.58'], [LV.rielSup, 'Riel grúa +18.28'], [LV.cuerdaInfApoyo, 'Arm. cuerda inf. +21.94'], [LV.pretil, 'Pretil +25.39']];
  const rp = [V(rx, ry, 0), V(rx, ry, LV.remate)];
  for (const [z, t] of LVL) { rp.push(V(rx - 0.6, ry, z), V(rx + 0.6, ry, z)); cssLabel(esc(t), 'lvtag', V(rx + 0.8, ry, z), G.ejes, { kind: 'lv' }, [0, 0.5]); }
  const rl = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(rp), new THREE.LineBasicMaterial({ color: 0xc4561a })); rl.raycast = () => {}; G.ejes.add(rl);
  const o = V(LX + 9, LY + 5, 0.05);
  northArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), o, 5, 0xc4561a, 1.4, 0.8); G.ejes.add(northArrow);
  cssLabel('N', 'ntag', V(LX + 9, LY + 11.2, 0.05), G.ejes, { kind: 'n' });
}
const ZONES = [['Área de grúas', 24.7, 22], ['Oficinas', 56.25, 11], ['Área este', 68.9, 22]];
for (const [t, x, y] of ZONES) cssLabel(esc(t), 'ztag', V(x, y, 0.05), G.rotulos, { kind: 'zone' });
const etags = new Map();
function etag(id, cls, pos, parent = G.rotulos, facade = false) {
  const o = cssLabel(esc(id), 'etag ' + cls, pos, parent, { kind: 'tag', side: facade ? 'S' : null }, [0.5, 1]); o.element.dataset.el = id; o.element.title = EL.get(id).name; etags.set(id, o); return o;
}
for (const c of N.gruas) etag(c.id, 'crane', new THREE.Vector3(0, LV.gruaCarro[1] + 1.0, CY - (c.carro.y0 + c.carro.y1) / 2), cranes[c.id].trolley);
for (const p of N.plumas) etag(p.id, 'jib', new THREE.Vector3(0, LV.plumaBrazo[1] + 0.6, (p.y0 - p.y1) * 0.85), jibs[p.id].arm);
for (const c of N.cortinas) etag(c.id, 'door', V((c.x0 + c.x1) / 2, ENV.y0 - 0.3, c.h + 0.3), G.rotulos, true);

/* =====================================================================
   5. Estado, vistas, envolvente y corte
   ===================================================================== */
const state = { sel: null, env: 'transp', cut: 'all', clipZ: 21.8, tab: 'nave', filter: '', layers: Object.fromEntries(LAYERS.map(([k]) => [k, true])) };
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let tween = null;
const FOV = 38, FOV_FAR = 11;
function flyTo(pos, target, ms = 700, fov = FOV) {
  stopInertia();
  if (reduceMotion) { camera.position.copy(pos); controls.target.copy(target); camera.fov = fov; camera.updateProjectionMatrix(); controls.update(); markDirty(); return; }
  wz.log = 0;                  // descarta zoom de rueda pendiente
  tween = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos.clone(), t1: target.clone(), f0: camera.fov, f1: fov, start: performance.now(), ms };
}
const far = (dir, tgt, dist) => tgt.clone().add(dir.clone().normalize().multiplyScalar(dist));
// distancia para que un rectángulo de w × h (m) quepa en pantalla con el campo visual dado
const fitDist = (w, h, fov) => { const t = Math.tan(fov * Math.PI / 360), a = Math.max(camera.aspect || 1.5, 0.3); return Math.max(h / (2 * t), w / (2 * t * a)); };
const VIEWS = {
  iso: () => { const t = new THREE.Vector3(-3, 8, 2); return [far(new THREE.Vector3(-0.78, 0.62, 1), t, fitDist(112, 64, FOV)), t]; },
  plan: () => { const t = new THREE.Vector3(1.2, 0, 0.5); return [far(new THREE.Vector3(0, 1, 0.0004), t, fitDist(LX + 24, LY + 26, FOV_FAR)), t, FOV_FAR]; },
  sur: () => { const t = new THREE.Vector3(-5, 9, 0); return [far(new THREE.Vector3(0, 0.04, 1), t, fitDist(LX + 30, 40, FOV_FAR)), t, FOV_FAR]; },
  este: () => { const t = new THREE.Vector3(0, 9, -7); return [far(new THREE.Vector3(1, 0.04, 0), t, fitDist(LY + 36, 40, FOV_FAR)), t, FOV_FAR]; },
  interior: () => [V(2.2, 3.4, 1.7), V(40, 19, 13), 62],
};
function setView(v) {
  const [pos, tgt, fov] = VIEWS[v](); flyTo(pos, tgt, 750, fov || FOV);
  $$('#views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
}
function setEnv(m) {
  state.env = m;
  for (const k of ENV_MATS) {
    const mm = M[k]; const op = { fachada: 0.22, muroBajo: 0.35, remate: 0.4, muroInt: 0.25, cubierta: 0.2 }[k];
    mm.transparent = m !== 'solid'; mm.opacity = m === 'solid' ? 1 : op; mm.depthWrite = m === 'solid'; mm.needsUpdate = true;
  }
  applyLayers();
  $$('#envmode button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.env === m)));
}
const CUTS = { all: null, gruas: 21.8, mezz: 7.5, piso: 1.3 };
const clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 21.8);
function setCut(c, z) {
  state.cut = c; const zz = z ?? CUTS[c];
  if (zz == null) { renderer.clippingPlanes = []; $('#clipbar').hidden = true; }
  else { state.clipZ = zz; clipPlane.constant = zz; renderer.clippingPlanes = [clipPlane]; $('#clipbar').hidden = false; $('#clip-z').value = zz; $('#clip-out').textContent = nf(zz); }
  $$('#cuts button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cut === c)));
  markDirty();
}
const passesClip = p => !renderer.clippingPlanes.length || p.y <= state.clipZ + 1e-6;
const _wp = new THREE.Vector3(), _dv = new THREE.Vector3();
const HX = (ENV.x1 - ENV.x0) / 2, HZ = (ENV.y1 - ENV.y0) / 2;
function updateLabels() {
  const p = camera.position; _dv.copy(p).sub(controls.target); const dist = _dv.length(); _dv.normalize();
  const steep = Math.abs(_dv.y) > 0.92;
  const inside = Math.abs(p.x) < HX && Math.abs(p.z) < HZ && p.y < LV.pretil;
  for (const L of LABELS) {
    let v = visibleChain(L.o.parent);
    if (v && L.kind === 'bub') {
      if (dist < 18 || inside) v = false;
      else if (!steep) v = L.ax === 'x' ? Math.abs(_dv.z) > 0.25 && (L.side === 'S') === (p.z > 0) : Math.abs(_dv.x) > 0.25 && (L.side === 'W') === (p.x < 0);
    } else if (v && L.kind === 'lv') v = !steep;
    else if (v && L.kind === 'zone') v = inside || Math.abs(_dv.y) > 0.75;
    else if (v && L.kind === 'tag') { L.o.getWorldPosition(_wp); v = state.layers.rotulos && passesClip(_wp) && !(L.side === 'S' && Math.abs(_dv.x) > 0.85); }
    else if (v && L.kind === 'n') v = steep;
    L.o.visible = v;
  }
  if (northArrow) northArrow.visible = steep;
}
function applyLayers() {
  for (const [k] of LAYERS) G[k].visible = state.layers[k];
  if (state.env === 'off') { G.fachadas.visible = false; G.murosInt.visible = false; G.cubierta.visible = false; }
  markDirty();
}

/* =====================================================================
   6. Resaltado, selección, tooltip
   ===================================================================== */
const C_HOVER = new THREE.Color('#ff8a3d'), C_SEL = new THREE.Color('#ff5a00');
const hoverMats = new Map();
function hiMat(base, sel) {
  const key = base.uuid + (sel ? 's' : 'h');
  if (!hoverMats.has(key)) { const m = base.clone(); m.emissive = new THREE.Color(sel ? 0xff5a00 : 0xff7a1a); m.emissiveIntensity = sel ? 0.55 : 0.45; m.opacity = Math.max(base.opacity, 0.85); m.transparent = base.transparent && base.opacity < 0.85; m.depthWrite = true; hoverMats.set(key, m); }
  return hoverMats.get(key);
}
function paint(id, mode) {     // mode: null (base) | 'h' | 's'
  const e = EL.get(id); if (!e) return;
  for (const [o, i] of e.parts) {
    if (i == null) {
      if (!o.userData.baseMat) o.userData.baseMat = o.material;
      o.material = mode ? hiMat(o.userData.baseMat, mode === 's') : o.userData.baseMat;
    } else {
      o.setColorAt(i, mode === 's' ? C_SEL : mode === 'h' ? C_HOVER : o.userData.base[i]); o.instanceColor.needsUpdate = true;
    }
  }
  markDirty();
}
let hovered = null;
function setHover(id) {
  if (hovered === id) return;
  if (hovered && hovered !== state.sel) paint(hovered, null);
  hovered = id;
  if (id && id !== state.sel) paint(id, 'h');
}
function select(id, { fly = false } = {}) {
  if (state.sel && state.sel !== id) paint(state.sel, null);
  state.sel = id;
  for (const [k, o] of etags) o.element.classList.toggle('sel', k === id);
  if (id) { paint(id, 's'); renderInspector(); if (fly) focusEl(id); }
  else $('#insp').hidden = true;
  $('#hint').hidden = !!id && !draw.on;
  stage.classList.toggle('has-insp', !!id);
  syncPanels();
}
const tip = $('#tooltip');
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
function visibleChain(o) { for (let x = o; x; x = x.parent) if (!x.visible) return false; return true; }
const ENV_IDS = new Set(['FS', 'FN', 'FE', 'FO', 'CUB', 'MI-1', 'MI-2']);
const idOf = h => (h.object.isInstancedMesh ? h.object.userData.els[h.instanceId] : h.object.userData.el);
function setRay(cx, cy) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return ray;
}
// Impactos visibles y dentro del corte bajo (cx, cy); con ground también el terreno alrededor de la nave
function hitsAt(cx, cy, ground_ = false, list = pickables) {
  setRay(cx, cy);
  const hits = ray.intersectObjects(list, false).filter(h => visibleChain(h.object) && passesClip(h.point));
  if (ground_) { THREE.Mesh.prototype.raycast.call(ground, ray, hits); hits.sort((a, b) => a.distance - b.distance); }
  return hits;
}
// Primer impacto útil: con la envolvente translúcida, lo que hay detrás de ella; sin las zonas de agarre si proxies = false
function firstHit(hits, proxies = true) {
  let env = null;
  for (const h of hits) {
    if (h.object === ground) return h;
    if (!proxies && h.object.userData.proxy) continue;
    const id = idOf(h); if (!id) continue;
    if (state.env === 'transp' && ENV_IDS.has(id)) { if (!env) env = h; continue; }
    return h;
  }
  return env;
}
function pick(cx, cy) { const h = firstHit(hitsAt(cx, cy)); return h ? idOf(h) : null; }
const DRAG_TIP = { bridge: 'Arrastra: mover el puente por el carril', trolley: 'Arrastra: mover el carro y el puente', hook: 'Arrastra arriba o abajo: subir o bajar el gancho', slew: 'Arrastra: girar la pluma', hoist: 'Arrastra: mover el polipasto por el brazo' };
function tipHtml(id, drag) {
  const e = EL.get(id);
  return `<b>${esc(e.name)}</b><div class="mono">${esc(e.cat)}${e.short ? ' · ' + esc(e.short) : ''}</div>${e.kv.slice(0, 2).map(([k, v]) => `<div class="small">${esc(k)}: <span class="mono">${esc(v)}</span></div>`).join('')}${drag ? `<div class="tip-drag">${esc(DRAG_TIP[drag])}</div>` : ''}`;
}
function showTip(html, x, y) {
  const r = stage.getBoundingClientRect();
  tip.innerHTML = html; tip.hidden = false;
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let lx = x - r.left + 14, ly = y - r.top + 14;
  if (lx + w > r.width - 6) lx = x - r.left - w - 12;
  if (ly + h > r.height - 6) ly = y - r.top - h - 12;
  tip.style.left = Math.max(6, lx) + 'px'; tip.style.top = Math.max(6, ly) + 'px';
}
let downAt = null, moveQueued = null;
renderer.domElement.addEventListener('pointermove', ev => { if (ev.pointerType !== 'touch') moveQueued = ev; });
function processMove() {
  if (!moveQueued) return;
  const ev = moveQueued; moveQueued = null;
  if (grab) return;
  if (ev.buttons || draw.on) { tip.hidden = true; setHover(null); return; }
  const h = firstHit(hitsAt(ev.clientX, ev.clientY)), id = h ? idOf(h) : null;
  if (!id) { tip.hidden = true; setHover(null); renderer.domElement.style.cursor = ''; return; }
  const drag = h.object.userData.drag || null;
  setHover(id); renderer.domElement.style.cursor = drag ? 'grab' : 'pointer'; showTip(tipHtml(id, drag), ev.clientX, ev.clientY);
}
renderer.domElement.addEventListener('pointerleave', () => { if (!grab) { tip.hidden = true; setHover(null); } });
renderer.domElement.addEventListener('pointerdown', ev => { downAt = ev.button === 0 ? [ev.clientX, ev.clientY] : null; });
renderer.domElement.addEventListener('pointerup', ev => {
  // sin selección al dibujar, al terminar un gesto de dos dedos o si el dedo se movió
  if (draw.on || (ev.pointerType === 'touch' && touchGesture) || !downAt || Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) > 5) { downAt = null; return; }
  downAt = null; tip.hidden = true;
  select(pick(ev.clientX, ev.clientY));
});
renderer.domElement.addEventListener('dblclick', ev => { if (draw.on) return; const id = pick(ev.clientX, ev.clientY); if (id) select(id, { fly: true }); });
labelRenderer.domElement.addEventListener('click', ev => { if (draw.on) return; const t = ev.target.closest('[data-el]'); if (t) select(t.dataset.el, { fly: true }); });

const box3 = new THREE.Box3(), tmpM = new THREE.Matrix4(), tmpB = new THREE.Box3();
function elBox(id) {
  box3.makeEmpty();
  for (const [o, i] of EL.get(id).parts) {
    o.updateWorldMatrix(true, false);
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmpB.copy(o.geometry.boundingBox);
    if (i != null) { o.getMatrixAt(i, tmpM); tmpB.applyMatrix4(tmpM); }
    tmpB.applyMatrix4(o.matrixWorld); box3.union(tmpB);
  }
  return box3;
}
function revealStage() { if (window.innerWidth <= 860) { const r = stage.getBoundingClientRect(); if (r.top < 0 || r.bottom > window.innerHeight) stage.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' }); } }
function focusEl(id) {
  revealStage();
  const b = elBox(id); if (b.isEmpty()) return;
  const c = b.getCenter(new THREE.Vector3()), r = Math.max(3.5, b.getSize(new THREE.Vector3()).length() * 0.62);
  // elementos interiores bajo las armaduras: la cámara se queda dentro de la nave para no verlos a través de la cubierta
  const inner = b.max.y < 21.5 && Math.abs(c.x) < HX - 2 && Math.abs(c.z) < HZ - 2;
  const fov = inner ? 50 : FOV;
  const dir = camera.position.clone().sub(controls.target).normalize();
  dir.y = inner ? clamp(dir.y, -0.1, 0.3) : Math.max(dir.y, 0.35); dir.normalize();
  const dist = Math.min(150, r / Math.tan((fov / 2) * Math.PI / 180) * 1.05);
  const pos = c.clone().add(dir.multiplyScalar(dist));
  if (inner) { pos.x = clamp(pos.x, -HX + 1.2, HX - 1.2); pos.z = clamp(pos.z, -HZ + 1.2, HZ - 1.2); pos.y = clamp(pos.y, 1.7, 20.5); }
  if (stage.clientWidth <= 600 && state.sel) {
    const d = pos.clone().sub(c), L = d.length(); d.normalize();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(d, -d.y).normalize();
    const off = 0.42 * L * Math.tan((fov / 2) * Math.PI / 180);
    pos.addScaledVector(up, -off); c.addScaledVector(up, -off);
  }
  flyTo(pos, c, 750, fov);
  $$('#views button').forEach(b2 => b2.setAttribute('aria-pressed', 'false'));
}

/* =====================================================================
   7. Inspector y panel
   ===================================================================== */
const insp = $('#insp');
const SHEETS = Object.entries(PLANOS).filter(([k]) => k !== 'piso').map(([k, v]) => ({ key: k, ...v }));
// Valores de grúas y plumas: x (puente), y (carro), h (gancho) · a (giro), r (polipasto), h (gancho)
const CVAL = { x: o => o.x, y: o => o.y, h: o => o.hz, a: o => o.ang, r: o => o.r };
const fmtVal = (k, v) => (k === 'a' ? Math.round(+v) + '°' : k === 'h' ? lvl(+v) : nf(+v));
function setCraneVal(id, k, v) {
  const c = cranes[id], j = jibs[id];
  if (c) {
    if (k === 'x') { c.x = clamp(v, c.min, c.max); c.grp.position.x = c.x - CX; }
    else if (k === 'y') { c.y = clamp(v, c.ymin, c.ymax); c.trolley.position.z = -(c.y - c.y0); }
    else if (k === 'h') setCraneHook(c, v);
  } else if (j) {
    if (k === 'a') { j.ang = clamp(v, -90, 90); j.arm.rotation.y = j.ang * Math.PI / 180; }
    else if (k === 'r') { j.r = clamp(v, j.rMin, j.rMax); j.hoistG.position.z = j.r; }
    else if (k === 'h') setJibHook(j, v);
  }
  markDirty();
}
function syncSliders(id, except = null) {
  const o = cranes[id] || jibs[id]; if (!o) return;
  $$(`input[data-crane="${id}"], input[data-jib="${id}"]`).forEach(inp => {
    const v = CVAL[inp.dataset.k](o);
    if (inp !== except) inp.value = v;
    if (inp.nextElementSibling) inp.nextElementSibling.textContent = fmtVal(inp.dataset.k, v);
  });
}
function sliderRows(id, pf = 'i') {
  const row = (attr, k, lab, min, max, step, v) => `<label for="${pf}${k}-${id}">${lab}</label><input type="range" id="${pf}${k}-${id}" ${attr}="${id}" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"><output>${fmtVal(k, v)}</output>`;
  const c = cranes[id], j = jibs[id];
  if (c) return `<div class="sliders">${row('data-crane', 'x', 'Puente X', c.min.toFixed(2), c.max.toFixed(2), 0.05, c.x.toFixed(2))}${row('data-crane', 'y', 'Carro Y', c.ymin.toFixed(2), c.ymax.toFixed(2), 0.05, c.y.toFixed(2))}${row('data-crane', 'h', 'Gancho', c.hzMin.toFixed(2), c.hzMax.toFixed(2), 0.05, c.hz.toFixed(2))}</div>`;
  if (j) return `<div class="sliders">${row('data-jib', 'a', 'Giro', -90, 90, 1, Math.round(j.ang))}${row('data-jib', 'r', 'Polipasto', j.rMin.toFixed(2), j.rMax.toFixed(2), 0.05, j.r.toFixed(2))}${row('data-jib', 'h', 'Gancho', j.hzMin.toFixed(2), j.hzMax.toFixed(2), 0.05, j.hz.toFixed(2))}</div>`;
  return '';
}
function renderInspector() {
  const e = EL.get(state.sel); if (!e) { insp.hidden = true; return; }
  const sh = e.sheet && PLANOS[e.sheet];
  insp.innerHTML = `<div class="insp-head"><span class="sw" style="background:${e.color}"></span><div class="ttl"><b>${esc(e.name)}</b><small>${esc(e.cat)}${e.short ? ' · ' + esc(e.short) : ''}</small></div><button type="button" class="insp-x" data-act="close" aria-label="Cerrar">×</button></div>
  <div class="insp-body"><dl class="kv">${e.kv.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${sliderRows(e.id)}
  ${e.note ? `<p class="small muted">${esc(e.note)}</p>` : ''}
  <div class="row"><button type="button" class="btn sm" data-act="fly">Acercar</button>${sh ? `<button type="button" class="btn sm" data-act="sheet" data-sheet="${esc(e.sheet)}">Ver ${esc(sh.short || 'lámina')}</button>` : ''}</div>
  ${e.src ? `<p class="src">Fuente: ${esc(e.src)}</p>` : ''}</div>`;
  insp.hidden = false;
}
insp.addEventListener('click', ev => {
  const t = ev.target.closest('[data-act]'); if (!t) return;
  if (t.dataset.act === 'close') select(null);
  else if (t.dataset.act === 'fly') focusEl(state.sel);
  else if (t.dataset.act === 'sheet') openSheet(t.dataset.sheet);
});
['pointerdown', 'wheel'].forEach(e => insp.addEventListener(e, ev => ev.stopPropagation()));
function onSlider(t) {
  const id = t.dataset.crane || t.dataset.jib;
  setCraneVal(id, t.dataset.k, +t.value);
  syncSliders(id, t);
}
document.addEventListener('input', ev => { if (ev.target.matches('input[data-crane], input[data-jib]')) onSlider(ev.target); });

/* ---------- mini planta (SVG) ---------- */
function planSVG() {
  const s = 10, X0 = -6.4, Y1 = 37.2, W = (80.2 - X0) * s, H = (Y1 + 5.6) * s, BR = 15;
  const P = (x, y) => `${((x - X0) * s).toFixed(1)},${((Y1 - y) * s).toFixed(1)}`;
  const R = (x0, y0, x1, y1, cls, id, extra = '') => `<rect class="${cls}" ${id ? `data-el="${id}"` : ''} x="${((x0 - X0) * s).toFixed(1)}" y="${((Y1 - y1) * s).toFixed(1)}" width="${((x1 - x0) * s).toFixed(1)}" height="${((y1 - y0) * s).toFixed(1)}" ${extra}><title>${id ? esc(EL.get(id).name) : ''}</title></rect>`;
  const Ln = (x0, y0, x1, y1, cls, id) => `<line class="${cls}" ${id ? `data-el="${id}"` : ''} x1="${((x0 - X0) * s).toFixed(1)}" y1="${((Y1 - y0) * s).toFixed(1)}" x2="${((x1 - X0) * s).toFixed(1)}" y2="${((Y1 - y1) * s).toFixed(1)}">${id ? `<title>${esc(EL.get(id).name)}</title>` : ''}</line>`;
  let o = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Planta clave de la nave"><defs><pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="10" height="10" fill="var(--surface)"/><line x1="0" y1="0" x2="0" y2="10" stroke="var(--line-strong)" stroke-width="3"/></pattern></defs>`;
  const by = LY + 4.4, bx = -4.4;
  for (const [n, x] of N.grid.x) o += Ln(x, -4.6, x, by - 1.5, 'gl') + `<g class="bub"><circle cx="${((x - X0) * s).toFixed(1)}" cy="${((Y1 - by) * s).toFixed(1)}" r="${BR}"/><text x="${((x - X0) * s).toFixed(1)}" y="${((Y1 - by) * s).toFixed(1)}">${esc(n)}</text></g>`;
  for (const [n, y] of N.grid.y) o += Ln(bx + 1.5, y, LX + 3.2, y, 'gl') + `<g class="bub"><circle cx="${((bx - X0) * s).toFixed(1)}" cy="${((Y1 - y) * s).toFixed(1)}" r="${BR}"/><text x="${((bx - X0) * s).toFixed(1)}" y="${((Y1 - y) * s).toFixed(1)}">${esc(n)}</text></g>`;
  o += `<polygon class="mezz" data-el="MZ" points="${MZ.poly.map(([x, y]) => P(x, y)).join(' ')}"><title>Mezzanine</title></polygon>`;
  o += R(F.ext[0], F.ext[1], F.ext[2], F.ext[3], 'pit', 'FOSA') + R(CA.ext[0], CA.ext[1], CA.ext[2], CA.ext[3], 'pit', 'CANAL');
  for (const e of N.escaleras) for (const t of e.tramos) o += R(t.x0, t.y0, t.x1, t.y1, 'stair', e.id);
  o += R(MC.x0, MC.y0, MC.x1, MC.y1, 'stair', 'MC');
  for (const [x0, y0, x1, y1] of N.tablaroca) o += R(x0, y0, x1, y1, 'part', 'TB');
  for (const w of N.murosInt) o += R(w.x0, ENV.y0, w.x1, ENV.y1, 'wall', w.id);
  o += `<rect class="env" x="${((ENV.x0 - X0) * s).toFixed(1)}" y="${((Y1 - ENV.y1) * s).toFixed(1)}" width="${((ENV.x1 - ENV.x0) * s).toFixed(1)}" height="${((ENV.y1 - ENV.y0) * s).toFixed(1)}"/>`;
  for (const r of RUN) o += Ln(r.x0, (r.y0 + r.y1) / 2, r.x1, (r.y0 + r.y1) / 2, 'run', r.y0 < HALF ? 'TC-S' : 'TC-N');
  for (const c of N.gruas) { const k = cranes[c.id]; o += R(k.x - 1.83, railY[0], k.x + 1.83, railY[1], 'crane', c.id); }
  for (const p of N.plumas) { const a = jibs[p.id].ang * Math.PI / 180, L = p.y0 - p.y1; o += Ln(p.x, p.y0, p.x + Math.sin(a) * L, p.y0 - Math.cos(a) * L, 'jib', p.id); }
  for (const c of N.columnas) o += R(c.x - c.d / 2 - 0.15, c.y - c.bf / 2 - 0.2, c.x + c.d / 2 + 0.15, c.y + c.bf / 2 + 0.2, 'col', 'C-' + c.id);
  for (const c of N.cortinas) o += Ln(c.x0, ENV.y0 - 0.1, c.x1, ENV.y0 - 0.1, 'door', c.id);
  N.peatonales.forEach((p, i) => { if (p.lado === 'S') o += Ln(p.x0, ENV.y0 - 0.1, p.x1, ENV.y0 - 0.1, 'pdoor', 'PP-' + (i + 1)); else if (p.lado === 'N') o += Ln(p.x0, ENV.y1 + 0.1, p.x1, ENV.y1 + 0.1, 'pdoor', 'PP-' + (i + 1)); });
  N.ventanas.forEach((v, i) => { o += Ln(v.x0, ENV.y1 + 0.1, v.x1, ENV.y1 + 0.1, 'win', 'VN-' + (i + 1)); });
  for (const [t, x, y] of ZONES) o += `<text class="lbl" x="${((x - X0) * s).toFixed(1)}" y="${((Y1 - y) * s).toFixed(1)}">${esc(t)}</text>`;
  return o + '</svg>';
}
function syncPlan() { $$('.plan [data-el]').forEach(n => n.classList.toggle('on', n.dataset.el === state.sel)); }
const LEVELS = [
  ['Losa de piso (NPT)', 0, 'PISO'], ['Fondo de fosa', LV.fosaFondo, 'FOSA'], ['Mezzanine (piso terminado)', LV.mezzLosaSup, 'MZ'], ['Plafón oficinas en mezzanine', LV.oficinasAltasTecho, 'OF'],
  ['Cortinas chicas / grandes (vano)', null, 'PC-1', '6.00 / 8.00'], ['Ménsula de grúa', LV.mensula[0], 'C-EE-6E'], ['Trabe carril (lecho alto)', LV.trabeCarrilSup, 'TC-S'], ['Riel de grúa', LV.rielSup, 'TC-S'], ['Puente grúa (lecho alto)', LV.gruaPuenteSup, 'GV-1'],
  ['Armadura, cuerda inferior en apoyo', LV.cuerdaInfApoyo, 'AR-EE'], ['Columna (remate)', LV.columnaTop, 'C-EE-6E'], ['Cubierta en alero', LV.cubiertaAlero, 'CUB'], ['Cubierta en cumbrera', LV.cubiertaCumbrera, 'CUB'], ['Pretil', LV.pretil, 'FS'],
];
function renderNave() {
  const area = LX * LY, envA = (ENV.x1 - ENV.x0) * (ENV.y1 - ENV.y0);
  $('#p-nave').innerHTML = `
  <div class="card"><div class="card-head"><h2>Nave industrial</h2><span class="chip info">3 zonas</span><span class="chip">2 grúas</span><span class="chip">${N.cubierta.pv.length} módulos FV</span></div>
    <div class="figs">
      <div class="fig"><b>${nf(LX)} × ${nf(LY)}</b><span>m entre ejes (DE–LE × 6E–1E)</span></div>
      <div class="fig"><b>${nf(area, 0)} m²</b><span>entre ejes · ${nf(envA, 0)} m² a paños exteriores</span></div>
      <div class="fig"><b>${nf(LV.cuerdaInfApoyo)} m</b><span>altura libre bajo armadura (apoyo)</span></div>
      <div class="fig"><b>${nf(LY)} m</b><span>claro libre de las armaduras</span></div>
      <div class="fig"><b>+${nf(LV.rielSup)}</b><span>corona de riel de grúas viajeras</span></div>
      <div class="fig"><b>+${nf(LV.pretil)}</b><span>pretil · cumbrera +${nf(LV.cubiertaCumbrera)}</span></div>
    </div>
    <div class="plan" id="plan">${planSVG()}</div>
    <p class="small muted">Clic en un elemento de la planta para ubicarlo en 3D. Crujías: 5 × 12.50 m + 12.24 m; columnas W de 457 mm; armaduras en ejes DE, EE, FE, GE, HE, KE y LE.</p>
  </div>
  <div class="card"><h3>Zonas</h3>
    <table><thead><tr><th>Zona</th><th>Ejes</th><th class="n">Ancho</th></tr></thead><tbody>
      <tr data-el="GV-1"><td>Área de grúas: 2 grúas viajeras, 2 plumas giratorias y fosa de inspección</td><td class="mono">DE–HE</td><td class="n">${nf(N.murosInt[0].x0 - ENV.x0 - ENV.t)} m</td></tr>
      <tr data-el="MZ"><td>Oficinas: tablaroca en planta baja y mezzanine en L con 3 oficinas</td><td class="mono">HE–KE</td><td class="n">${nf(N.murosInt[1].x0 - N.murosInt[0].x1)} m</td></tr>
      <tr data-el="CANAL"><td>Área este: sin grúa, con canal de drenaje longitudinal</td><td class="mono">KE–LE</td><td class="n">${nf(ENV.x1 - ENV.t - N.murosInt[1].x1)} m</td></tr>
    </tbody></table>
  </div>
  <div class="card"><h3>Niveles</h3>
    <table><thead><tr><th>Referencia</th><th class="n">Nivel</th></tr></thead><tbody>
      ${LEVELS.map(([t, z, id, txt]) => `<tr data-el="${id}"><td>${esc(t)}</td><td class="n">${txt ? '+' + txt : lvl(z)}</td></tr>`).join('')}
    </tbody></table>
  </div>
  <div class="card"><h3>Supuestos y discrepancias</h3>
    <ul class="notes">
      <li><b>Pendiente de cubierta:</b> el corte transversal da ${nf(SLOPE * 100, 1)} % (cubierta ${lvl(LV.cubiertaAlero)} → ${lvl(LV.cubiertaCumbrera)}) y el plano de cubierta rotula «PENDIENTE 2 %». Se modeló según el corte.</li>
      <li><b>Paneles en cubierta:</b> los ${N.cubierta.pv.length} rectángulos de ${nf(N.cubierta.pv[0][2])} × ${nf(N.cubierta.pv[0][3])} m con relleno azul (capa A-0-252) se interpretan como módulos fotovoltaicos, a ≈ 0.25 m sobre la lámina. Cada uno viene dibujado con doble contorno; se cuentan una vez.</li>
      <li><b>Perfiles:</b> los DXF no traen cédula estructural; el W 457 × 191 de columnas y las secciones de armaduras y largueros son medidas del dibujo.</li>
      <li><b>Grúas y plumas:</b> la capacidad no aparece en los DXF. Las grúas se dibujan en la posición del plano; muévelas arrastrándolas en el modelo (el cable sube o baja el gancho), desde el inspector o desde la pestaña Elementos.</li>
      <li><b>Oficinas en mezzanine:</b> muros, puertas y ventanas salen del corte C; la distribución interior de la planta alta no viene en los DXF.</li>
      <li><b>Alturas supuestas:</b> puertas peatonales 2.40 m, marquesinas de cortinas chicas ${lvl(LV.marquesinaChica)}, fondo de canal −0.05 m.</li>
      <li>Coordenadas del modelo: origen en DE/6E, X hacia LE, Y hacia 1E; el sitio está girado ${nf(N.meta.rotacionSitio, 3)}° respecto al norte del levantamiento.</li>
    </ul>
    <div class="note">Modelo aproximado, generado automáticamente a partir de los DXF para revisión visual. No sustituye los planos ejecutivos ni la ingeniería estructural.</div>
  </div>`;
  syncPlan();
}
const CAT_ORDER = ['Estructura', 'Grúas', 'Envolvente', 'Accesos', 'Interior', 'Cubierta', 'Piso'];
function renderElementos() {
  const f = state.filter.trim().toLowerCase();
  const by = new Map(CAT_ORDER.map(c => [c, []]));
  for (const e of EL.values()) { if (f && !(e.name + ' ' + e.short + ' ' + e.id).toLowerCase().includes(f)) continue; (by.get(e.cat) || by.set(e.cat, []).get(e.cat)).push(e); }
  const rowInfo = e => e.short || (e.kv[0] ? e.kv[0][1] : '');
  $('#p-ele').innerHTML = `
  <input type="search" class="filter" id="ele-filter" placeholder="Buscar: columna EE-6E, cortina, FV-12…" value="${esc(state.filter)}" aria-label="Buscar elemento">
  <div class="card"><h3>Mover grúas y plumas</h3>
    <p class="small muted">También se arrastran en el modelo: el puente corre por el carril, el carro sigue al cursor, el brazo de la pluma gira y el cable sube o baja el gancho. En iPad, mantén presionada la pieza y luego arrastra.</p>
    ${N.gruas.map(c => `<div><p class="small"><b>${esc(c.nombre)}</b></p>${sliderRows(c.id, 'e')}</div>`).join('')}
    ${N.plumas.map(p => `<div><p class="small"><b>${esc(p.nombre)}</b></p>${sliderRows(p.id, 'e')}</div>`).join('')}
    <div class="row"><button type="button" class="btn sm" id="reset-cranes">Volver a la posición del plano</button></div>
  </div>
  ${[...by].filter(([, l]) => l.length).map(([cat, l]) => `<details class="grp" ${f || ['Grúas', 'Accesos'].includes(cat) ? 'open' : ''}><summary>${esc(cat)}<small>${l.length}</small></summary>
    <table><tbody>${l.map(e => `<tr data-el="${e.id}" class="${e.id === state.sel ? 'on' : ''}"><td><span class="sw" style="background:${e.color}"></span> ${esc(e.name)}</td><td class="small muted">${esc(rowInfo(e))}</td></tr>`).join('')}</tbody></table></details>`).join('')}`;
}
function renderPlanos() {
  $('#p-pla').innerHTML = `
  <p class="small muted">Láminas redibujadas desde la geometría de los DXF: líneas y rellenos, más los ejes. Los textos y cotas del original no se incluyen. Clic para ampliar.</p>
  <div class="thumbs">${SHEETS.map(s => `<figure><button type="button" data-sheet="${esc(s.key)}" aria-label="${esc(s.title)}"><img src="${s.src}" alt="${esc(s.title)}" loading="lazy"></button><figcaption>${esc(s.title)}</figcaption></figure>`).join('')}</div>
  <div class="note"><p>Origen: <span class="mono">2601_LB_NV_A1_01.dxf</span> (planta baja, estructura, ejes, cubierta; escala 1:150) y <span class="mono">2601_LB_MP_A1_03.dxf</span> (Master plan, cortes 01-02; secciones de la nave a 1:300).</p></div>`;
}
function renderCapas() {
  const cnt = k => (k === 'trazos' ? TRZ.length : [...EL.values()].filter(e => e.layer === k).length);
  $('#p-cap').innerHTML = `<div class="layers">${LAYERS.map(([k, t, c]) => `<label><input type="checkbox" data-layer="${k}" ${state.layers[k] ? 'checked' : ''}><span class="sw" style="background:${c}"></span>${esc(t)}<small>${cnt(k) || ''}</small></label>`).join('')}</div>
  <div class="row"><button type="button" class="btn sm" data-all="1">Mostrar todo</button><button type="button" class="btn sm" data-only="estructura,armaduras,largueros,gruas,plumas,ejes,piso,trazos">Solo estructura y grúas</button><button type="button" class="btn sm" data-only="cubierta,fv,domos,fachadas,ejes,piso,rotulos,trazos">Solo cubierta</button></div>
  <p class="small muted">«Envolvente» en la barra superior controla la transparencia de fachadas, muros divisorios y lámina de cubierta.</p>`;
}
function syncPanels() {
  syncPlan();
  $$('#p-ele tr[data-el]').forEach(r => r.classList.toggle('on', r.dataset.el === state.sel));
  $$('#p-nave tr[data-el]').forEach(r => r.classList.toggle('on', r.dataset.el === state.sel));
}
function setTab(t) {
  state.tab = t;
  for (const k of ['nave', 'ele', 'pla', 'cap']) { $('#t-' + k).setAttribute('aria-selected', String(k === t)); $('#p-' + k).hidden = k !== t; }
}
$$('.tabs button').forEach(b => b.addEventListener('click', () => setTab(b.id.slice(2))));
document.querySelector('.panel').addEventListener('click', ev => {
  const t = ev.target.closest('[data-el],[data-sheet],[data-all],[data-only],#reset-cranes');
  if (!t) return;
  if (t.id === 'reset-cranes') { resetCranes(); return; }
  if (t.dataset.sheet) { openSheet(t.dataset.sheet); return; }
  if (t.dataset.all) { for (const [k] of LAYERS) state.layers[k] = true; applyLayers(); renderCapas(); return; }
  if (t.dataset.only) { const on = t.dataset.only.split(','); for (const [k] of LAYERS) state.layers[k] = on.includes(k); applyLayers(); renderCapas(); return; }
  if (t.dataset.el && EL.has(t.dataset.el)) { const id = t.dataset.el; const lay = EL.get(id).layer; if (lay && !state.layers[lay]) { state.layers[lay] = true; applyLayers(); renderCapas(); } select(id, { fly: true }); }
});
document.querySelector('.panel').addEventListener('change', ev => { if (ev.target.dataset.layer) { state.layers[ev.target.dataset.layer] = ev.target.checked; applyLayers(); } });
document.querySelector('.panel').addEventListener('input', ev => { if (ev.target.id === 'ele-filter') { state.filter = ev.target.value; const pos = ev.target.selectionStart; renderElementos(); const i = $('#ele-filter'); i.focus(); i.setSelectionRange(pos, pos); } });
function resetCranes() {
  for (const [id, c] of Object.entries(cranes)) { setCraneVal(id, 'x', c.x0); setCraneVal(id, 'y', c.y0); setCraneVal(id, 'h', c.hz0); }
  for (const [id, j] of Object.entries(jibs)) { setCraneVal(id, 'a', 0); setCraneVal(id, 'r', j.r0); setCraneVal(id, 'h', j.hz0); }
  renderElementos(); if (state.sel) renderInspector(); $('#plan').innerHTML = planSVG(); syncPlan(); markDirty();
}
document.addEventListener('change', ev => { if (ev.target.matches('input[data-crane], input[data-jib]')) { $('#plan').innerHTML = planSVG(); syncPlan(); } });

/* ---------- simbología ---------- */
$('#legend-list').innerHTML = [['Columnas', COL.columna], ['Armaduras', COL.armadura], ['Largueros', COL.larguero], ['Grúas viajeras', COL.grua], ['Plumas', COL.pluma], ['Trabe carril', COL.carril], ['Paneles FV', COL.fv], ['Domos', '#bfe3fb'], ['Fachada / pretil', COL.fachada], ['Cortinas', COL.cortina], ['Mezzanine / oficinas', COL.losa], ['Escaleras', COL.escalera]]
  .map(([t, c]) => `<li><span class="sw" style="background:${c}"></span>${esc(t)}</li>`).join('');

/* ---------- láminas ---------- */
const lb = $('#lightbox'), lbImg = $('#lb-img'), lbView = $('#lb-view');
let lbIdx = 0, lbZoom = 1;
function lbFit() { const w = lbView.clientWidth, h = lbView.clientHeight, nw = lbImg.naturalWidth || 3200, nh = lbImg.naturalHeight || 1600; lbZoom = Math.min((w - 4) / nw, (h - 4) / nh, 1); lbApply(); }
function lbApply() { lbImg.style.width = Math.round((lbImg.naturalWidth || 3200) * lbZoom) + 'px'; }
function openSheet(key) {
  const i = SHEETS.findIndex(s => s.key === key); if (i < 0) return;
  lb.classList.remove('img-mode');
  lbIdx = i; const s = SHEETS[i]; lb.hidden = false; $('#lb-title').textContent = s.title; lbImg.alt = s.title;
  lbImg.onload = () => lbFit(); lbImg.src = s.src; if (lbImg.complete) lbFit(); $('#lb-close').focus();
}
function closeSheet() { lb.hidden = true; }
// Imagen de la vista (con el dibujo): se muestra en el mismo visor; se guarda con clic derecho o manteniéndola presionada
function openImage(url, title) {
  lb.classList.add('img-mode'); lb.hidden = false; $('#lb-title').textContent = title; lbImg.alt = title;
  lbImg.onload = () => lbFit(); lbImg.src = url; if (lbImg.complete) lbFit(); $('#lb-close').focus();
}
$('#lb-close').addEventListener('click', closeSheet);
$('#lb-in').addEventListener('click', () => { lbZoom = Math.min(3, lbZoom * 1.35); lbApply(); });
$('#lb-out').addEventListener('click', () => { lbZoom = Math.max(0.1, lbZoom / 1.35); lbApply(); });
$('#lb-fit').addEventListener('click', lbFit);
$('#lb-prev').addEventListener('click', () => openSheet(SHEETS[(lbIdx + SHEETS.length - 1) % SHEETS.length].key));
$('#lb-next').addEventListener('click', () => openSheet(SHEETS[(lbIdx + 1) % SHEETS.length].key));
document.addEventListener('keydown', ev => {
  if (!lb.hidden) {
    if (ev.key === 'Escape') closeSheet();
    if (ev.key === 'ArrowRight' && !lb.classList.contains('img-mode')) $('#lb-next').click();
    if (ev.key === 'ArrowLeft' && !lb.classList.contains('img-mode')) $('#lb-prev').click();
    return;
  }
  if (['INPUT', 'SELECT', 'TEXTAREA'].includes(document.activeElement?.tagName || '')) return;
  if (ev.key === 'Escape' && state.sel && !draw.on) select(null);
});
let drag = null;
lbView.addEventListener('pointerdown', ev => { if (ev.pointerType === 'touch' || ev.button !== 0) return; drag = [ev.clientX, ev.clientY, lbView.scrollLeft, lbView.scrollTop]; lbView.classList.add('drag'); lbView.setPointerCapture(ev.pointerId); });
lbView.addEventListener('pointermove', ev => { if (!drag) return; lbView.scrollLeft = drag[2] - (ev.clientX - drag[0]); lbView.scrollTop = drag[3] - (ev.clientY - drag[1]); });
lbView.addEventListener('pointerup', () => { drag = null; lbView.classList.remove('drag'); });
lbView.addEventListener('wheel', ev => { if (!ev.ctrlKey && !ev.metaKey) return; ev.preventDefault(); lbZoom = Math.max(0.1, Math.min(3, lbZoom * (ev.deltaY < 0 ? 1.15 : 1 / 1.15))); lbApply(); }, { passive: false });

/* ---------- barra superior ---------- */
$$('#views button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));
$$('#envmode button').forEach(b => b.addEventListener('click', () => setEnv(b.dataset.env)));
$$('#cuts button').forEach(b => b.addEventListener('click', () => setCut(b.dataset.cut)));
$('#clip-z').addEventListener('input', ev => setCut(state.cut === 'all' ? 'gruas' : state.cut, +ev.target.value));
['pointerdown', 'wheel'].forEach(e => $('#clipbar').addEventListener(e, ev => ev.stopPropagation()));

/* =====================================================================
   7b. Zoom propio: rueda, trackpad y pellizco, siempre hacia el punto bajo el cursor
   ===================================================================== */
const ZOOM_FAR = 1800;                                  // distancia máxima cámara–objetivo al alejar
const _zA = new THREE.Vector3(), _zD = new THREE.Vector3(), _zF = new THREE.Vector3(), _zR = new THREE.Vector3(), _zU = new THREE.Vector3();
// Punto de anclaje bajo (cx, cy): el modelo, el terreno o, si no hay nada, el plano del objetivo. Deja en _zD la dirección del rayo.
function zoomAnchor(cx, cy) {
  const h = firstHit(hitsAt(cx, cy, true), false);
  _zD.copy(ray.ray.direction);
  if (h) return _zA.copy(h.point);
  const o = ray.ray.origin;
  camera.getWorldDirection(_zF);
  const depth = Math.max(0.5, _zR.copy(controls.target).sub(o).dot(_zF));
  return _zA.copy(o).addScaledVector(_zD, depth / Math.max(0.05, _zD.dot(_zF)));
}
// Homotecia con centro en el ancla: el punto bajo el cursor queda fijo en pantalla. s < 1 acerca, s > 1 aleja.
function zoomBy(s, cx, cy) {
  if (!(s > 0) || Math.abs(s - 1) < 1e-6) return;
  tween = null;
  const P = zoomAnchor(cx, cy), cam = camera.position, tgt = controls.target;
  const dist = cam.distanceTo(tgt);
  if (s > 1) s = Math.min(s, Math.max(1, ZOOM_FAR / Math.max(dist, 1e-3)));
  if (s < 1 && cam.distanceTo(P) * s < 0.35) {
    // pegado a una superficie: avanza en línea recta y la atraviesa (muros, cubierta)
    const step = -Math.log(s) * clamp(dist, 1.5, 8);
    cam.addScaledVector(_zD, step); tgt.addScaledVector(_zD, step);
  } else {
    cam.sub(P).multiplyScalar(s).add(P); tgt.sub(P).multiplyScalar(s).add(P);
  }
  // el objetivo nunca queda pegado a la cámara: así girar y desplazar siguen respondiendo
  if (cam.distanceTo(tgt) < 1.2) { camera.getWorldDirection(_zF); tgt.copy(cam).addScaledVector(_zF, 1.2); }
  markDirty();
}
const wz = { log: 0, x: 0, y: 0 };                      // zoom de rueda pendiente (logaritmo de la escala); se aplica suave en el bucle
const MAC_TICK = 4.000244140625;                        // Chrome/Safari en Mac: la rueda del mouse llega en múltiplos de este valor
stage.addEventListener('wheel', ev => {
  if (ev.target.closest('.insp, .clipbar, .draw-bar')) return;
  ev.preventDefault();
  let px = ev.deltaY;
  if (ev.deltaMode === 1) px *= 33;                     // en líneas (Firefox): 3 líneas ≈ un clic de rueda de 100 px
  else if (ev.deltaMode === 2) px *= 300;               // en páginas
  else if (px && Math.abs(px) < 100 && Math.abs(px / MAC_TICK - Math.round(px / MAC_TICK)) < 1e-6) px = Math.sign(px) * Math.min(3, Math.round(Math.abs(px) / MAC_TICK)) * 60;
  else if (ev.ctrlKey && Math.abs(px) < 50) px *= 6;    // pellizco en trackpad (Chrome, Edge, Firefox): deltas chicos; Ctrl + rueda queda igual
  if (!px) return;
  wz.log += clamp(px, -300, 300) * 0.0015; wz.x = ev.clientX; wz.y = ev.clientY;
  if (reduceMotion) { const l = wz.log; wz.log = 0; zoomBy(Math.exp(l), wz.x, wz.y); }
}, { passive: false });
function zoomStep(dt) {
  if (!wz.log) return;
  let step = wz.log * (1 - Math.exp(-dt / 70));
  if (Math.abs(wz.log - step) < 1e-3) step = wz.log;
  wz.log -= step;
  zoomBy(Math.exp(step), wz.x, wz.y);
}
// Safari en Mac: el pellizco del trackpad llega como gesture*; en iPad se ignora (ahí mandan los dedos)
let gScale = 1;
stage.addEventListener('gesturestart', ev => { ev.preventDefault(); gScale = 1; });
stage.addEventListener('gesturechange', ev => { ev.preventDefault(); if (touchPts.size) return; const s = gScale / (ev.scale || 1); gScale = ev.scale || 1; zoomBy(s, ev.clientX, ev.clientY); });
stage.addEventListener('gestureend', ev => ev.preventDefault());
// Dos dedos: el punto bajo los dedos los sigue (desplazar) y su separación acerca o aleja
const touchPts = new Map();                             // dedos sobre la escena: pointerId -> {x, y}
let pinch = null, touchGesture = false;
function pinchBegin() {
  const [a, b] = touchPts.values();
  pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, dirty: false };
  wz.log = 0; tween = null; stopInertia();
}
function panPx(dx, dy, P) {
  if (!dx && !dy) return;
  camera.getWorldDirection(_zF);
  const depth = Math.max(0.05, _zR.copy(P).sub(camera.position).dot(_zF));
  const wpp = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, renderer.domElement.clientHeight);
  _zR.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(-dx * wpp);
  _zU.setFromMatrixColumn(camera.matrixWorld, 1).multiplyScalar(dy * wpp);
  camera.position.add(_zR).add(_zU); controls.target.add(_zR).add(_zU);
  markDirty();
}
function pinchStep() {
  if (!pinch || !pinch.dirty || touchPts.size !== 2) return;
  pinch.dirty = false;
  const [a, b] = touchPts.values();
  const d = Math.hypot(a.x - b.x, a.y - b.y), mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  panPx(mx - pinch.mx, my - pinch.my, zoomAnchor(pinch.mx, pinch.my));
  if (pinch.d > 8 && d > 8) zoomBy(pinch.d / d, mx, my);
  pinch.d = d; pinch.mx = mx; pinch.my = my;
}
function touchDown(ev) {
  if (ev.isPrimary || !touchPts.size) { touchPts.clear(); touchGesture = false; }
  touchPts.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
  if (touchPts.size >= 2) { touchGesture = true; grabEnd(); }
  if (touchPts.size === 2) pinchBegin(); else pinch = null;
}
function touchMove(ev) { const t = touchPts.get(ev.pointerId); if (!t) return; t.x = ev.clientX; t.y = ev.clientY; if (pinch) pinch.dirty = true; }
function touchUp(ev) { if (!touchPts.delete(ev.pointerId)) return; if (touchPts.size === 2) pinchBegin(); else pinch = null; }

/* =====================================================================
   7c. Arrastre de grúas y plumas en el modelo
   Mouse: se toma y se arrastra. Dedo o lápiz: mantener presionado ~⅓ s y luego arrastrar.
   ===================================================================== */
let grab = null, lastGrabClick = { id: null, t: 0 };
const _gW = new THREE.Vector3(), _gF = new THREE.Vector3(), _gQ = new THREE.Vector3(), _gT = new THREE.Vector3(), _gL = new THREE.Vector3(), _gP = new THREE.Vector3(), _gP2 = new THREE.Vector3();
const AXX = new THREE.Vector3(1, 0, 0), AXY = new THREE.Vector3(0, 1, 0), AXZ = new THREE.Vector3(0, 0, 1);
function grabDown(ev) {
  if (grab || ev.target !== renderer.domElement) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  if (ev.pointerType === 'touch' && touchPts.size > 1) return;
  const h = firstHit(hitsAt(ev.clientX, ev.clientY)), drag = h && h.object.userData.drag;
  if (!drag) return;
  const id = idOf(h), o = cranes[id] || jibs[id]; if (!o) return;
  grab = { id, drag, pid: ev.pointerId, mouse: ev.pointerType === 'mouse', sx: ev.clientX, sy: ev.clientY, P: h.point.clone(), on: false, moved: false, timer: 0, v: { x: o.x, y: o.y, h: o.hz, a: o.ang, r: o.r } };
  if (grab.mouse) {
    ev.preventDefault(); ev.stopPropagation();                          // OrbitControls no gira
    try { stage.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
    grabOn();
  } else grab.timer = setTimeout(grabOn, 320);
}
function grabOn() {
  if (!grab) return;
  grab.on = true; grab.timer = 0; stopInertia();
  setHover(grab.id); stage.classList.add('grabbing');
  if (!grab.mouse) { dragTip(grab.sx, grab.sy); if (navigator.vibrate) navigator.vibrate(12); }
}
function grabMove(ev) {
  if (ev.pointerId !== grab.pid) return;
  if (!grab.on) { if (Math.hypot(ev.clientX - grab.sx, ev.clientY - grab.sy) > 10) grabEnd(); return; }   // se movió antes: era un giro
  ev.preventDefault(); ev.stopPropagation();
  if (!grab.moved && Math.hypot(ev.clientX - grab.sx, ev.clientY - grab.sy) < 3) return;
  grab.moved = true;
  dragTo(ev.clientX, ev.clientY); dragTip(ev.clientX, ev.clientY);
}
function grabUp(ev) {
  const g = grab;
  if (!g.mouse) { grabEnd(); return; }                                   // dedo: el evento sigue a OrbitControls para que lo suelte
  ev.stopPropagation();
  try { stage.releasePointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
  grabEnd();
  if (!g.moved) {                                                        // clic sin arrastre: seleccionar; doble clic: acercar
    const now = performance.now(), dbl = lastGrabClick.id === g.id && now - lastGrabClick.t < 400;
    lastGrabClick = { id: g.id, t: now };
    select(g.id, { fly: dbl });
  }
}
function grabEnd() {
  if (!grab) return;
  clearTimeout(grab.timer);
  const g = grab; grab = null;
  stage.classList.remove('grabbing'); tip.hidden = true; setHover(null);
  if (g.moved) { $('#plan').innerHTML = planSVG(); syncPlan(); }
}
// Desplazamiento (m) sobre el eje a que pasa por P, hasta el punto más cercano al rayo del cursor
function axisDelta(cx, cy, P, a) {
  setRay(cx, cy);
  const o = ray.ray.origin, d = ray.ray.direction, w = _gW.copy(o).sub(P), b = d.dot(a), den = 1 - b * b;
  if (den > 0.06) return (a.dot(w) - b * d.dot(w)) / den;
  // eje casi alineado con la vista: arrastre vertical en pantalla (arriba = sube o se aleja)
  camera.getWorldDirection(_gF);
  const depth = Math.max(0.1, _gW.copy(P).sub(camera.position).dot(_gF));
  const wpp = 2 * depth * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, renderer.domElement.clientHeight);
  return (grab.sy - cy) * wpp * (a.y > 0.5 ? 1 : b >= 0 ? 1 : -1);
}
function planeAt(cx, cy, y) {                    // cursor sobre el plano horizontal a la altura y; null si la vista es rasante
  setRay(cx, cy);
  const d = ray.ray.direction; if (Math.abs(d.y) < 0.2) return null;
  const t = (y - ray.ray.origin.y) / d.y; if (!(t > 0)) return null;
  return _gQ.copy(ray.ray.origin).addScaledVector(d, t);
}
function screenLen(P, a) {                       // largo en pantalla (px) de un metro sobre el eje a, desde P
  _gP.copy(P).project(camera); _gP2.copy(P).add(a).project(camera);
  return Math.hypot((_gP2.x - _gP.x) * renderer.domElement.clientWidth, (_gP2.y - _gP.y) * renderer.domElement.clientHeight) / 2;
}
const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
function dragTo(cx, cy) {
  const g = grab, v = g.v, c = cranes[g.id], j = jibs[g.id];
  if (g.drag === 'hook') setCraneVal(g.id, 'h', v.h + axisDelta(cx, cy, g.P, AXY));
  else if (c && g.drag === 'bridge') setCraneVal(g.id, 'x', v.x + axisDelta(cx, cy, g.P, AXX));
  else if (c) {                                  // carro: sigue al cursor (el puente por el carril y el carro por el puente)
    const Q = planeAt(cx, cy, g.P.y);
    if (Q) { setCraneVal(g.id, 'x', v.x + Q.x - g.P.x); setCraneVal(g.id, 'y', v.y - (Q.z - g.P.z)); }
    else if (screenLen(g.P, AXX) >= screenLen(g.P, AXZ)) setCraneVal(g.id, 'x', v.x + axisDelta(cx, cy, g.P, AXX));
    else setCraneVal(g.id, 'y', v.y - axisDelta(cx, cy, g.P, AXZ));
  } else if (j) {                                // pluma: el brazo gira; el polipasto además corre por el brazo
    const pv = j.pivot, a0 = Math.atan2(g.P.x - pv.x, g.P.z - pv.z), r0 = Math.max(0.5, Math.hypot(g.P.x - pv.x, g.P.z - pv.z));
    const Q = planeAt(cx, cy, g.P.y);
    if (Q) {
      setCraneVal(g.id, 'a', v.a + angDiff(Math.atan2(Q.x - pv.x, Q.z - pv.z), a0) * 180 / Math.PI);
      if (g.drag === 'hoist') setCraneVal(g.id, 'r', v.r + Math.hypot(Q.x - pv.x, Q.z - pv.z) - r0);
    } else {
      const tan = _gT.set(Math.cos(a0), 0, -Math.sin(a0)), along = _gL.set(Math.sin(a0), 0, Math.cos(a0));
      if (g.drag === 'hoist' && screenLen(g.P, along) > screenLen(g.P, tan)) setCraneVal(g.id, 'r', v.r + axisDelta(cx, cy, g.P, along));
      else setCraneVal(g.id, 'a', v.a + axisDelta(cx, cy, g.P, tan) / r0 * 180 / Math.PI);
    }
  }
  syncSliders(g.id);
}
function dragTip(x, y) {
  const g = grab; if (!g) return;
  const c = cranes[g.id], j = jibs[g.id];
  const txt = g.drag === 'hook' ? `Gancho ${lvl((c || j).hz)}` : c ? (g.drag === 'bridge' ? `Puente X ${nf(c.x)}` : `Puente X ${nf(c.x)} · carro Y ${nf(c.y)}`) : g.drag === 'hoist' ? `Polipasto ${nf(j.r)} m · giro ${Math.round(j.ang)}°` : `Giro ${Math.round(j.ang)}°`;
  showTip(`<b>${esc(EL.get(g.id).name)}</b><div class="mono">${esc(txt)}</div>`, x, g.mouse ? y : y - 90);
}

/* =====================================================================
   7d. Dibujo a mano alzada sobre el modelo, como en el visor de Villahermosa: los trazos se quedan al girar
   ===================================================================== */
const COARSE = window.matchMedia('(pointer: coarse)').matches;
const TRZ_KEY = 'visor-nave-industrial-trazos3d';
const draw = { on: false, tool: 'pen', color: '#e0262b', size: 4, finger: false, cur: null, erase: null, u: [], r: [], raf: 0, hint: '', targets: [] };
const TRZ = (() => {
  try {
    const a = JSON.parse(localStorage.getItem(TRZ_KEY) || '[]');
    return Array.isArray(a) ? a.filter(s => s && typeof s.c === 'string' && /^#[0-9a-f]{6}$/i.test(s.c) && s.r > 0 && s.r < 5 && Array.isArray(s.p) && s.p.length >= 3 && s.p.length % 3 === 0 && s.p.every(Number.isFinite)).slice(-3000) : [];
  } catch (e) { return []; }
})();
function saveTrz() { try { localStorage.setItem(TRZ_KEY, JSON.stringify(TRZ.map(({ id, c, r, p }) => ({ id, c, r, p })))); } catch (e) { /* sin almacenamiento */ } }
const trzMats = new Map();
const trzMat = c => { if (!trzMats.has(c)) trzMats.set(c, new THREE.MeshBasicMaterial({ color: c })); return trzMats.get(c); };
function buildStroke(s) {
  const g = new THREE.Group(), m = trzMat(s.c), pts = [];
  for (let i = 0; i + 2 < s.p.length; i += 3) pts.push(new THREE.Vector3(s.p[i], s.p[i + 1], s.p[i + 2]));
  if (pts.length > 1) g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'centripetal'), Math.min(600, pts.length * 3), s.r, 8, false), m));
  const sg = new THREE.SphereGeometry(s.r, 10, 8);
  for (const q of pts.length > 1 ? [pts[0], pts[pts.length - 1]] : pts) { const b = new THREE.Mesh(sg, m); b.position.copy(q); g.add(b); }
  g.userData.pts = pts; g.traverse(o => { o.raycast = () => {}; }); return g;
}
const disposeStroke = o => o.traverse(x => { if (x.geometry) x.geometry.dispose(); });
for (const s of TRZ) G.trazos.add(s.obj = buildStroke(s));
function trzChanged() { syncDrawBar(); if (state.tab === 'cap') renderCapas(); markDirty(); }
function trzAdd(list) { for (const s of list) { if (!s.obj) s.obj = buildStroke(s); TRZ.push(s); G.trazos.add(s.obj); } saveTrz(); trzChanged(); }
function trzDel(list) { for (const s of list) { const i = TRZ.indexOf(s); if (i >= 0) TRZ.splice(i, 1); G.trazos.remove(s.obj); } saveTrz(); trzChanged(); }
const _dF = new THREE.Vector3(), _dT = new THREE.Vector3(), _ep = new THREE.Vector3();
function strokeRay(cx, cy) { setRay(cx, cy); camera.getWorldDirection(_dF); }
const depthOf = p => _dT.copy(p).sub(camera.position).dot(_dF);
const atDepth = d => ray.ray.origin.clone().addScaledVector(ray.ray.direction, d / Math.max(0.05, ray.ray.direction.dot(_dF)));
function strokeRadius(d) { const wpp = 2 * d * Math.tan(camera.fov * Math.PI / 360) / Math.max(1, stage.clientHeight); return clamp((draw.size + 1) * 0.5 * wpp, 0.004, 3); }
// Punto bajo el cursor: sobre la superficie si sigue a la profundidad del trazo; si salta (borde de una pieza), a la misma profundidad
function strokeLocate(cx, cy, ref) {
  strokeRay(cx, cy);
  const hits = ray.intersectObjects(draw.targets, false).filter(h => passesClip(h.point));
  THREE.Mesh.prototype.raycast.call(ground, ray, hits); hits.sort((a, b) => a.distance - b.distance);
  const h = firstHit(hits, false);
  if (h) { const d = depthOf(h.point); if (ref == null || Math.abs(d - ref) < Math.max(0.08, 0.03 * ref)) return { p: h.point.clone(), d }; }
  return ref == null ? null : { p: atDepth(ref), d: ref };
}
function strokePush(p) {
  const s = draw.cur;
  p.addScaledVector(ray.ray.direction, -(s.r + 0.01));                  // un poco hacia la cámara: el trazo queda sobre la superficie
  const n = s.pts.length;
  if (n && p.distanceTo(s.pts[n - 1]) < Math.max(1e-4, s.r * 0.3)) return;
  s.pts.push(p);
}
function strokeResolve(s, d) {                                           // primer impacto: fija grosor y profundidad, coloca los puntos pendientes
  s.ref = d; s.r = strokeRadius(d);
  const pend = s.pend; s.pend = null;
  for (const [x, y] of pend) { strokeRay(x, y); strokePush(atDepth(d)); }
}
function strokeAdd(cx, cy) {
  const s = draw.cur, q = strokeLocate(cx, cy, s.ref);
  if (!q) { s.pend.push([cx, cy]); return; }
  if (s.pend) { strokeResolve(s, q.d); strokeRay(cx, cy); }
  s.ref = q.d; strokePush(q.p); strokePreview();
}
function strokePreview() {
  if (draw.raf) return;
  draw.raf = requestAnimationFrame(() => {
    draw.raf = 0; const s = draw.cur; if (!s || !s.pts.length) return;
    if (s.obj) { G.trazos.remove(s.obj); disposeStroke(s.obj); }
    s.obj = buildStroke({ c: s.c, r: s.r, p: s.pts.flatMap(v => [v.x, v.y, v.z]) }); G.trazos.add(s.obj); markDirty();
  });
}
function strokeStart(ev) {
  draw.targets = pickables.filter(o => !o.userData.proxy && visibleChain(o));
  draw.cur = { id: ev.pointerId, c: draw.color, r: 0, ref: null, pts: [], pend: [], last: [ev.clientX, ev.clientY], obj: null };
  strokeAdd(ev.clientX, ev.clientY);
}
function strokeClear(s) {
  if (draw.raf) { cancelAnimationFrame(draw.raf); draw.raf = 0; }
  if (s.obj) { G.trazos.remove(s.obj); disposeStroke(s.obj); s.obj = null; }
}
function strokeCancel() { const s = draw.cur; if (!s) return; draw.cur = null; strokeClear(s); markDirty(); }
function simplify(P, tol) {                                              // Douglas–Peucker
  if (P.length < 3) return P;
  const keep = new Uint8Array(P.length); keep[0] = keep[P.length - 1] = 1;
  const st = [[0, P.length - 1]], ab = new THREE.Vector3(), ap = new THREE.Vector3();
  while (st.length) {
    const [i0, i1] = st.pop(); let dm = 0, im = -1;
    ab.subVectors(P[i1], P[i0]); const L2 = ab.lengthSq();
    for (let i = i0 + 1; i < i1; i++) {
      ap.subVectors(P[i], P[i0]); const t = L2 ? clamp(ap.dot(ab) / L2, 0, 1) : 0; const dd = ap.addScaledVector(ab, -t).length();
      if (dd > dm) { dm = dd; im = i; }
    }
    if (dm > tol && im > 0) { keep[im] = 1; st.push([i0, im], [im, i1]); }
  }
  return P.filter((p, i) => keep[i]);
}
function strokeEnd() {
  const s = draw.cur; if (!s) return;
  if (s.pend) { camera.getWorldDirection(_dF); strokeResolve(s, Math.max(0.3, _dT.copy(controls.target).sub(camera.position).dot(_dF))); }
  draw.cur = null; strokeClear(s);
  if (!s.pts.length) { syncDrawBar(); markDirty(); return; }
  const pts = simplify(s.pts, s.r * 0.35);
  const rec = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 5), c: s.c, r: +s.r.toFixed(4), p: pts.flatMap(v => [+v.x.toFixed(3), +v.y.toFixed(3), +v.z.toFixed(3)]) };
  trzAdd([rec]); draw.u.push({ add: [rec] }); draw.r.length = 0; syncDrawBar();
}
// Borrador: quita los trazos completos que pasan cerca del cursor (en pantalla)
function eraseAt(cx, cy) {
  if (!G.trazos.visible) return;
  const rc = renderer.domElement.getBoundingClientRect(), tol = Math.max(12, draw.size * 3), del = [];
  const scr = v => { _ep.copy(v).project(camera); return _ep.z > 1 ? null : [rc.left + (_ep.x + 1) / 2 * rc.width, rc.top + (1 - _ep.y) / 2 * rc.height]; };
  for (const s of TRZ) {
    const q = s.obj.userData.pts.map(scr); let hit = false;
    for (let i = 0; i < q.length && !hit; i++) {
      const a = q[i], b = q[i + 1] || q[i]; if (!a || !b) continue;
      const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy, t = L2 ? clamp(((cx - a[0]) * dx + (cy - a[1]) * dy) / L2, 0, 1) : 0;
      hit = Math.hypot(cx - a[0] - t * dx, cy - a[1] - t * dy) <= tol;
    }
    if (hit) del.push(s);
  }
  if (del.length) { trzDel(del); draw.erase.del.push(...del); }
}
function eraseEnd() { const e = draw.erase; if (!e) return; draw.erase = null; if (e.del.length) { draw.u.push({ del: e.del }); draw.r.length = 0; } syncDrawBar(); }
function armed(b, txt) {                                                  // confirmación en el mismo botón (sin diálogos del navegador)
  if (b.classList.contains('armed')) { clearTimeout(b._t); b.classList.remove('armed'); b.textContent = b._l; return true; }
  b._l = b.textContent; b.textContent = txt; b.classList.add('armed');
  b._t = setTimeout(() => { b.classList.remove('armed'); b.textContent = b._l; syncDrawBar(); }, 3000);
  return false;
}
function drawAct(a, b) {
  if (a === 'undo' && draw.u.length) { const t = draw.u.pop(); if (t.add) trzDel(t.add); else trzAdd(t.del); draw.r.push(t); }
  else if (a === 'redo' && draw.r.length) { const t = draw.r.pop(); if (t.add) trzAdd(t.add); else trzDel(t.del); draw.u.push(t); }
  else if (a === 'clear' && TRZ.length && armed(b, '¿Borrar todo?')) { const all = TRZ.slice(); trzDel(all); draw.u.push({ del: all }); draw.r.length = 0; }
  else if (a === 'png') openImage(snapshot(), 'Imagen de la vista');
  else if (a === 'done') endDraw();
  syncDrawBar();
}
function syncDrawBar() {
  for (const b of $$('#draw-bar [data-dtool]')) b.setAttribute('aria-pressed', String(b.dataset.dtool === draw.tool));
  for (const b of $$('#draw-bar [data-dcolor]')) b.setAttribute('aria-pressed', String(b.dataset.dcolor === draw.color));
  for (const b of $$('#draw-bar [data-dsize]')) b.setAttribute('aria-pressed', String(+b.dataset.dsize === draw.size));
  $('#draw-finger').setAttribute('aria-pressed', String(draw.finger));
  $('#draw-bar [data-dact="undo"]').disabled = !draw.u.length;
  $('#draw-bar [data-dact="redo"]').disabled = !draw.r.length;
  const clr = $('#draw-bar [data-dact="clear"]'); clr.disabled = !TRZ.length && !clr.classList.contains('armed');
}
// Imagen de la vista: escena + rótulos + trazos
function drawLabels(g, k) {
  const sr = stage.getBoundingClientRect();
  for (const n of labelRenderer.domElement.children) {
    if (n.style.display === 'none') continue;
    const r = n.getBoundingClientRect();
    if (r.width < 1 || r.right < sr.left || r.left > sr.right || r.bottom < sr.top || r.top > sr.bottom) continue;
    const s = getComputedStyle(n), x = (r.left - sr.left) * k, y = (r.top - sr.top) * k, w = r.width * k, h = r.height * k;
    const rad = Math.min(parseFloat(s.borderTopLeftRadius) || 0, r.height / 2) * k, bw = parseFloat(s.borderTopWidth) || 0;
    g.save(); g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, rad); else g.rect(x, y, w, h);
    const bg = s.backgroundColor;
    if (bg && bg !== 'transparent' && !/rgba\(.*,\s*0\)$/.test(bg)) { g.fillStyle = bg; g.fill(); }
    if (bw) { g.lineWidth = bw * k; g.strokeStyle = s.borderTopColor; g.stroke(); }
    const lines = n.innerText.split('\n').map(t => t.trim()).filter(Boolean), fs = parseFloat(s.fontSize) * k;
    g.fillStyle = s.color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${fs}px ${s.fontFamily}`;
    lines.forEach((t, i) => g.fillText(t, x + w / 2, y + h / 2 + (i - (lines.length - 1) / 2) * fs * 1.15));
    g.restore();
  }
}
function snapshot() {
  updateLabels(); renderer.render(scene, camera); labelRenderer.render(scene, camera);
  const src = renderer.domElement, sr = stage.getBoundingClientRect(), k = src.width / Math.max(1, sr.width);
  const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height;
  const g = cv.getContext('2d');
  g.fillStyle = cssVar('--scene') || '#e1e6e9'; g.fillRect(0, 0, cv.width, cv.height);
  g.drawImage(src, 0, 0); drawLabels(g, k);
  return cv.toDataURL('image/png');
}
function startDraw() {
  if (draw.on) return;
  grabEnd(); draw.on = true; stage.classList.add('drawing3d');
  if (!state.layers.trazos) { state.layers.trazos = true; applyLayers(); renderCapas(); }
  const h = $('#hint'); draw.hint = h.textContent; h.hidden = false;
  h.textContent = COARSE ? 'Apple Pencil: dibuja · Dedos: girar y zoom · «Dedo»: dibujar con el dedo · Los trazos se quedan al girar'
    : 'Clic: dibuja · Rueda presionada: girar · Clic der.: mover · Rueda: zoom · Los trazos se quedan al girar';
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.ROTATE, RIGHT: THREE.MOUSE.PAN };
  tip.hidden = true; setHover(null); renderer.domElement.style.cursor = '';
  syncDrawBar(); markDirty();
}
function endDraw() {
  if (!draw.on) return;
  if (draw.cur) strokeEnd();
  eraseEnd();
  draw.on = false; stage.classList.remove('drawing3d');
  const h = $('#hint'); h.textContent = draw.hint; h.hidden = !!state.sel;
  controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.PAN };
  syncDrawBar(); markDirty();
}
function drawDown(ev) {
  const touch = ev.pointerType === 'touch';
  if (touch && !draw.finger) return;                                    // con los dedos se gira y se hace zoom
  if (touch) {
    ev.stopPropagation();                                               // en modo «Dedo» OrbitControls no recibe dedos
    if (touchPts.size > 1) { strokeCancel(); eraseEnd(); return; }      // segundo dedo: zoom y desplazamiento
  }
  if (draw.cur || draw.erase) return;
  if (ev.pointerType === 'mouse' && ev.button !== 0) return;
  ev.preventDefault(); ev.stopPropagation();
  try { stage.setPointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
  stopInertia();
  if (draw.tool === 'erase') { draw.erase = { id: ev.pointerId, del: [] }; eraseAt(ev.clientX, ev.clientY); }
  else strokeStart(ev);
}
const coalesced = ev => { const a = ev.getCoalescedEvents ? ev.getCoalescedEvents() : []; return a.length ? a : [ev]; };
function drawMove(ev) {
  const e = draw.erase;
  if (e && ev.pointerId === e.id) { ev.preventDefault(); ev.stopPropagation(); for (const c of coalesced(ev)) eraseAt(c.clientX, c.clientY); return; }
  const s = draw.cur; if (!s || ev.pointerId !== s.id) return;
  ev.preventDefault(); ev.stopPropagation();
  for (const c of coalesced(ev)) {
    if (!draw.cur) break;
    if (Math.hypot(c.clientX - s.last[0], c.clientY - s.last[1]) < 2) continue;
    s.last = [c.clientX, c.clientY]; strokeAdd(c.clientX, c.clientY);
  }
}
function drawUp(ev) {
  ev.stopPropagation();
  try { stage.releasePointerCapture(ev.pointerId); } catch (e) { /* sin captura */ }
  if (draw.erase && ev.pointerId === draw.erase.id) eraseEnd(); else strokeEnd();
}
$('#draw-start').addEventListener('click', startDraw);
$('#draw-bar').addEventListener('click', ev => {
  const b = ev.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.dtool) draw.tool = b.dataset.dtool;
  else if (b.dataset.dcolor) { draw.color = b.dataset.dcolor; draw.tool = 'pen'; }
  else if (b.dataset.dsize) draw.size = +b.dataset.dsize;
  else if (b.id === 'draw-finger') draw.finger = !draw.finger;
  else if (b.dataset.dact) { drawAct(b.dataset.dact, b); return; }
  syncDrawBar();
});
document.addEventListener('keydown', ev => {
  if (!draw.on || !lb.hidden) return;
  if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') { ev.preventDefault(); drawAct(ev.shiftKey ? 'redo' : 'undo'); }
  else if (ev.key === 'Escape') endDraw();
});

/* ---------- reparto de eventos de puntero en la escena (fase de captura, antes que OrbitControls) ---------- */
const UI_SEL = '.draw-bar, .draw-fab, .legend, .insp, .clipbar, .hint, button, summary, a, input, select, label';
stage.addEventListener('pointerdown', ev => {
  if (ev.pointerType === 'touch') touchDown(ev);
  if (ev.target.closest(UI_SEL)) return;
  if (draw.on) drawDown(ev); else grabDown(ev);
}, true);
stage.addEventListener('pointermove', ev => {
  if (ev.pointerType === 'touch') touchMove(ev);
  if (draw.cur || draw.erase) drawMove(ev);
  else if (grab) grabMove(ev);
}, true);
function routeUp(ev) {
  if (ev.pointerType === 'touch') touchUp(ev);
  if ((draw.cur && ev.pointerId === draw.cur.id) || (draw.erase && ev.pointerId === draw.erase.id)) drawUp(ev);
  else if (grab && ev.pointerId === grab.pid) { if (ev.type === 'pointercancel') grabEnd(); else grabUp(ev); }
}
stage.addEventListener('pointerup', routeUp, true);
stage.addEventListener('pointercancel', routeUp, true);

/* =====================================================================
   8. Tema, tamaño y bucle de render
   ===================================================================== */
function applyTheme() {
  scene.background = new THREE.Color(cssVar('--scene') || '#e1e6e9');
  groundMat.color.set(cssVar('--ground') || '#d3d9d6');
  paintGround(groundMat.color, scene.background);
  edgeMat.color.set(cssVar('--edge') || '#1b2329');
  markDirty();
}
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
function resize() {
  const r = stage.getBoundingClientRect(); const w = Math.max(10, r.width), h = Math.max(10, r.height);
  renderer.setSize(w, h, false); labelRenderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); markDirty();
}
const ro = new ResizeObserver(resize); ro.observe(stage);
controls.addEventListener('change', markDirty);
let lastT = 0;
function loop(now) {
  requestAnimationFrame(loop);
  const dt = lastT ? Math.min(100, now - lastT) : 16; lastT = now;
  if (tween) {
    const t = Math.min(1, (now - tween.start) / tween.ms), e = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.t0, tween.t1, e);
    camera.fov = tween.f0 + (tween.f1 - tween.f0) * e; camera.updateProjectionMatrix();
    if (t >= 1) tween = null; dirty = true;
  }
  zoomStep(dt); pinchStep();
  processMove();
  if (controls.update()) dirty = true;
  if (dirty) {
    const dist = camera.position.distanceTo(controls.target);
    updateLabels();
    const nr = Math.min(1, Math.max(0.05, dist / 600)), fr = dist + 1400;
    if (Math.abs(camera.near - nr) > 1e-3 || Math.abs(camera.far - fr) > 1) { camera.near = nr; camera.far = fr; camera.updateProjectionMatrix(); }
    renderer.render(scene, camera); labelRenderer.render(scene, camera); dirty = false;
  }
}

/* ---------- arranque ---------- */
applyTheme();
if (COARSE) $('#hint').textContent = '1 dedo: girar · 2 dedos: zoom y mover · Toque: seleccionar · Mantén presionada una grúa o su cable y arrastra';
$('#draw-finger').hidden = !(navigator.maxTouchPoints > 0);
if (COARSE) $('#lb-note').textContent = 'Para guardarla: mantenla presionada y elige guardar o compartir';
syncDrawBar();
resize();
{ const [p0, t0] = VIEWS.iso(); camera.position.copy(p0); controls.target.copy(t0); }
if (stage.clientHeight < 700 || stage.clientWidth < 900) $('#legend').open = false;   // iPad vertical y pantallas medianas: simbología cerrada
renderNave(); renderElementos(); renderPlanos(); renderCapas();
setEnv('transp'); applyLayers();
$('#loading').remove();
requestAnimationFrame(loop);
window.__visor = { N, EL, state, select, focusEl, setView, setEnv, setCut, openSheet, camera, controls, cranes, jibs, scene, renderer, zoomBy, setCraneVal, draw, TRZ, startDraw, endDraw, snapshot, pick, hitsAt, firstHit };
}
