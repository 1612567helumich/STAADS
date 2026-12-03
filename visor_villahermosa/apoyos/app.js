import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

/* Visor Conexiones Villahermosa Apoyos: apoyos del piso elevado y sus contravientos (datos: tools/build_apoyos.py). */
const D = JSON.parse(document.getElementById('datos').textContent);
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 2) => Number(v).toLocaleString('es-MX', { minimumFractionDigits: d, maximumFractionDigits: d });
const pct = v => `${Math.round(v)}%`;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = (x, y, z) => new THREE.Vector3((x - D.cx) / 100, y / 100, (z - D.cz) / 100);   // cm STAAD -> m, centrado
const byTop = new Map(D.apoyos.map(a => [a.top, a]));
const nodePos = n => { const a = byTop.get(n > 1000 ? n - 1000 : n); return S(a.x, n > 1000 ? a.yb : 0, a.z); };
const ejeColor = new Map(D.ejes.map(e => [e.n, e.color]));
const zBy = new Map(D.filas.map(f => [f.n, f.z])), xBy = new Map(D.ejes.map(e => [e.n, e.x]));

const tuboTxt = D.tubo.charAt(0).toLowerCase() + D.tubo.slice(1);
$('#sub').textContent = `Piso elevado SAYER · STAAD ${D.std.replace(/\.STD$/i, '')} · ${D.apoyos.length} apoyos y ${D.contra.length} contravientos de ${tuboTxt}`;

/* ---------- escena ---------- */
const stage = $('#stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
stage.prepend(renderer.domElement);
const labelR = new CSS2DRenderer();
labelR.domElement.className = 'labels';
stage.appendChild(labelR.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 900);
const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.12, screenSpacePanning: true, minDistance: 0.35, maxDistance: 400, maxPolarAngle: Math.PI * 0.62 });
scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa0a6, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 2.1); sun.position.set(-5, 9, 7); scene.add(sun);
const fill = new THREE.DirectionalLight(0xffffff, 0.7); fill.position.set(6, 4, -6); scene.add(fill);

const G = { apoyos: new THREE.Group(), contra: new THREE.Group(), nudos: new THREE.Group(), firme: new THREE.Group(), cuerdas: new THREE.Group(), ejes: new THREE.Group() };
Object.values(G).forEach(g => scene.add(g));
const M = {
  placa: new THREE.MeshStandardMaterial({ color: 0x8796a3, roughness: 0.45, metalness: 0.35 }),
  contra: new THREE.MeshStandardMaterial({ color: 0x2f6fb0, roughness: 0.4, metalness: 0.3 }),
  nudo: new THREE.MeshStandardMaterial({ color: 0x0d2a4d, roughness: 0.35, metalness: 0.2 }),
  cuerda: new THREE.MeshStandardMaterial({ color: 0x9aa6af, roughness: 0.6, metalness: 0.25 }),
  firme: new THREE.MeshStandardMaterial({ color: 0xbab4a9, roughness: 0.95, metalness: 0, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }),
  sel: new THREE.MeshStandardMaterial({ color: 0xc2187a, roughness: 0.4, metalness: 0.1, emissive: 0x5c0b3a, emissiveIntensity: 0.5 }),
};
const ejeMat = new Map(D.ejes.map(e => [e.n, new THREE.MeshStandardMaterial({ color: new THREE.Color(e.color), roughness: 0.5, metalness: 0.08 })]));
const cabMat = new Map(D.ejes.map(e => [e.n, new THREE.MeshStandardMaterial({ color: new THREE.Color(e.color).lerp(new THREE.Color(0x8796a3), 0.3), roughness: 0.45, metalness: 0.2 })]));
const edgeMat = new THREE.LineBasicMaterial({ color: 0x97a5ae });
const axisMat = new THREE.LineDashedMaterial({ color: 0x97a5ae, dashSize: 0.14, gapSize: 0.08 });

/* ---------- piezas ---------- */
const UP = new THREE.Vector3(0, 1, 0), ZAX = new THREE.Vector3(0, 0, 1);
const tubeGeo = new THREE.CylinderGeometry(0.024, 0.024, 1, 20, 1);          // tubo Ø48 mm (OD 4.8 cm del STAAD)
const nudoGeo = new THREE.SphereGeometry(0.019, 18, 12);
const CUERDA = 4.13, PB = { b: 20, t: 0.64 }, PC = { b: 22.4, t: 0.476 };      // cm: cuerda 41.3, placa base 200×6.4, placa de cabeza 224×4.76
const pbGeo = new THREE.BoxGeometry(PB.b / 100, PB.t / 100, PB.b / 100), pcGeo = new THREE.BoxGeometry(PC.b / 100, PC.t / 100, PC.b / 100);
const cuerdaGeo = new THREE.BoxGeometry(CUERDA / 100, CUERDA / 100, 1);
function tube(a, b, mat) {
  const d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const m = new THREE.Mesh(tubeGeo, mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.divideScalar(L));
  m.scale.set(1, L, 1);
  return m;
}
const items = [];
function addMesh(it, m, group) { m.userData.it = it; m.userData.base = m.material; it.meshes.push(m); group.add(m); }
const yCab = -CUERDA / 2;                                                       // cara inferior de la cuerda (cm)
for (const a of D.apoyos) {
  const it = { kind: 'apoyo', a, meshes: [], center: S(a.x, a.yb / 2, a.z), segs: [[S(a.x, a.yb, a.z), S(a.x, 0, a.z)]] };
  const pb = new THREE.Mesh(pbGeo, M.placa); pb.position.copy(S(a.x, a.yb + PB.t / 2, a.z));
  const pc = new THREE.Mesh(pcGeo, cabMat.get(a.eje)); pc.position.copy(S(a.x, yCab - PC.t / 2, a.z));
  addMesh(it, tube(S(a.x, a.yb + PB.t, a.z), S(a.x, yCab - PC.t, a.z), ejeMat.get(a.eje)), G.apoyos);
  addMesh(it, pb, G.apoyos); addMesh(it, pc, G.apoyos);
  items.push(it); a.it = it;
}
for (const c of D.contra) {
  const pc = S(...c.c);
  const it = { kind: 'contra', c, meshes: [], center: pc, segs: c.barras.map(b => [nodePos(b.de), pc]) };
  for (const [p] of it.segs) addMesh(it, tube(p, pc, M.contra), G.contra);
  const n = new THREE.Mesh(nudoGeo, M.nudo); n.position.copy(pc); addMesh(it, n, G.nudos);
  items.push(it); c.it = it;
  c.r = Math.max(0, ...c.barras.map(b => b.r || 0)); c.rb = c.barras.find(b => (b.r || 0) === c.r);
}
for (const [x1, y1, z1, x2, y2, z2] of D.cuerdas) {
  const a = S(x1, y1, z1), b = S(x2, y2, z2), d = new THREE.Vector3().subVectors(b, a), L = d.length();
  const m = new THREE.Mesh(cuerdaGeo, M.cuerda);
  m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(ZAX, d.divideScalar(L)); m.scale.set(1, 1, L);
  G.cuerdas.add(m);
}

/* firme de 20 cm: su cara pasa por las bases (recta por mínimos cuadrados de los 9 ejes) */
const mx = D.ejes.reduce((s, e) => s + e.x, 0) / D.ejes.length, my = D.ejes.reduce((s, e) => s + e.yb, 0) / D.ejes.length;
const B = D.ejes.reduce((s, e) => s + (e.x - mx) * (e.yb - my), 0) / D.ejes.reduce((s, e) => s + (e.x - mx) ** 2, 0);
const yFirme = x => my + B * (x - mx);
const X0 = Math.min(...D.cuerdas.flatMap(c => [c[0], c[3]])) - 25, X1 = Math.max(...D.cuerdas.flatMap(c => [c[0], c[3]])) + 25;
const Z0 = Math.min(...D.cuerdas.flatMap(c => [c[2], c[5]])) - 25, Z1 = Math.max(...D.cuerdas.flatMap(c => [c[2], c[5]])) + 25;
{
  const P = (x, y) => new THREE.Vector2((x - D.cx) / 100, y / 100);
  const geo = new THREE.ExtrudeGeometry(new THREE.Shape([P(X0, yFirme(X0)), P(X1, yFirme(X1)), P(X1, yFirme(X1) - 20), P(X0, yFirme(X0) - 20)]), { depth: (Z1 - Z0) / 100, bevelEnabled: false });
  const slab = new THREE.Mesh(geo, M.firme), edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo), edgeMat);
  slab.position.z = edges.position.z = (Z0 - D.cz) / 100;
  G.firme.add(slab, edges);
}
const labels = [], ejeLab = [], filaLab = [];
function label(html, pos, list) { const el = document.createElement('div'); el.className = 'ax'; el.innerHTML = html; const o = new CSS2DObject(el); o.position.copy(pos); G.ejes.add(o); labels.push(o); list.push(o); }
function axisLine(a, b) { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), axisMat); l.computeLineDistances(); G.ejes.add(l); }
for (const e of D.ejes) {
  axisLine(S(e.x, yFirme(e.x) + 0.2, Z0 + 6), S(e.x, yFirme(e.x) + 0.2, Z1 - 6));
  label(`<span class="bubble">${e.n}</span><small>${nf(e.h)}</small>`, S(e.x, 0, Z0 - 45), ejeLab);
}
for (const f of D.filas) {
  axisLine(S(X0 + 6, yFirme(X0 + 6) + 0.2, f.z), S(X1 - 6, yFirme(X1 - 6) + 0.2, f.z));
  label(`<span class="bubble">${esc(f.n)}</span>`, S(X0 - 50, 0, f.z), filaLab);
}

/* ---------- capas ---------- */
const LAYERS = [
  ['apoyos', 'Apoyos: tubo y placas', true, D.apoyos.length],
  ['contra', 'Contravientos', true, D.contra.length],
  ['nudos', 'Nudos de cruce', true, D.contra.length],
  ['firme', 'Firme de concreto 20 cm', true, ''],
  ['cuerdas', 'Largueros y orillas del piso', false, D.cuerdas.length],
  ['ejes', 'Ejes y alturas', true, ''],
];
let saved = {};
try { saved = JSON.parse(localStorage.getItem('conexiones-villahermosa-apoyos-capas') || '{}'); } catch (e) { saved = {}; }
function setLayer(k, on) {
  G[k].visible = on;
  saved[k] = on;
  try { localStorage.setItem('conexiones-villahermosa-apoyos-capas', JSON.stringify(saved)); } catch (e) { /* sin almacenamiento */ }
  if (selected && !visibleItem(selected)) select(null);
  dirty = true;
}
$('#layers').innerHTML = LAYERS.map(([k, n, def, cnt]) => `<label><input type="checkbox" data-layer="${k}" ${(saved[k] ?? def) ? 'checked' : ''}>${esc(n)}<small>${cnt}</small></label>`).join('');
$('#layers').addEventListener('change', e => { const k = e.target.dataset.layer; if (k) setLayer(k, e.target.checked); });

/* ---------- simbología ---------- */
$('#legendList').innerHTML = `<li class="h">Altura del apoyo por eje, cm</li><li class="w"><div class="hs">${D.ejes.map(e => `<span><i style="background:${e.color}">${e.n}</i>${nf(e.h)}</span>`).join('')}</div></li>`
  + `<li><span class="sw ln" style="background:var(--brace)"></span>Contraviento</li><li><span class="sw dot nudo"></span>Nudo de cruce</li><li><span class="sw" style="background:#8796a3"></span>Placas</li>`;
if (stage.clientHeight < 560 || stage.clientWidth < 700 || matchMedia('(pointer: coarse)').matches) $('#legend').open = false;

/* ---------- selección y datos de cada pieza ---------- */
const tip = $('#tip');
let selected = null, hoverIt = null, dirty = true;
const visibleItem = it => it.kind === 'apoyo' ? G.apoyos.visible : G.contra.visible;
function tipHtml(it) {
  if (it.kind === 'apoyo') {
    const a = it.a;
    return `<b>Apoyo ${esc(a.id)}</b><div class="sub">Eje ${a.eje} · fila ${esc(a.fila)}</div><dl class="kv">`
      + `<dt>Altura</dt><dd>${nf(a.h)} cm</dd><dt>Nudos</dt><dd>${a.top} tope · ${a.base} base</dd><dt>Barra</dt><dd>${a.bar} · ${esc(D.tubo)}</dd>`
      + (a.r != null ? `<dt>Relación</dt><dd>${nf(a.r, 3)} · comb. ${a.lc}</dd>` : '')
      + (a.dx != null ? `<dt>Distorsión ×${D.factor}</dt><dd>X ${pct(a.dx)} · Z ${pct(a.dz)} de ${D.lim}</dd>` : '') + '</dl>';
  }
  const c = it.c, b = c.barras;
  return `<b>Contraviento ${esc(c.nombre)}</b><div class="sub">Sentido ${c.sentido} · entre los apoyos ${esc(c.p)} y ${esc(c.q)}</div><dl class="kv">`
    + `<dt>Barras</dt><dd>${b[0].id} a ${b[b.length - 1].id}</dd><dt>Nudo de cruce</dt><dd>${c.nudo}</dd>`
    + `<dt>Diagonales</dt><dd>${nf(c.diag[0], 1)} y ${nf(c.diag[1], 1)} cm</dd><dt>Perfil</dt><dd>${esc(D.tubo)}</dd>`
    + (c.rb ? `<dt>Relación</dt><dd>${nf(c.r, 3)} · barra ${c.rb.id}, comb. ${c.rb.lc}</dd>` : '') + '<dt>Extremos</dt><dd>articulados (MY MZ)</dd></dl>';
}
function placeTip(it, x, y) {                     // x, y relativos al escenario
  tip.innerHTML = tipHtml(it); tip.hidden = false;
  const W = stage.clientWidth, H = stage.clientHeight, w = tip.offsetWidth, h = tip.offsetHeight;
  let l = x + 16, t = y + 16;
  if (l + w > W - 6) l = x - w - 16;
  if (t + h > H - 6) t = y - h - 16;
  tip.style.left = `${Math.max(6, Math.min(l, W - w - 6))}px`; tip.style.top = `${Math.max(6, Math.min(t, H - h - 6))}px`;
}
function screenOf(v) { const p = v.clone().project(camera); return [(p.x + 1) / 2 * stage.clientWidth, (1 - p.y) / 2 * stage.clientHeight, p.z]; }
function placePinned() {
  if (!selected || hoverIt) return;
  const [x, y, z] = screenOf(selected.center);
  if (z > 1 || x < -40 || y < -40 || x > stage.clientWidth + 40 || y > stage.clientHeight + 40) { tip.hidden = true; return; }
  placeTip(selected, x, y);
}
function paint(it, on) { for (const m of it.meshes) m.material = on ? M.sel : m.userData.base; }
function select(it, { fly = false } = {}) {
  if (selected) paint(selected, false);
  selected = it || null;
  if (selected) paint(selected, true); else tip.hidden = true;
  $$('[data-i]').forEach(el => el.classList.toggle('on', !!selected && selected.kind === 'contra' && D.contra[+el.dataset.i] === selected.c));
  $$('[data-a]').forEach(el => el.classList.toggle('on', !!selected && selected.kind === 'apoyo' && D.apoyos[+el.dataset.a] === selected.a));
  if (selected && fly) flyToItem(selected);
  dirty = true;
}
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function distSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2)) : 0;
  return Math.hypot(a[0] + t * dx - px, a[1] + t * dy - py);
}
function pick(cx, cy, tol) {                     // rayo sobre las piezas; si no pega, la más cercana en pantalla (tubos delgados)
  const r = renderer.domElement.getBoundingClientRect(), x = cx - r.left, y = cy - r.top;
  ndc.set(x / r.width * 2 - 1, -(y / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const vis = items.filter(visibleItem);
  const hit = ray.intersectObjects(vis.flatMap(it => it.meshes).filter(m => m.parent.visible), false)[0];
  if (hit) return hit.object.userData.it;
  let best = null, bd = tol;
  for (const it of vis) for (const [a, b] of it.segs) {
    const A = screenOf(a), Bs = screenOf(b);
    if (A[2] > 1 || Bs[2] > 1) continue;
    const d = distSeg(x, y, A, Bs);
    if (d < bd) { bd = d; best = it; }
  }
  return best;
}
const cv = renderer.domElement;
let down = null, nDown = 0, multi = false;
cv.addEventListener('pointerdown', e => { const h = $('.hint'); if (h) h.remove(); nDown++; if (nDown > 1) multi = true; down = { x: e.clientX, y: e.clientY, t: performance.now() }; });
function endPointer(e, cancel) {
  nDown = Math.max(0, nDown - 1);
  const tap = !cancel && !multi && down && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 7 && performance.now() - down.t < 600;
  if (nDown === 0) { multi = false; down = null; }
  if (!tap) return;
  const it = pick(e.clientX, e.clientY, e.pointerType === 'mouse' ? 8 : 22);
  hoverIt = null;
  select(it === selected ? null : it);
}
cv.addEventListener('pointerup', e => endPointer(e, false));
cv.addEventListener('pointercancel', e => endPointer(e, true));
cv.addEventListener('pointermove', e => {
  if (e.pointerType !== 'mouse' || e.buttons) return;
  const it = pick(e.clientX, e.clientY, 8), r = stage.getBoundingClientRect();
  cv.style.cursor = it ? 'pointer' : '';
  hoverIt = it;
  if (it) placeTip(it, e.clientX - r.left, e.clientY - r.top);
  else if (selected) placePinned(); else tip.hidden = true;
});
cv.addEventListener('pointerleave', () => { hoverIt = null; if (selected) placePinned(); else tip.hidden = true; });
window.addEventListener('keydown', e => { if (e.key === 'Escape') select(null); });

/* ---------- cámara y vistas ---------- */
let tw = null;
function flyTo(pos, target, fov, done) {
  if (reduceMotion) { camera.position.copy(pos); controls.target.copy(target); camera.fov = fov; camera.updateProjectionMatrix(); controls.update(); dirty = true; if (done) done(); return; }
  tw = { t0: performance.now(), ms: 700, p0: camera.position.clone(), q0: controls.target.clone(), f0: camera.fov, p1: pos, q1: target, f1: fov, done };
}
function stepTween(now) {
  const k = Math.min(1, (now - tw.t0) / tw.ms), e = k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2;
  camera.position.lerpVectors(tw.p0, tw.p1, e); controls.target.lerpVectors(tw.q0, tw.q1, e);
  camera.fov = tw.f0 + (tw.f1 - tw.f0) * e; camera.updateProjectionMatrix();
  if (k >= 1) { const d = tw.done; tw = null; if (d) d(); }
}
const BOX = [];
for (const x of [X0 - 75, X1]) for (const z of [Z0 - 75, Z1]) for (const y of [yFirme(x) - 20, 6]) BOX.push(S(x, y, z));
function fitPose(dir, fov, margin = 0.9) {               // distancia para que toda la caja quepa con esa dirección y ese ángulo
  dir = dir.clone().normalize();
  const c = BOX.reduce((s, p) => s.add(p), new THREE.Vector3()).divideScalar(BOX.length);
  const right = new THREE.Vector3().crossVectors(Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, -1) : UP, dir).normalize();
  const up = new THREE.Vector3().crossVectors(dir, right).normalize();
  const lg = $('#legend'), b = Math.min(0.3, ((lg ? lg.offsetHeight : 0) + 18) / (stage.clientHeight || 1)), t = 0.04;   // la simbología abajo no tapa el modelo
  const tan = Math.tan(THREE.MathUtils.degToRad(fov / 2)), tV = tan * (1 - b - t), tH = tan * camera.aspect * margin;
  let d = 0;
  for (const p of BOX) { const v = p.clone().sub(c), z = v.dot(dir); d = Math.max(d, z + Math.abs(v.dot(right)) / tH, z + Math.abs(v.dot(up)) / tV); }
  const sh = (b - t) * d * tan, tgt = c.clone().addScaledVector(up, -sh);
  return [tgt.clone().addScaledVector(dir, d), tgt, fov];
}
const VIEWS = {                                          // planta y elevaciones casi sin perspectiva (ángulo de 5°)
  iso: () => fitPose(new THREE.Vector3(-0.78, 0.66, 1), 32),
  plan: () => fitPose(new THREE.Vector3(0, 1, 0.0005), 5),
  front: () => fitPose(new THREE.Vector3(0, 0.05, 1), 5),
  side: () => fitPose(new THREE.Vector3(-1, 0.05, 0), 5),
};
function setView(v, instant = false) {
  const [p, t, f] = VIEWS[v]();
  if (instant) { camera.position.copy(p); controls.target.copy(t); camera.fov = f; camera.updateProjectionMatrix(); controls.update(); dirty = true; }
  else flyTo(p, t.clone(), f);
  $$('#views button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === v)));
}
$('#views').addEventListener('click', e => { const b = e.target.closest('button[data-view]'); if (b) setView(b.dataset.view); });
function flyToItem(it) {
  const t = it.center.clone(), cur = camera.position.clone().sub(controls.target);
  const sx = Math.sign(cur.x) || -1, sz = Math.sign(cur.z) || 1;
  const dir = it.kind === 'contra'
    ? (it.c.sentido === 'Z' ? new THREE.Vector3(sx, 0.45, 0.35 * sz) : new THREE.Vector3(0.35 * sx, 0.45, sz))
    : new THREE.Vector3(sx * 0.7, 0.6, sz * 0.7);
  flyTo(t.clone().addScaledVector(dir.normalize(), it.kind === 'contra' ? 2.7 : 2.1), t, 32);
  $$('#views button').forEach(b => b.setAttribute('aria-pressed', 'false'));
  if (window.innerWidth <= 860) stage.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
}

/* ---------- panel: arreglo, resultados, croquis y lista ---------- */
function barRow(label, v, cls, frac) {
  const b = frac >= 1 ? 'over' : frac >= 0.8 ? 'hi' : '';
  return `<span>${label}</span><span class="v ${cls}">${v}</span><div class="bar ${b}"><i style="width:${Math.min(100, frac * 100).toFixed(0)}%"></i></div>`;
}
function planSvg() {
  const xs = D.ejes.map(e => e.x), zs = D.filas.map(f => f.z);
  const x0 = Math.min(...xs) - 130, x1 = Math.max(...xs) + 70, z0 = Math.min(...zs) - 190, z1 = Math.max(...zs) + 70;
  const g = [];
  for (const e of D.ejes) g.push(`<line class="gl" x1="${e.x}" y1="${z0 + 150}" x2="${e.x}" y2="${z1 - 20}"/><g class="bub"><circle cx="${e.x}" cy="${z0 + 100}" r="30"/><text x="${e.x}" y="${z0 + 100}">${e.n}</text></g><text class="hgt" x="${e.x}" y="${z0 + 40}">${nf(e.h)}</text>`);
  for (const f of D.filas) g.push(`<line class="gl" x1="${x0 + 90}" y1="${f.z}" x2="${x1 - 20}" y2="${f.z}"/><g class="bub"><circle cx="${x0 + 45}" cy="${f.z}" r="30"/><text x="${x0 + 45}" y="${f.z}">${esc(f.n)}</text></g>`);
  D.contra.forEach((c, i) => {
    let L;
    if (c.sentido === 'Z') { const x = xBy.get(+c.p.slice(1)), za = zBy.get(c.p[0]) + 24, zb = zBy.get(c.q[0]) - 24; L = [[x - 17, za, x + 17, zb], [x + 17, za, x - 17, zb], [x, za, x, zb]]; }
    else { const z = zBy.get(c.p[0]), xa = xBy.get(+c.p.slice(1)) + 24, xb = xBy.get(+c.q.slice(1)) - 24; L = [[xa, z - 17, xb, z + 17], [xa, z + 17, xb, z - 17], [xa, z, xb, z]]; }
    g.push(`<g class="br" data-i="${i}" role="button" aria-label="Contraviento ${esc(c.nombre)}">${L.map((l, k) => `<line ${k === 2 ? 'class="hit" ' : ''}x1="${l[0]}" y1="${l[1]}" x2="${l[2]}" y2="${l[3]}"/>`).join('')}</g>`);
  });
  D.apoyos.forEach((a, i) => g.push(`<rect class="sq" data-a="${i}" x="${a.x - 15}" y="${a.z - 15}" width="30" height="30" fill="${ejeColor.get(a.eje)}"><title>Apoyo ${esc(a.id)} · ${nf(a.h)} cm</title></rect>`));
  return `<svg viewBox="${x0} ${z0} ${x1 - x0} ${z1 - z0}" role="img" aria-label="Croquis en planta de apoyos y contravientos">${g.join('')}</svg>`;
}
function renderPanel() {
  const R = D.res || {}, nZ = D.contra.filter(c => c.sentido === 'Z').length, nX = D.contra.length - nZ;
  const lim = v => v >= 100 ? 'crit' : 'ok';
  const res = R.dx ? `<div class="card"><h2>Resultados ANL ${esc(D.rev)}</h2><div class="res">`
    + barRow(`Distorsión ×${D.factor} en X`, `${pct(R.dx.v)} · ${esc(R.dx.apoyo)}`, lim(R.dx.v), R.dx.v / 100)
    + barRow(`Distorsión ×${D.factor} en Z`, `${pct(R.dz.v)} · ${esc(R.dz.apoyo)}`, lim(R.dz.v), R.dz.v / 100)
    + barRow('Apoyos (AISC)', `${nf(R.apoyos.r, 2)} · ${R.apoyos.bar}`, lim(R.apoyos.r * 100), R.apoyos.r)
    + barRow('Contravientos (AISC)', `${nf(R.contra.r, 2)} · ${R.contra.bar}`, lim(R.contra.r * 100), R.contra.r)
    + (R.largueros && R.largueros.length ? `<span>Largueros arriba de 1.0</span><span class="v crit">${R.largueros.map(l => l.bar).join(', ')} · ${nf(Math.max(...R.largueros.map(l => l.r)), 2)}</span>` : '')
    + `</div><p class="note">Distorsión: desplazamiento del tope entre la altura del apoyo, ×${D.factor}, contra ${D.lim}; combinaciones 12 a 19 (CM + CVR ± sismo).</p></div>` : '';
  const grupo = s => D.contra.map((c, i) => c.sentido !== s ? '' : `<button type="button" class="bi" data-i="${i}"><b>${esc(c.nombre)}</b><span>${c.barras[0].id}–${c.barras[c.barras.length - 1].id}${c.rb ? ` · ${nf(c.r, 2)}` : ''}</span></button>`).join('');
  $('#panel-contra').innerHTML = `<div class="card"><h2>${D.contra.length} contravientos · ${esc(D.rev)}</h2><p class="small">Del mismo tubo de los apoyos (${esc(tuboTxt)}), con nudo en el cruce y articulados (MY MZ) en sus extremos. ${nZ} en sentido Z y ${nX} en sentido X.</p></div>`
    + res + `<div class="plan">${planSvg()}</div>`
    + `<h3>Sentido Z · en el plano del eje</h3><div class="blist">${grupo('Z')}</div><h3>Sentido X · en el plano de la fila</h3><div class="blist">${grupo('X')}</div>`;
}
renderPanel();
$('#panel-contra').addEventListener('click', e => {
  const b = e.target.closest('[data-i]'), a = e.target.closest('[data-a]');
  if (b) { const c = D.contra[+b.dataset.i]; if (!G.contra.visible) { G.contra.visible = true; $('[data-layer="contra"]').checked = true; } select(c.it, { fly: true }); }
  else if (a) { const ap = D.apoyos[+a.dataset.a]; if (!G.apoyos.visible) { G.apoyos.visible = true; $('[data-layer="apoyos"]').checked = true; } select(ap.it, { fly: true }); }
});
$('.tabs').addEventListener('click', e => {
  const b = e.target.closest('[data-tab]'); if (!b) return;
  $$('.tabs [data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
  $('#panel-contra').hidden = b.dataset.tab !== 'contra'; $('#panel-capas').hidden = b.dataset.tab !== 'capas';
});

/* ---------- tema, tamaño y dibujo ---------- */
function applyTheme() {
  const cs = getComputedStyle(document.documentElement), v = n => cs.getPropertyValue(n).trim();
  const bg = new THREE.Color(v('--scene') || '#e1e6e9'), dark = bg.getHSL({}).l < 0.3;
  renderer.setClearColor(bg);
  M.contra.color.set(v('--brace') || '#2f6fb0'); M.sel.color.set(v('--sel') || '#c2187a');
  M.nudo.color.set(dark ? 0xe8f0ff : 0x0d2a4d); M.firme.color.set(dark ? 0x55575b : 0xbab4a9);
  edgeMat.color.set(v('--line-strong') || '#97a5ae'); axisMat.color.set(v('--line-strong') || '#97a5ae');
  dirty = true;
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
applyTheme();
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h); labelR.setSize(w, h);
  camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true;
}
/* burbujas del tamaño que quepa entre ejes y filas vecinos; alturas solo si hay espacio (teléfono) */
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
let bsPrev = 0, altPrev = null;
let elevPrev = null;
function separacion(list) {
  let d = Infinity, alt = true;
  for (let i = 1; i < list.length; i++) {
    if (!list[i].visible) continue;
    list[i - 1].getWorldPosition(_a).project(camera); list[i].getWorldPosition(_b).project(camera);
    const x = Math.abs(_a.x - _b.x) * stage.clientWidth / 2, y = Math.abs(_a.y - _b.y) * stage.clientHeight / 2;
    d = Math.min(d, Math.hypot(x, y));
    if (x < 32 && y < 13) alt = false;      // las alturas (≈ 38 × 13 px) de dos ejes vecinos se enciman
  }
  return [d, alt];
}
function ajustaEtiquetas(v) {
  const [dE, alt] = separacion(ejeLab), [dF] = separacion(filaLab);
  const bs = Math.round(Math.max(16, Math.min(26, Math.min(dE, dF) - 3)));
  const elev = Math.abs(v.y) < 0.3;          // de canto: las burbujas van arriba del piso, no sobre los apoyos
  if (bs !== bsPrev) { labelR.domElement.style.setProperty('--bs', bs + 'px'); bsPrev = bs; }
  if (alt !== altPrev) { labelR.domElement.classList.toggle('sin-alturas', !alt); altPrev = alt; }
  if (elev !== elevPrev) { labelR.domElement.classList.toggle('elev', elev); elevPrev = elev; }
}
const ro = new ResizeObserver(resize); ro.observe(stage);
resize();
for (const [k, , def] of LAYERS) setLayer(k, saved[k] ?? def);
setView('iso', true);
controls.addEventListener('change', () => { dirty = true; });
renderer.setAnimationLoop(now => {
  if (tw) stepTween(now);
  const moved = controls.update();
  if (moved || dirty || tw) {
    const v = camera.position.clone().sub(controls.target).normalize();
    for (const o of ejeLab) o.visible = G.ejes.visible && Math.abs(v.x) < 0.93;
    for (const o of filaLab) o.visible = G.ejes.visible && Math.abs(v.z) < 0.93;
    ajustaEtiquetas(v);
    renderer.render(scene, camera); labelR.render(scene, camera); dirty = false; placePinned();
  }
});
$('#loading').remove();
