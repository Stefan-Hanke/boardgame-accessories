import Module from "./manifold.js";
import { WASM, FONTS, MOTIFS } from "./assets.js";
import { createCore, DEFAULTS, stlBinary, WASHERS, flipForPrint, washerMass, washersOf, customWasherOk } from "./coin-core.js";
import { PRESETS, DEFAULT_PRESET } from "./presets.js";

// ---------------------------------------------------------------- Vorlagen (presets.js)
const clone = o => JSON.parse(JSON.stringify(o));
const UV0 = () => ({ src: null, zoom: 1, rot: 0, dx: 0, dy: 0 });
const MOTIF_ALIAS = { lancashire: "rose", birmingham: "fabrik", pittsburgh: "bohrturm" };   // alte Motivnamen
function normalize(c) {
  const d = clone(DEFAULTS), merge = (a, b) => { for (const k in b) { if (b[k] && typeof b[k] === "object" && !Array.isArray(b[k]) && a[k] && typeof a[k] === "object") merge(a[k], b[k]); else if (b[k] !== undefined) a[k] = b[k]; } return a; };
  const r = merge(d, c || {});
  r.uv = { avers: Object.assign(UV0(), c?.uv?.avers || {}), revers: Object.assign(UV0(), c?.uv?.revers || {}) };
  if (c && !c.edge && c.coin?.reed?.on === false) r.edge.mode = "plain";
  if (!Array.isArray(r.values) || !r.values.length) r.values = clone(DEFAULTS.values);
  for (const side of ["avers", "revers"]) if (MOTIF_ALIAS[r[side]?.motif]) r[side].motif = MOTIF_ALIAS[r[side].motif];
  if (!Array.isArray(r.washer.custom)) r.washer.custom = [];
  r.washer.custom = r.washer.custom.filter(c => c && typeof c === "object").map((c, i) => ({ key: c.key || "c" + i + Date.now().toString(36), name: "", od: 0, id: 0, t: 0, shop: "", url: "", art: "", auto: true, ...c }));
  return r;
}
const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } } };

let cfg = normalize(LS.get("mk.cfg") || PRESETS[DEFAULT_PRESET][1]);
let vi = Math.min(2, cfg.values.length - 1), core = null, last = null, presetSel = DEFAULT_PRESET;
const exp = { all: true };
const fonts = {};
const uvImg = { avers: null, revers: null };

// ---------------------------------------------------------------- Helfer
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const de = (n, d = 1) => Number(n).toFixed(d).replace(".", ",");
const slug = s => (s || "muenze").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "muenze";
const getP = (o, p) => p.split(".").reduce((a, k) => a?.[k], o);
const setP = (o, p, v) => { const ks = p.split("."), l = ks.pop(); ks.reduce((a, k) => a[k], o)[l] = v; };
const b64buf = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const status = t => { $("status").textContent = t; $("status").style.display = t ? "" : "none"; };
const dlP = (window.claude && typeof window.claude.use === "function") ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);

// ---------------------------------------------------------------- 3D-Ansicht
const view = $("view");
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.localClippingEnabled = true;
view.prepend(renderer.domElement);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 1, 2000);
const ctr = new THREE.OrbitControls(cam, renderer.domElement); ctr.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xfff3dd, 0x2a1e14, 0.55));
const key = new THREE.DirectionalLight(0xffffff, 0.7); key.position.set(40, 80, 50); scene.add(key);
const rimL = new THREE.DirectionalLight(0xffd9a8, 0.45); rimL.position.set(-60, -20, -40); scene.add(rimL);
const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const coin = new THREE.Group(), data = new THREE.Group(); data.rotation.x = -Math.PI / 2; coin.add(data); scene.add(coin);
let parts = null, lastD = 0, ex = 0, cut = false, flipT = 0, flipTo = 0, anim = null, camT = null, firstView = true;
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

function geom(m, colorFn) {
  const v = m.vert, f = m.tri, pos = new Float32Array(f.length * 3), col = new Float32Array(f.length * 3), c = new THREE.Color();
  for (let i = 0; i < f.length; i++) { const k = f[i] * 3; pos[i * 3] = v[k]; pos[i * 3 + 1] = v[k + 1]; pos[i * 3 + 2] = v[k + 2]; }
  for (let t = 0; t < f.length; t += 3) { c.set(colorFn((pos[t * 3 + 2] + pos[t * 3 + 5] + pos[t * 3 + 8]) / 3)); for (let j = 0; j < 3; j++) col.set([c.r, c.g, c.b], (t + j) * 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function meshGroup(g) {
  const a = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 45, specular: 0x3a3026 }), b = new THREE.MeshBasicMaterial({ color: 0xc8643a, side: THREE.BackSide });
  const o = new THREE.Group(); o.add(new THREE.Mesh(g, a), new THREE.Mesh(g, b)); o.userData.mats = [a, b]; return o;
}
function decalTex(side, pr) {
  const c = document.createElement("canvas"); c.width = 512; c.height = Math.max(64, Math.min(1024, Math.round(512 * pr.h / pr.w))); drawUV(c.getContext("2d"), c.width, c.height, side, pr, true);
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t;
}
function dispose() { if (!parts) return; data.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); data.clear(); }
function show(r) {
  dispose();
  const val = cfg.values[vi], metal = val.color, fz = r.coin.fieldZ + 0.02;
  const rim = meshGroup(geom(r.rim, () => metal)); rim.position.z = -r.coin.T / 2;
  const half = side => {
    const fc = cfg[side].mode === "print" ? cfg.colors.print : cfg.colors.field, o = meshGroup(geom(r[side], z => z > fz ? metal : fc));
    if (r[side + "Inlay"]) { const il = meshGroup(geom(r[side + "Inlay"], () => metal)); o.add(il); o.userData.mats.push(...il.userData.mats); }
    if (r[side].print) {
      const pr = r[side].print, m = new THREE.MeshBasicMaterial({ map: decalTex(side, pr), transparent: true });
      const sh = new THREE.Shape(pr.poly.map(([x, y]) => new THREE.Vector2(x, y)));
      for (const hp of pr.holes || []) sh.holes.push(new THREE.Path(hp.map(([x, y]) => new THREE.Vector2(x, y))));
      const sg = new THREE.ShapeGeometry(sh), pa = sg.attributes.position, uv = new Float32Array(pa.count * 2);
      for (let q = 0; q < pa.count; q++) { uv[q * 2] = (pa.getX(q) - pr.minx) / pr.w; uv[q * 2 + 1] = (pa.getY(q) - pr.miny) / pr.h; }
      sg.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
      const d = new THREE.Mesh(sg, m); d.position.z = r.coin.fieldZ + 0.02; o.add(d); o.userData.mats.push(m); o.userData.decal = d;
    }
    return o;
  };
  const av = half("avers"), rv = half("revers");
  data.add(rim, av, rv); parts = { rim, av, rv, ws: null };
  if (r.washer) {
    const w = r.washer, P = [[w.id / 2, -w.t / 2], [w.od / 2, -w.t / 2], [w.od / 2, w.t / 2], [w.id / 2, w.t / 2], [w.id / 2, -w.t / 2]].map(([x, y]) => new THREE.Vector2(x, y));
    const g = new THREE.LatheGeometry(P, 96); g.rotateX(Math.PI / 2);
    const m = new THREE.MeshPhongMaterial({ color: 0x9aa1a8, shininess: 90, specular: 0x888888, side: THREE.DoubleSide });
    const o = new THREE.Group(); o.userData.mats = [m];
    for (let k = 0; k < w.n; k++) { const ms = new THREE.Mesh(g, m); ms.position.z = (k - (w.n - 1) / 2) * w.t * 1.02; o.add(ms); }
    data.add(o); parts.ws = o;
  }
  plane.constant = -0.3 * r.metrics.rho;
  setCut(); pose();
  if (lastD && lastD !== +val.d && !camT) { const t = camDir(cam.position.x, cam.position.y, cam.position.z); camT = { from: cam.position.clone(), to: t, t0: performance.now() }; }
  lastD = +val.d;
  if (firstView) { firstView = false; cam.position.copy(camDir(0.55, 0.62, 1)); if (!still) { ex = 0.8; pose(); anim = { t0: performance.now() + 400, from: 0.8 }; } }
}
function refreshDecals() { if (!parts || !last) return; for (const [side, o] of [["avers", parts.av], ["revers", parts.rv]]) { const d = o.userData.decal; if (d) { d.material.map.dispose(); d.material.map = decalTex(side, last[side].print); d.material.needsUpdate = true; } } }
function pose() { if (!parts) return; const E = 10; parts.av.position.z = E * ex; parts.rv.position.z = -E * ex; parts.rv.rotation.y = Math.PI; coin.rotation.z = Math.PI * flipT; if (parts.ws && parts.ws.children.length === 2) { parts.ws.children[1].position.z = last.washer.t * 0.51 + E * ex; parts.ws.children[0].position.z = -last.washer.t * 0.51 - E * ex; } }
function setCut() { if (!parts) return; for (const o of [parts.rim, parts.av, parts.rv, parts.ws].filter(Boolean)) for (const m of o.userData.mats) { m.clippingPlanes = cut ? [plane] : []; m.needsUpdate = true; } }
function camDir(x, y, z) { const D = last?.metrics ? Math.max(last.metrics.ow, last.metrics.oh) : +cfg.values[vi].d, hf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), r = D / 2 + 4; return new THREE.Vector3(x, y, z).normalize().multiplyScalar(r / Math.min(hf, hf * cam.aspect) * 1.05); }
function fly(x, y, z) { camT = { from: cam.position.clone(), to: camDir(x, y, z), t0: performance.now() }; ctr.target.set(0, 0, 0); }
const ro = new ResizeObserver(() => { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }); ro.observe(view);
$("ex").oninput = e => { anim = null; ex = e.target.value / 100; pose(); };
$("play").onclick = () => { anim = { t0: performance.now(), from: Math.max(ex, 0.8) }; };
$("cut").onclick = e => { cut = !cut; e.currentTarget.setAttribute("aria-pressed", cut); setCut(); cut ? fly(0, 0.16, 1) : fly(0.55, 0.62, 1); };
$("flip").onclick = e => { flipTo = flipTo ? 0 : 1; e.currentTarget.setAttribute("aria-pressed", !!flipTo); };
(function tick(now) {
  requestAnimationFrame(tick);
  if (anim && now >= anim.t0) { const u = Math.min((now - anim.t0) / 1700, 1), s = u < .5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; ex = anim.from * (1 - s); $("ex").value = Math.round(ex * 100); if (u >= 1) anim = null; pose(); }
  if (camT) { const u = Math.min((now - camT.t0) / (still ? 1 : 900), 1); cam.position.lerpVectors(camT.from, camT.to, 1 - Math.pow(1 - u, 3)); if (u >= 1) camT = null; }
  if (flipT !== flipTo) { flipT += Math.sign(flipTo - flipT) * Math.min(Math.abs(flipTo - flipT), still ? 1 : 0.04); pose(); }
  ctr.update(); renderer.render(scene, cam);
})(0);

// ---------------------------------------------------------------- UV-Motiv
const PR0 = { poly: [[10, 0], [7.07, 7.07], [0, 10], [-7.07, 7.07], [-10, 0], [-7.07, -7.07], [0, -10], [7.07, -7.07]], minx: -10, miny: -10, w: 20, h: 20, round: true };
const prLabel = pr => pr.round ? `Ø ${de(pr.w)} mm` : `${de(pr.w)} × ${de(pr.h)} mm`;
function uvPath(ctx, pr, Wp, Hp, inset = 0, holes = true) {
  const X = x => (x - pr.minx) / pr.w * Wp, Y = y => (pr.miny + pr.h - y) / pr.h * Hp, cx = Wp / 2, cy = Hp / 2, f = 1 - inset;
  ctx.beginPath(); pr.poly.forEach(([x, y], i) => { const px = cx + (X(x) - cx) * f, py = cy + (Y(y) - cy) * f; i ? ctx.lineTo(px, py) : ctx.moveTo(px, py); }); ctx.closePath();
  if (holes) for (const hp of pr.holes || []) { hp.forEach(([x, y], i) => i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))); ctx.closePath(); }
}
function drawUV(ctx, Wp, Hp, side, pr, placeholder) {
  const u = cfg.uv[side], img = uvImg[side], S = Math.min(Wp, Hp);
  ctx.clearRect(0, 0, Wp, Hp); ctx.save(); uvPath(ctx, pr, Wp, Hp); ctx.clip("evenodd");
  if (img) {
    const sc = Math.max(Wp / img.width, Hp / img.height) * u.zoom;
    ctx.fillStyle = "#fff"; if (placeholder) ctx.fillRect(0, 0, Wp, Hp);
    ctx.translate(Wp / 2 + u.dx * Wp, Hp / 2 - u.dy * Hp); ctx.rotate(u.rot * Math.PI / 180); ctx.drawImage(img, -img.width * sc / 2, -img.height * sc / 2, img.width * sc, img.height * sc);
  } else if (placeholder) {
    const g = ctx.createRadialGradient(Wp / 2, Hp * .45, S * .08, Wp / 2, Hp / 2, Math.max(Wp, Hp) / 2); g.addColorStop(0, "#d9ecf5"); g.addColorStop(1, "#a9cbe0"); ctx.fillStyle = g; ctx.fillRect(0, 0, Wp, Hp);
    ctx.setLineDash([S * .035, S * .023]); ctx.lineWidth = S * .016; ctx.strokeStyle = "#3f6f8f"; uvPath(ctx, pr, Wp, Hp, 0.07, false); ctx.stroke();
    ctx.fillStyle = "#24485e"; ctx.textAlign = "center"; ctx.font = `800 ${S * .125}px Bitter, Georgia, serif`; ctx.fillText("UV-Motiv", Wp / 2, Hp / 2 - S * .01);
    ctx.font = `600 ${S * .078}px "Source Sans 3", sans-serif`; ctx.fillText(prLabel(pr), Wp / 2, Hp / 2 + S * .105);
    ctx.beginPath(); ctx.moveTo(Wp / 2, Hp / 2 - S * .32); ctx.lineTo(Wp / 2 - S * .06, Hp / 2 - S * .23); ctx.lineTo(Wp / 2 + S * .06, Hp / 2 - S * .23); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
function loadUV(side) {
  const src = cfg.uv[side].src; uvImg[side] = null;
  if (!src) { refreshDecals(); drawPrev(); return; }
  const im = new Image(); im.onload = () => { uvImg[side] = im; refreshDecals(); drawPrev(); }; im.src = src;
}
function drawPrev() { for (const c of document.querySelectorAll("canvas[data-uvprev]")) { const side = c.dataset.uvprev, pr = last?.[side]?.print || PR0; c.width = 168; c.height = Math.round(168 * pr.h / pr.w); c.style.height = Math.round(84 * pr.h / pr.w) + "px"; c.style.borderRadius = pr.round ? "50%" : "8px"; drawUV(c.getContext("2d"), c.width, c.height, side, pr, true); } }

// ---------------------------------------------------------------- Formular
const OPEN = new Set(LS.get("mk.open") || ["vorlage", "werte", "texte"]);
if (!LS.get("mk.seen-texte")) { OPEN.add("texte"); LS.set("mk.seen-texte", 1); }
if (!LS.get("mk.seen-form")) { OPEN.add("form"); LS.set("mk.seen-form", 1); }
// eigene −/+-Knöpfe statt der Browser-Pfeile
const stp = (id, label, col = false) => `<span class="stp${col ? " col" : ""}"><button type="button" tabindex="-1" data-step="${col ? 1 : -1}" data-for="${id}" aria-label="${label} ${col ? "erhöhen" : "verringern"}">${col ? "+" : "−"}</button><button type="button" tabindex="-1" data-step="${col ? -1 : 1}" data-for="${id}" aria-label="${label} ${col ? "verringern" : "erhöhen"}">${col ? "−" : "+"}</button></span>`;
const num = (p, label, o = {}) => `<div class="f"><label for="i-${p}">${label}</label><div class="unit"><input type="number" id="i-${p}" data-p="${p}" value="${esc(getP(cfg, p))}" step="${o.step || 0.1}" min="${o.min ?? 0}" max="${o.max ?? 999}" inputmode="decimal"><i>${o.unit ?? "mm"}</i>${stp("i-" + p, label)}</div></div>`;
const txt = (p, label, ph = "") => `<div class="f"><label for="i-${p}">${label}</label><input type="text" id="i-${p}" data-p="${p}" value="${esc(getP(cfg, p))}" placeholder="${esc(ph)}"></div>`;
const chk = (p, label) => `<label class="check"><input type="checkbox" data-p="${p}" ${getP(cfg, p) ? "checked" : ""}>${label}</label>`;
const seg = (p, label, opts) => `<div class="f"><span class="lb">${label}</span><div class="seg">${opts.map(([v, l]) => `<button type="button" data-p="${p}" data-v="${v}" aria-pressed="${getP(cfg, p) === v}">${l}</button>`).join("")}</div></div>`;
const sel = (p, label, opts) => `<div class="f"><label for="i-${p}">${label}</label><select id="i-${p}" data-p="${p}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${getP(cfg, p) === v ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`;
const sec = (id, title, body) => `<details class="sec" data-sec="${id}" ${OPEN.has(id) ? "open" : ""}><summary>${title}</summary><div class="body">${body}</div></details>`;

function faceForm(side) {
  const f = cfg[side], u = cfg.uv[side];
  let h = seg(`${side}.mode`, "Art", [["relief", "Relief"], ["print", "Druckfläche (UV)"]]);
  h += seg(`${side}.frame`, "Rahmen", [["none", "keiner"], ["gear", "Zahnkranz"], ["ring", "Ring"], ["beads", "Perlkreis"]]);
  h += `<div class="row2">${chk(`${side}.sideDots`, "Punkte zwischen den Bogentexten")}${chk(`${side}.innerRing`, "Innenring")}</div>`;
  if (f.mode === "relief") {
    h += seg(`${side}.content`, "Mitte", [["motif", "Motiv"], ["text", "Text"], ["none", "leer"]]);
    if (f.content === "motif") h += sel(`${side}.motif`, "Motiv", Object.entries(MOTIFS).map(([k, m]) => [k, m.name]));
    if (f.content === "text") {
      h += `<p class="hint">Die Texte selbst stehen oben unter „Texte &amp; Schrift“.</p>`;
      h += `<div class="row2">${sel(`${side}.ornament`, "Zierleiste", [["none", "keine"], ["line", "Linie mit Zeichen"]])}${sel(`${side}.emblem`, "Zeichen", [["none", "keins"], ["diamond", "Raute"], ["rose", "Rose"], ["star", "Stern"], ["dot", "Punkt"]])}</div>`;
    }
  } else {
    h += `<p class="hint">Diese Hälfte wird mit der Druckfläche nach unten auf dem Druckbett gedruckt – die Fläche übernimmt die Plattenstruktur (glatt oder texturiert). Rahmen und Bogentexte werden bündige Einlage in Metallfarbe.</p>`;
    h += `<div class="row2">${num("coin.inlay", "Einlage (oben–unten)", { step: 0.05, min: 0.2, max: 1 })}<div></div></div>`;
    h += `<div class="f"><span class="lb">UV-Motiv (Vorschau und Druckdatei)</span><div class="uvprev"><canvas data-uvprev="${side}" aria-label="Vorschau UV-Motiv"></canvas><div style="display:grid;gap:8px;flex:1"><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-act="uvfile" data-side="${side}" aria-label="Bild wählen">${u.src ? `<button type="button" class="btn" data-act="uvclear" data-side="${side}">Bild entfernen</button>` : `<p class="hint">PNG, JPG oder SVG. Ohne Bild bekommst du eine Kreis-Vorlage in Druckgröße.</p>`}</div></div></div>`;
    if (u.src) h += `<div class="row2">${num(`uv.${side}.zoom`, "Zoom", { step: 0.05, min: 0.2, max: 5, unit: "×" })}${num(`uv.${side}.rot`, "Drehung", { step: 1, min: -360, max: 360, unit: "°" })}</div><div class="row2">${num(`uv.${side}.dx`, "Versatz links–rechts", { step: 0.01, min: -1, max: 1, unit: "" })}${num(`uv.${side}.dy`, "Versatz unten–oben", { step: 0.01, min: -1, max: 1, unit: "" })}</div>`;
  }
  return h;
}
function shapeForm() {
  const S = cfg.shape;
  let h = seg("shape.type", "Form", [["circle", "Kreis"], ["oval", "Oval"], ["rect", "Rechteck"], ["polygon", "Vieleck"], ["reuleaux", "Gleichdick"]]);
  if (S.type === "oval" || S.type === "rect") h += `<div class="row2">${num("shape.aspect", "oben–unten im Verhältnis", { step: 0.05, min: 0.3, max: 1.6, unit: "×" })}${S.type === "rect" ? num("shape.corner", "Eckenradius", { step: 0.5, min: 0, max: 20 }) : "<div></div>"}</div>`;
  if (S.type === "polygon") h += `<div class="row2">${num("shape.sides", "Ecken", { step: 1, min: 3, max: 16, unit: "" })}${num("shape.corner", "Eckenradius", { step: 0.5, min: 0, max: 10 })}</div>${chk("shape.pointTop", "Ecke oben statt Kante oben")}`;
  if (S.type === "reuleaux") h += `<div class="row2">${num("shape.sides", "Ecken (ungerade)", { step: 2, min: 3, max: 15, unit: "" })}${num("shape.corner", "Eckenradius", { step: 0.5, min: 0, max: 6 })}</div><p class="hint">Gleichdick wie die britischen 20p- und 50p-Münzen: überall gleich breit, rollt trotzdem nicht weg.</p>`;
  h += `<div class="grp"><span class="gh">Loch in der Mitte</span>${chk("hole.on", "Loch durch die Münze")}`;
  if (cfg.hole.on) {
    h += seg("hole.shape", "Lochform", [["round", "rund"], ["square", "eckig"], ["washer", "wie Scheibenloch"]]);
    if (cfg.hole.shape === "washer") {
      const P = cfg.washer.on && core ? core.plan(cfg) : null, ids = P ? [...new Set(P.per.filter(Boolean).map(w => w.id))] : [];
      h += `<div class="row2">${num("washer.idMeasured", "Scheibenloch gemessen", { step: 0.05, min: 0, max: 20 })}<div>${chk("hole.bezel", "erhabener Lochrand")}</div></div>`;
      h += `<p class="hint">${!cfg.washer.on ? `<b>Stahlscheibe ist aus</b> – schalte sie unter „Stahlscheibe“ ein, bis dahin bekommt das Loch Ø ${de(cfg.hole.d)} mm. ` : `Das Loch bekommt genau den Innen-Ø der Scheibe${ids.length ? ` (<b id="holeid">Ø ${ids.map(x => String(+x.toFixed(2)).replace(".", ",")).join(" / ")} mm</b>)` : ""}. 0 = Katalogwert – mit dem Messschieber nachmessen und eintragen, dann fluchten Loch und Stahl. `}Ohne Mittelzapfen ist der Stahl im Loch sichtbar. 6 kleine Rippen außen in der Tasche halten die Scheibe mittig. Für Passstifte ist dann kein Platz: Avers und Revers beim Kleben nach Augenmaß ausrichten. Die Schablone bekommt einen Zapfen ins Loch.</p>`;
    } else {
      h += `<div class="row2">${num("hole.d", cfg.hole.shape === "square" ? "Kantenlänge" : "Durchmesser", { step: 0.5, min: 1, max: 20 })}<div>${chk("hole.bezel", "erhabener Lochrand")}</div></div>`;
      h += `<p class="hint">Mit Stahlscheibe (Loch 8,4) geht das Loch durch den Zapfen: rund bis Ø 6,3 mm, eckig bis 4,4 mm Kante. Daneben ist dann kein Platz für Passstifte – ein eckiges Loch richtet die Hälften trotzdem aus, die Schablone bekommt einen Zapfen ins Loch. Soll das Loch so groß wie das Scheibenloch sein: „wie Scheibenloch“. Mitte-Text rutscht automatisch über und unter das Loch.</p>`;
    }
  }
  h += `</div>`;
  h += `<p class="hint">Die Größe je Wert ist das Außenmaß links–rechts. Rahmen, Bogentexte, Kantentext und Schablone folgen dem Umriss.${S.type === "polygon" && !(S.corner > 0.5) ? " Ohne Eckenradius knickt Kantentext an den Ecken – 1–2 mm Radius helfen." : ""}</p>`;
  return h;
}
function textForm() {
  let h = `<div class="row2">${sel("font", "Schriftart (für alle Texte)", [["bitter", "Bitter ExtraBold (Slab)"], ["poppins", "Poppins Bold (Sans)"], ["bonum", "TeX Gyre Bonum Bold (Serif)"], ...(fonts.custom ? [["custom", "Eigene: " + (cfg.customFont?.name || "Datei")]] : [])])}<div class="f"><label for="fontfile">Eigene Schrift (TTF/OTF)</label><input id="fontfile" type="file" accept=".ttf,.otf,font/ttf,font/otf" data-act="fontfile"></div></div>`;
  h += `<p class="hint">Überall gilt: {wert} wird durch den jeweiligen Wert ersetzt, z. B. „{wert} Taler“ oder „£{wert}“.</p>`;
  for (const [side, title] of [["avers", "Avers (oben)"], ["revers", "Revers (unten)"]]) {
    const f = cfg[side];
    h += `<div class="grp"><span class="gh">${title}</span>`;
    h += `<div class="row2">${txt(`${side}.topText`, "Oben im Bogen")}${txt(`${side}.bottomText`, "Unten im Bogen")}</div>`;
    if (f.mode === "print") h += `<p class="hint">Die Mitte ist Druckfläche – dort kommt das UV-Motiv hin.</p>`;
    else h += `<div class="row2">${txt(`${side}.smallText`, "Mitte: kleine Zeile")}${txt(`${side}.mainText`, "Mitte: Haupttext", "{wert}")}</div>${f.content !== "text" ? `<p class="hint">Mitte zeigt gerade ${f.content === "motif" ? "ein Motiv" : "nichts"}. Sobald du hier tippst, wird sie auf Text gestellt.</p>` : ""}`;
    h += `<div class="row2">${num(`${side}.arcSize`, "Bogenschrift-Höhe (bei 28 mm)", { step: 0.05, min: 1.2, max: 4 })}<div></div></div></div>`;
  }
  h += `<div class="grp"><span class="gh">Randkante</span>${txt("edge.text", "Kantentext", "z. B. GLÜCK AUF")}<p class="hint">${cfg.edge.mode === "text" ? "Schrifthöhe, Trenner und vertieft/erhaben unter „Rand &amp; Passung“." : "Sobald du hier tippst, wird die Randkante auf Text gestellt."}</p></div>`;
  return h;
}
function edgeForm() {
  const E = cfg.edge;
  let h = seg("edge.mode", "Randkante", [["plain", "glatt"], ["reed", "Riffel"], ["text", "Text"]]);
  if (E.mode === "reed") h += `<div class="row2">${num("coin.reed.pitch", "Riffel-Teilung", { step: 0.1, min: 0.8, max: 5 })}${num("coin.reed.depth", "Rillen nach innen", { step: 0.05, min: 0.1, max: 0.6 })}</div>`;
  if (E.mode === "text") {
    h += `<p class="hint">Den Kantentext gibst du unter „Texte &amp; Schrift“ ein. Er liest sich von außen, Oberkante zum Avers.</p>`;
    h += `<div class="row2">${num("edge.size", "Schrifthöhe", { step: 0.1, min: 1.2, max: 6 })}${num("edge.depth", E.raised ? "Erhaben um" : "Vertieft um", { step: 0.05, min: 0.15, max: 1 })}</div>`;
    h += `<div class="row2"><div>${chk("edge.raised", "erhaben statt vertieft")}${chk("edge.repeat", "rundum wiederholen")}</div>${sel("edge.sep", "Trennzeichen", [["diamond", "Raute"], ["star", "Stern"], ["dot", "Punkt"], ["rose", "Rose"], ["none", "keins"]])}</div>`;
    const Te = last?.coin?.T ?? cfg.coin.T, fl = Math.max(0, Te - 2 * cfg.coin.edgeChamfer - 0.4).toFixed(1).replace(".", ",");
    h += `<p class="hint">Beschriftet wird nur die glatte Kante zwischen den Fasen, mit 0,2 mm Abstand oben und unten (hier <b id="edgefl">${fl}</b> mm für die ganze Schrift samt Unterlängen und Umlauten). Ist sie größer, wird sie automatisch verkleinert.</p>`;
    h += `<p class="hint">Rand mit ${String(cfg.print?.nozzle) === "0.2" ? "0,2er-Düse und 0,08 mm" : "0,12 mm"} Schichthöhe drucken, damit die Buchstaben auf der senkrechten Kante sauber werden.</p>`;
  }
  return h;
}
function washerForm() {
  const W = cfg.washer;
  let h = chk("washer.on", "Stahl-Unterlegscheibe einlegen (macht die Münze schwerer)");
  if (!W.on) return h + `<p class="hint">Die Scheibe liegt zwischen den Hälften in einer Ringtasche, ein Zapfen füllt ihr Loch.</p>`;
  const P = core?.plan(cfg);
  h += `<div class="vals">${cfg.values.map((v, i) => { const lim = core ? core.maxOD(cfg, +v.d) : 0; return sel(`values.${i}.w`, `Wert ${esc(v.v)} · Ø ${esc(v.d)} mm${core ? ` · passt bis Scheiben-Ø ${de(lim)} mm` : ""}`, [["auto", "Auto" + (P?.per[i] ? `: ${P.per[i].name} · ${de(washerMass(P.per[i]))} g` : "")], ...Object.entries(washersOf(cfg)).map(([k, w]) => [k, `${w.custom ? "★ " : ""}${w.name} · ${de(washerMass(w))} g`]), ["none", "keine Scheibe"]]); }).join("")}</div>`;
  h += seg("washer.count", "Anzahl Scheiben", [["1", "1 Scheibe"], ["2", "2 Scheiben (je Hälfte eine)"]]);
  h += `<p class="hint">Gewicht je Scheibe aus den Katalogmaßen gerechnet (Stahl 7,85 g/cm³); mit gemessener Dicke und gemessenem Loch genauer. Die Gesamtgewichte je Wert stehen unter „Werte &amp; Größen“.</p>`;
  h += `<div class="row3">${num("washer.tMeasured", "Gemessene Dicke", { step: 0.05, min: 0, max: 4 })}${num("washer.clear", "Luft oben–unten", { step: 0.05, min: 0, max: 0.5 })}${num("washer.roof", "Decke über Tasche", { step: 0.05, min: 0.4, max: 1.5 })}</div>`;
  h += `<p class="hint">Dicke 0 = Katalogwert. Bei Relief-Seiten wird die Decke der Tasche gebrückt; wird es knapp, Decke oder Luft erhöhen. UV-Seiten drucken andersherum, da liegt die Tasche oben.${P?.raised ? ` Die Münze wird dafür <b>${de(P.c.T)} mm</b> dick (Feld ${de(P.c.fieldZ, 2)} mm).` : ""}</p>`;
  if (P) {
    const used = {}; P.per.forEach(w => { if (w) used[w.key] = (used[w.key] || 0) + 1; });
    const WT = washersOf(cfg);
    const rows = Object.keys(used).map(k => { const w = WT[k], pw = P.per.find(x => x && x.key === k), nm = w.url ? `<a href="${esc(w.url)}">${esc(w.name)}</a>` : esc(w.name);
      return `<li>${nm} · ${w.custom ? esc(w.shop || "eigene Scheibe") : "HORNBACH"}${w.art ? " · Art.-Nr. " + esc(w.art) : ""}${w.price ? " · " + esc(w.price) : ""} · <b>${de(washerMass(pw || w))} g</b> je Stück</li>`; }).join("");
    if (rows) h += `<div class="f"><span class="lb">Einkaufsliste (je Münze ${String(cfg.washer.count) === "2" ? "2 Scheiben" : "1 Scheibe"})</span><ul class="hint" style="margin:0;padding-left:18px;display:grid;gap:4px">${rows}</ul></div>`;
  }
  h += customWasherForm();
  return h;
}
function customWasherForm() {
  const list = cfg.washer.custom || [];
  let h = `<div class="grp"><div class="gh">Eigene Scheiben</div>`;
  h += list.map((c, i) => {
    const ok = customWasherOk(c), p = `washer.custom.${i}`;
    return `<div class="cw">
      <div class="row2">${txt(`${p}.name`, "Name", `z. B. Kotflügelscheibe ${String(+c.od || 30).replace(".", ",")} mm`)}${txt(`${p}.shop`, "Bezugsquelle", "z. B. OBI, Würth, Amazon")}</div>
      <div class="row3">${num(`${p}.od`, "Außen-Ø", { step: 0.1, min: 3, max: 80 })}${num(`${p}.id`, "Loch-Ø", { step: 0.1, min: 1, max: 60 })}${num(`${p}.t`, "Dicke", { step: 0.05, min: 0.3, max: 8 })}</div>
      <div class="row2">${txt(`${p}.url`, "Link (optional)", "https://…")}${txt(`${p}.art`, "Art.-Nr. (optional)", "")}</div>
      <div class="row2"><div>${chk(`${p}.auto`, "bei „Auto“ mitnehmen")}</div><button type="button" class="btn" data-act="delwasher" data-i="${i}">Scheibe löschen</button></div>
      <p class="hint">${ok ? `★ ${esc(washersOf(cfg)[c.key]?.name || "")} · <b>${de(washerMass({ od: +c.od, id: +c.id, t: +c.t }), 2)} g</b> je Stück (Stahl, aus den Maßen)` : "<b>Unvollständig:</b> Außen-Ø, Loch-Ø und Dicke angeben – der Außen-Ø muss mindestens 2 mm größer sein als das Loch."}</p>
    </div>`; }).join("");
  h += `<button type="button" class="btn" data-act="addwasher">Eigene Scheibe hinzufügen</button>
    <p class="hint">Maße am besten mit dem Messschieber nehmen. Eigene Scheiben stehen bei jedem Wert zur Wahl (★); mit „bei Auto mitnehmen“ wählt die Automatik je Münze die größte passende Scheibe aus Katalog und eigenen. „Gemessene Dicke“ und „Scheibenloch gemessen“ gelten nur für die Katalogscheiben.</p></div>`;
  return h;
}
function render() {
  const own = LS.get("mk.presets") || {};
  const presetOpts = [...Object.entries(PRESETS).map(([k, [l]]) => [k, l]), ...Object.keys(own).map(k => ["own:" + k, "Eigene: " + k])];
  let h = "";
  h += sec("vorlage", "Vorlage", `${`<div class="f"><label for="preset">Vorlage wählen</label><select id="preset">${presetOpts.map(([v, l]) => `<option value="${esc(v)}" ${v === presetSel ? "selected" : ""}>${esc(l)}</option>`).join("")}</select></div>`}
    <div class="row2"><button type="button" class="btn" data-act="loadpreset">Vorlage laden</button><button type="button" class="btn" data-act="saveown">Als eigene speichern</button></div>
    ${txt("name", "Name der Münze (für Dateinamen)")}
    <div class="row2"><button type="button" class="btn" data-act="jsonout">Einstellungen speichern</button><label class="btn" style="display:flex;align-items:center;justify-content:center">Einstellungen laden<input type="file" accept="application/json,.json" data-act="jsonin" hidden></label></div>`);
  h += sec("form", "Form", shapeForm());
  h += sec("werte", "Werte & Größen", `<div class="vals">${cfg.values.map((v, i) => `<div class="vrow"><input type="text" data-p="values.${i}.v" value="${esc(v.v)}" aria-label="Wert ${i + 1}"><div class="unit sm"><input type="number" id="i-values.${i}.d" data-p="values.${i}.d" value="${esc(v.d)}" step="0.5" min="15" max="80" aria-label="Größe links–rechts ${i + 1}"><i>${cfg.shape?.type && cfg.shape.type !== "circle" ? "mm" : "Ø mm"}</i>${stp(`i-values.${i}.d`, `Größe ${i + 1}`, true)}</div><input type="color" data-p="values.${i}.color" value="${esc(v.color)}" aria-label="Metallfarbe ${i + 1}"><button type="button" class="x" data-act="delval" data-i="${i}" aria-label="Wert ${esc(v.v)} entfernen" ${cfg.values.length < 2 ? "disabled" : ""}>✕</button></div>`).join("")}</div>
    <button type="button" class="btn" data-act="addval">Wert hinzufügen</button><p class="hint">Die Farbe gilt für Rand und Relief (Filamentwechsel), sie färbt nur die Vorschau.</p>
    <div class="f"><span class="lb">Gewicht je Münze (Rand + beide Hälften + Stahl)</span><div id="wtable">${wtTable()}</div></div>
    <div class="f"><span class="lb">Zum Vergleich: echte Münzen (Ø und Dicke in mm)</span><div id="wcmp">${wtCompare()}</div></div>
    <p class="hint">Zum Staunen: Der „Cartwheel“-Penny von 1797 aus Boultons Soho Mint in Birmingham wog genau eine Unze – 28,35 g bei Ø 36 mm.</p>
    <div class="row2">${num("print.density", "Filamentdichte", { step: 0.01, min: 0.8, max: 3, unit: "g/cm³" })}<p class="hint" style="margin:0;align-self:center">PLA ≈ 1,24 · PETG ≈ 1,27 – genauer Wert steht auf der Spule bzw. im Datenblatt.</p></div>
    <p class="hint">Kunststoff aus dem Volumen der fertigen Teile, massiv gerechnet: Rand und Hälften sind so dünn, dass der Slicer sie fast ganz füllt – sein Wert liegt meist 0–5 % darunter. Stahl aus den Scheibenmaßen.</p>`);
  h += sec("texte", "Texte &amp; Schrift", textForm());
  h += sec("avers", "Avers (oben)", faceForm("avers"));
  h += sec("revers", "Revers (unten)", faceForm("revers"));
  h += sec("muenze", "Münze", `<div class="row3">${num("coin.T", "Dicke gesamt", { step: 0.1, min: 2.6, max: 10 })}${num("coin.fieldZ", "Feld je Hälfte", { step: 0.05, min: 0.8, max: 4 })}${num("coin.relief", "Reliefhöhe", { step: 0.05, min: 0.2, max: 2 })}</div><p class="hint">Mit Stahlscheibe werden Dicke und Feld bei Bedarf automatisch erhöht.</p>
    ${seg("print.nozzle", "Düse für Hälften und Kantenschrift", [["0.4", "0,4 mm"], ["0.2", "0,2 mm"]])}
    <p class="hint">${String(cfg.print?.nozzle) === "0.2" ? "0,2er-Düse: Schrift ab etwa 1 mm Versalhöhe wird sauber, Text unter 0,5 mm fällt weg. Schicht 0,08–0,1 mm, gut 2–3 × so lange Druckzeit, kein CF-, Glitzer- oder Holz-PLA. Rand ohne Kantentext und Schablone gehen weiter mit 0,4." : "0,4er-Düse: Schrift ab etwa 1,9 mm Versalhöhe wird sauber, Text unter 1 mm fällt weg."} Details, die schmaler sind als die Düse sauber druckt, werden gemeldet; was ohnehin beim Slicen wegfiele, wird entfernt.</p>`);
  h += sec("rand", "Rand & Passung", `<div class="row2">${num("coin.rimW", "Randbreite radial", { step: 0.1, min: 1, max: 8 })}${num("coin.edgeChamfer", "Kantenfase", { step: 0.05, min: 0, max: 1.5 })}</div>
    ${edgeForm()}
    <div class="row2">${num("coin.fit", "Spiel radial", { step: 0.01, min: 0, max: 0.5 })}${num("coin.ridgeH", "Steg nach innen", { step: 0.05, min: 0.4, max: 2 })}</div>
    ${chk("coin.pins.on", "Löcher für Filament-Passstifte (Ø 1,75)")}<p class="hint">Steg und Fase haben 45°, deshalb druckt alles ohne Stützen. Klemmt es, Spiel erhöhen.</p>`);
  h += sec("scheibe", "Stahlscheibe (Gewicht)", washerForm());
  h += sec("farben", "Farben", `<div class="row2"><div class="f"><label for="c-field">Feld (Relief-Seite)</label><input id="c-field" type="color" data-p="colors.field" value="${esc(cfg.colors.field)}"></div><div class="f"><label for="c-print">Druckfläche</label><input id="c-print" type="color" data-p="colors.print" value="${esc(cfg.colors.print)}"></div></div>`);
  h += sec("tipps", "Drucktipps", tipsHTML());
  h += sec("export", "Export", `${chk("tray.on", "UV-Druckschablone mitliefern")}${cfg.tray.on ? `<div class="row2">${num("tray.nx", "Taschen links–rechts", { step: 1, min: 1, max: 10, unit: "" })}${num("tray.ny", "Taschen vorne–hinten", { step: 1, min: 1, max: 10, unit: "" })}</div>` : ""}
    <label class="check"><input type="checkbox" id="expall" ${exp.all ? "checked" : ""}>Alle Werte exportieren (sonst nur Vorschau-Wert)</label>
    <button type="button" class="btn main" data-act="zip">ZIP mit STL-Dateien speichern</button><p class="hint" id="exphint">Enthält Rand, Avers, Revers je Wert, Druckvorlagen und eine Anleitung.</p>`);
  $("panel").innerHTML = h;
  drawPrev(); valbar();
}
function renderKeep() {
  const el = document.activeElement, id = el?.id, s = el?.selectionStart, e = el?.selectionEnd;
  render();
  const n = id && document.getElementById(id); if (n) { n.focus(); try { n.setSelectionRange(s, e); } catch (_) { } }
}
function valbar() {
  $("valbar").innerHTML = `<span>Vorschau-Wert</span>` + cfg.values.map((v, i) => `<button class="chip" data-vi="${i}" aria-pressed="${i === vi}">${esc(v.v)}</button>`).join("");
}
$("valbar").onclick = e => { const b = e.target.closest("[data-vi]"); if (!b) return; vi = +b.dataset.vi; valbar(); schedule(0); };

// ---------------------------------------------------------------- Ereignisse
const panel = $("panel");
const NUM = t => t.type === "number";
panel.addEventListener("toggle", e => { const s = e.target.dataset?.sec; if (!s) return; e.target.open ? OPEN.add(s) : OPEN.delete(s); LS.set("mk.open", [...OPEN]); }, true);
panel.addEventListener("input", e => {
  const t = e.target, p = t.dataset.p; if (!p || t.type === "checkbox" || t.tagName === "SELECT") return;
  let v = t.value; if (NUM(t)) { v = parseFloat(v); if (!isFinite(v)) return; }
  setP(cfg, p, v);
  if (p.startsWith("uv.")) { refreshDecals(); drawPrev(); save(); return; }
  const m = p.match(/^(avers|revers)\.(smallText|mainText)$/);
  if (m && String(v).trim() && cfg[m[1]].mode === "relief" && cfg[m[1]].content !== "text") { cfg[m[1]].content = "text"; renderKeep(); }
  if (p === "edge.text" && String(v).trim() && cfg.edge.mode !== "text") { cfg.edge.mode = "text"; renderKeep(); }
  if (p.startsWith("values.")) valbar();
  if (p.startsWith("colors.") || p.endsWith(".color")) { if (last) show(last); save(); return; }
  schedule();
});
panel.addEventListener("change", async e => {
  const t = e.target, p = t.dataset.p, act = t.dataset.act;
  if (t.id === "expall") { exp.all = t.checked; return; }
  if (t.id === "preset") { presetSel = t.value; return; }
  if (p && (t.type === "checkbox" || t.tagName === "SELECT")) { setP(cfg, p, t.type === "checkbox" ? t.checked : t.value); if (p === "font") core?.clearFontCache(); render(); schedule(); return; }
  if (act === "uvfile" && t.files[0]) { const side = t.dataset.side, r = new FileReader(); r.onload = () => { cfg.uv[side] = { ...UV0(), src: r.result }; loadUV(side); render(); save(); }; r.readAsDataURL(t.files[0]); }
  if (act === "fontfile" && t.files[0]) {
    const f = t.files[0], buf = await f.arrayBuffer();
    try { fonts.custom = opentype.parse(buf); let s = ""; const u = new Uint8Array(buf); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); cfg.customFont = { name: f.name, b64: btoa(s) }; cfg.font = "custom"; core?.clearFontCache(); render(); schedule(); }
    catch (err) { status("Schrift konnte nicht gelesen werden."); }
  }
  if (act === "jsonin" && t.files[0]) { try { applyCfg(JSON.parse(await t.files[0].text())); } catch (err) { status("Datei ist keine gültige Einstellung."); } }
});
panel.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.step) {
    const inp = document.getElementById(b.dataset.for); if (!inp) return;
    const st = +inp.step || 1, v = parseFloat(String(inp.value).replace(",", ".")) || 0;
    const n = Math.min(+inp.max, Math.max(+inp.min, Math.round((v + st * +b.dataset.step) / st) * st));
    inp.value = +n.toFixed(4); inp.dispatchEvent(new Event("input", { bubbles: true })); return;
  }
  if (b.dataset.p && b.dataset.v !== undefined) { setP(cfg, b.dataset.p, b.dataset.v); render(); schedule(); return; }
  const act = b.dataset.act;
  if (act === "addval") { const l = cfg.values[cfg.values.length - 1]; cfg.values.push({ v: String((+l.v || 0) * 2 || 50), d: +l.d + 4, color: l.color, w: "auto" }); render(); schedule(); return; }
  if (act === "addwasher") { (cfg.washer.custom ||= []).push({ key: "c" + Date.now().toString(36), name: "", od: 30, id: 10.5, t: 2, shop: "", url: "", art: "", auto: true }); render(); schedule(); return; }
  if (act === "delwasher") { const c = cfg.washer.custom.splice(+b.dataset.i, 1)[0]; cfg.values.forEach(v => { if (c && v.w === c.key) v.w = "auto"; }); render(); schedule(); return; }
  if (act === "delval") { cfg.values.splice(+b.dataset.i, 1); vi = Math.min(vi, cfg.values.length - 1); render(); schedule(); return; }
  if (act === "uvclear") { cfg.uv[b.dataset.side] = UV0(); loadUV(b.dataset.side); render(); save(); return; }
  if (act === "loadpreset") { const own = LS.get("mk.presets") || {}; applyCfg(presetSel.startsWith("own:") ? own[presetSel.slice(4)] : PRESETS[presetSel][1]); return; }
  if (act === "saveown") { const own = LS.get("mk.presets") || {}; own[cfg.name] = cfg; if (!LS.set("mk.presets", own)) { own[cfg.name] = { ...cfg, uv: { avers: UV0(), revers: UV0() } }; LS.set("mk.presets", own); } presetSel = "own:" + cfg.name; render(); status(`Vorlage „${cfg.name}“ im Browser gespeichert.`); return; }
  if (act === "jsonout") { await saveFile(slug(cfg.name) + ".json", JSON.stringify(cfg, null, 1)); return; }
  if (act === "zip") { await exportZip(); }
});
function applyCfg(c) {
  cfg = normalize(c); vi = Math.min(vi, cfg.values.length - 1);
  if (cfg.customFont?.b64) { try { fonts.custom = opentype.parse(b64buf(cfg.customFont.b64)); } catch (e) { } }
  core?.clearFontCache(); loadUV("avers"); loadUV("revers"); render(); schedule(0);
}
function save() { if (!LS.set("mk.cfg", cfg)) LS.set("mk.cfg", { ...cfg, uv: { avers: UV0(), revers: UV0() } }); }

// ---------------------------------------------------------------- Rechnen
let timer = null;
// ---- Gewicht je Münzwert: Volumen aus dem echten Bau; fehlende Werte werden im Hintergrund nachgerechnet ----
const WT = { key: "", v: [] }; let wtTimer = null;
const wkey = () => JSON.stringify(cfg, (k, v) => ["color", "colors", "uv", "density", "name", "tray"].includes(k) ? undefined : v);
const dens = () => +cfg.print?.density > 0 ? +cfg.print.density : 1.24;
function wtStore(i, r) {
  const k = wkey(); if (WT.key !== k) { WT.key = k; WT.v = []; }
  WT.v[i] = { cm3: (r.rim.volume + r.avers.volume + r.revers.volume) / 1000, st: r.washer ? r.washer.mass : 0, w: r.washer ? { n: r.washer.n, name: r.washer.name, each: r.washer.massEach } : null };
}
function wtFill() {
  clearTimeout(wtTimer);
  wtTimer = setTimeout(() => {
    if (!core) return;
    if (timer) return wtFill();                       // Nutzer tippt gerade – später weiterrechnen
    const k = wkey(); if (WT.key !== k) { WT.key = k; WT.v = []; }
    const i = cfg.values.findIndex((_, j) => !WT.v[j]); if (i < 0) return wtShow();
    try { wtStore(i, core.build(cfg, i, { rim: true, avers: true, revers: true })); } catch (e) { WT.v[i] = { err: true }; }
    wtShow(); wtFill();
  }, 400);
}
function wtTable() {
  const d = dens(), ok = WT.key === wkey();
  const rows = cfg.values.map((v, i) => {
    const x = ok ? WT.v[i] : null, lab = `${esc(v.v)} <span class="mut">· ${cfg.shape?.type && cfg.shape.type !== "circle" ? "" : "Ø "}${esc(v.d)}</span>`;
    if (!x || x.err) return `<tr><td>${lab}</td><td colspan="3" class="mut">${x?.err ? "Fehler beim Rechnen" : "rechnet …"}</td></tr>`;
    const pl = x.cm3 * d;
    return `<tr><td>${lab}</td><td>${de(pl)} g</td><td>${x.st ? `${x.w.n === 2 ? "2 × " : ""}${de(x.w.each)} g` : "–"}</td><td><b>${de(pl + x.st)} g</b></td></tr>`;
  }).join("");
  return `<table class="wt"><thead><tr><th>Wert</th><th>Kunststoff</th><th>Stahl</th><th>gesamt</th></tr></thead><tbody>${rows}</tbody></table>`;
}
// Echte Münzen zum Vergleich (Nennwerte laut EZB/EU-Kommission, Royal Mint, Münzkataloge; Pokerchip typisch)
const REF_COINS = [
  { n: "5 Cent", g: 3.92, d: 21.25, t: 1.67 },
  { n: "20 Cent", g: 5.74, d: 22.25, t: 2.14 },
  { n: "1 Euro", g: 7.50, d: 23.25, t: 2.33 },
  { n: "2 Euro", g: 8.50, d: 25.75, t: 2.20 },
  { n: "£1 (UK, 12-eckig)", g: 8.75, d: 23.43, t: 2.80 },
  { n: "Penny 1860 (Bronze)", g: 9.45, d: 30.8, t: 1.6 },
  { n: "Pokerchip (Casino)", g: 10, d: 39, t: 3.3 },
  { n: "£2 (UK)", g: 12.0, d: 28.4, t: 2.50 },
];
const fx = v => String(+(+v).toFixed(2)).replace(".", ",");
// ---- Drucktipps: eine Quelle für Seite und LIESMICH, abhängig von den Einstellungen ----
function printTips() {
  const n2 = String(cfg.print?.nozzle) === "0.2", lh = n2 ? "0,08–0,1" : "0,12", edgeT = cfg.edge.mode === "text";
  const uv = ["avers", "revers"].filter(s => cfg[s].mode === "print"), rel = ["avers", "revers"].filter(s => cfg[s].mode !== "print");
  const P = core ? core.plan(cfg) : null, ws = P && P.per.some(Boolean), hw = cfg.hole?.on && cfg.hole.shape === "washer";
  const fz = P ? fx(P.c.fieldZ + 0.02) : "–", side = s => s === "avers" ? "Avers" : "Revers";
  return [
    ["Slicer (Bambu Studio / OrcaSlicer)", [
      "Wandgenerator auf <b>Arachne</b> stellen (Prozess → Qualität → Wandgenerator). Arachne passt die Linienbreite an und füllt schmale Buchstabenstriche, statt sie wegzulassen oder mit Lücken zu drucken. Bambu Studio steht ab Werk auf Classic, OrcaSlicer auf Arachne.",
      `Die Prüfung im Konfigurator rechnet mit den Arachne-Grenzen: Details unter ${fx(0.85 * (n2 ? 0.2 : 0.4))} mm (85 % der Düse) druckt Arachne nur als eine dünne Linie, unter ${fx(0.25 * (n2 ? 0.2 : 0.4))} mm (25 %) fallen sie weg.`,
      "Elefantenfuß-Kompensation eingeschaltet lassen (Standard 0,15 mm) – sonst wird die unterste Schicht breiter und die Hälften klemmen im Rand.",
      "Füllung 100 % oder so viele Wände/Deckschichten, dass alles massiv wird – die Teile sind dünn, der Unterschied ist klein, und die Münze wiegt dann so viel wie unter „Werte &amp; Größen“ berechnet.",
      `Düse ${n2 ? "0,2" : "0,4"} mm, Schichthöhe ${lh} mm für Hälften${edgeT ? " und Rand" : ""}.${n2 ? " Mit 0,2er-Düse nur normales oder mattes PLA, kein CF, Glitzer oder Holz." : ""}`,
    ]],
    ["Rand", [
      "Flach liegend drucken, so wie die Datei kommt. Der V-Steg innen hat 45°-Flanken und braucht keine Stützen.",
      edgeT ? `Kantentext („${esc(cfg.edge.text)}“): ${lh} mm Schichthöhe – die Buchstaben auf der senkrechten Kante entstehen Schicht für Schicht. Naht auf „Ausgerichtet“ oder „Hinten“, damit sie nicht quer durch die Schrift springt.` : "Riffelung bzw. glatte Kante: 0,2 mm Schichthöhe reicht.",
    ]],
    ...(rel.length ? [[`Relief-Hälften (${rel.map(side).join(", ")})`, [
      "Rückseite aufs Bett, Relief zeigt nach oben – die Dateien liegen schon richtig.",
      `Zweifarbig: Filamentwechsel ab ${fz} mm Höhe (Relief, Rahmen, Schrift in der Metallfarbe).`,
      ws ? "Die Decke über der Scheibentasche wird gebrückt – Standard-Brückeneinstellungen reichen, die Decke ist mindestens 0,6 mm dick." : null,
    ].filter(Boolean)]] : []),
    ...(uv.length ? [[`UV-Hälften (${uv.map(side).join(", ")})`, [
      "Druckfläche liegt auf dem Bett: glatte Platte ergibt eine glatte Fläche für den UV-Druck, Texturplatte eine feine Struktur.",
      "Erste Schicht langsam und sauber – sie ist später die sichtbare Seite. Bett vorher entfetten, keine Klebestift-Reste.",
      ws ? "Die Scheibentasche liegt dabei oben, es wird nichts gebrückt." : null,
      "Vor dem Zusammenbau bedrucken; in der Schablone liegt die Hälfte Druckfläche nach oben, Motiv-Oberkante zum Pfeil OBEN.",
    ].filter(Boolean)]] : []),
    ["Zusammenbau", [
      hw ? "Stahlscheibe mit leichtem Druck in die Tasche drücken – die Rippen zentrieren sie. Keine Passstifte: Avers und Revers beim Kleben nach Augenmaß ausrichten." : (cfg.coin.pins.on ? `Passstifte: 1,75-mm-Filament in ${fx(2 * cfg.coin.pins.depth - 0.2)} mm lange Stücke schneiden.` : null),
      ws && !hw ? "Stahlscheibe entfetten und in die Ringtasche legen; ein Tropfen Kleber verhindert Klappern." : null,
      "Erst einen Wert komplett drucken und die Passung prüfen. Klemmt es, „Spiel radial“ etwas erhöhen, wackelt es, verringern.",
      "Kleben mit Sekundenkleber (dünn, sparsam) auf der Rückseite der Hälfte.",
    ].filter(Boolean)],
  ];
}
const tipsHTML = () => printTips().map(([t, items]) => `<p class="tiph">${t}</p><ul class="tips">${items.map(i => `<li>${i}</li>`).join("")}</ul>`).join("");
const tipsText = noAssembly => printTips().filter(([t]) => !(noAssembly && t === "Zusammenbau")).map(([t, items]) => `${t}\n${items.map(i => "- " + i.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")).join("\n")}`).join("\n\n");
function wtCompare() {
  const d = dens(), ok = WT.key === wkey(), own = [];
  cfg.values.forEach((v, i) => { const x = ok ? WT.v[i] : null; if (x && !x.err) own.push({ own: true, n: `Wert ${v.v}`, g: x.cm3 * d + x.st, d: +v.d, t: last?.coin?.T }); });
  const rows = [...REF_COINS, ...own].sort((a, b) => a.g - b.g), max = Math.max(12.5, ...rows.map(r => r.g));
  return rows.map(r => `<div class="cmp${r.own ? " own" : ""}"><span class="cn">${esc(r.n)}<i>${r.d ? `${r.own && cfg.shape?.type && cfg.shape.type !== "circle" ? "" : "Ø "}${fx(r.d)}` : ""}${r.t ? ` · ${fx(r.t)} mm` : ""}</i></span><span class="cb"><b style="width:${(100 * r.g / max).toFixed(1)}%"></b></span><span class="cg">${r.own ? de(r.g) : fx(r.g)} g</span></div>`).join("");
}
function wtShow() { const t = document.getElementById("wtable"); if (t) t.innerHTML = wtTable(); const c = document.getElementById("wcmp"); if (c) c.innerHTML = wtCompare(); }
function schedule(ms = 220) { clearTimeout(timer); status("rechnet …"); timer = setTimeout(rebuild, ms); }
function rebuild() {
  timer = null;
  if (!core) return;
  try {
    const r = core.build(cfg, vi); last = r; show(r); info(r); save(); status("");
    wtStore(vi, r); wtShow(); wtFill();
    const hid = document.getElementById("holeid"); if (hid) hid.textContent = "Ø " + [...new Set(core.plan(cfg).per.filter(Boolean).map(w => String(+w.id.toFixed(2)).replace(".", ",")))].join(" / ") + " mm";
    const fl = document.getElementById("edgefl"); if (fl) fl.textContent = Math.max(0, r.coin.T - 2 * cfg.coin.edgeChamfer - 0.4).toFixed(1).replace(".", ",");
    if (OPEN.has("scheibe")) {
      // Abschnitt neu zeichnen (Auto-Auswahl, Einkaufsliste, Gewichte) – Cursor und Markierung bleiben, wo sie waren
      const d = document.querySelector("details[data-sec=scheibe] .body"), el = document.activeElement;
      if (d) {
        const inside = el && d.contains(el), id = inside ? el.id : null; let s0 = null, s1 = null;
        try { s0 = el.selectionStart; s1 = el.selectionEnd; } catch (_) { }
        d.innerHTML = washerForm();
        const n = id && document.getElementById(id); if (n) { n.focus(); try { if (s0 != null) n.setSelectionRange(s0, s1); } catch (_) { } }
      }
    }
  } catch (err) { status("Fehler beim Rechnen – Werte prüfen."); console.error(err); }
}
function info(r) {
  const v = cfg.values[vi], D = +v.d, M = r.metrics, round = !cfg.shape || cfg.shape.type === "circle";
  const gp = (r.rim.volume + r.avers.volume + r.revers.volume) / 1000 * dens(), gs = r.washer ? r.washer.mass : 0, g = gp + gs;
  const ws = r.washer ? ` · ${r.washer.n === 2 ? "2 × " : ""}Stahlscheibe ${esc(r.washer.name)} (${r.washer.n === 2 ? `2 × ${de(r.washer.massEach)} = ` : ""}${de(gs)} g)` : "";
  const pd = ["avers", "revers"].filter(s => r[s].print).map(s => `Druckfläche ${s === "avers" ? "Avers" : "Revers"} <b>${prLabel(r[s].print)}</b>`).join(" · ");
  $("info").innerHTML = `<b>Wert ${esc(v.v)}</b> · ${round ? `Ø ${de(D)} mm` : `${de(M.ow)} × ${de(M.oh)} mm`} · ${de(r.coin.T)} mm hoch · Mittelteil ${round ? `Ø ${de(M.bw, 2)}` : `${de(M.bw)} × ${de(M.bh)}`} mm${pd ? " · " + pd : ""}${ws} · <b>≈ ${de(g)} g gesamt</b> (Kunststoff ${de(gp)} g${gs ? ` + Stahl ${de(gs)} g` : ""})<br>${["avers", "revers"].map(s => r[s].faceDown ? `${s === "avers" ? "Avers" : "Revers"}: Druckfläche nach unten aufs Bett${r[s + "Inlay"] ? ", Einlage als zweite Farbe" : ""}.` : `${s === "avers" ? "Avers" : "Revers"}: Relief oben, Filamentwechsel ab ${de(r.coin.fieldZ + 0.02, 2)} mm.`).join(" ")}`;
  const w = [...new Set(r.warn)]; $("warns").innerHTML = w.map(x => `<div class="warn">${esc(x)}</div>`).join("");
}

// ---------------------------------------------------------------- Export
async function saveFile(filename, data) {
  const dl = await dlP;
  if (!dl) {
    // außerhalb von claude.ai (z. B. GitHub Pages): normaler Browser-Download
    const type = filename.endsWith(".zip") ? "application/zip" : filename.endsWith(".json") ? "application/json" : "application/octet-stream";
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000); status("Heruntergeladen."); return true;
  }
  try { await dl.save({ filename, data }); status("Gespeichert."); return true; }
  catch (err) { status({ declined: "Speichern abgebrochen.", rate_limited: "Bitte kurz warten und noch einmal versuchen.", host_unavailable: "Diese App kann keine Dateien speichern – im Browser öffnen." }[err?.code] || "Speichern nicht möglich."); return false; }
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return b => { let c = 0xffffffff; for (const x of b) c = t[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }; })();
async function uvPng(side, pr, dpi = 720) {
  const c = document.createElement("canvas"); c.width = Math.round(pr.w / 25.4 * dpi); c.height = Math.round(pr.h / 25.4 * dpi); drawUV(c.getContext("2d"), c.width, c.height, side, pr, false);
  const buf = new Uint8Array(await (await new Promise(r => c.toBlob(r, "image/png"))).arrayBuffer());
  const ch = new Uint8Array(21), dv = new DataView(ch.buffer), ppm = Math.round(dpi / 0.0254);
  dv.setUint32(0, 9); ch.set([0x70, 0x48, 0x59, 0x73], 4); dv.setUint32(8, ppm); dv.setUint32(12, ppm); ch[16] = 1; dv.setUint32(17, CRC(ch.subarray(4, 17)));
  const out = new Uint8Array(buf.length + 21); out.set(buf.subarray(0, 33)); out.set(ch, 33); out.set(buf.subarray(33), 54); return out;
}
function shapeSVG(pr) {
  const sp = p => "M" + p.map(([x, y]) => `${(x - pr.minx).toFixed(3)} ${(pr.miny + pr.h - y).toFixed(3)}`).join(" L") + " Z";
  const d = [pr.poly, ...(pr.holes || [])].map(sp).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${pr.w.toFixed(2)}mm" height="${pr.h.toFixed(2)}mm" viewBox="0 0 ${pr.w.toFixed(3)} ${pr.h.toFixed(3)}"><path d="${d}" fill="none" stroke="#000" stroke-width="0.1"/><path d="M${(pr.w / 2).toFixed(3)} ${(pr.h * .12).toFixed(3)} l-1 1.6 h2 z" fill="#000"/></svg>`;
}
function layoutSVG(info, pr, href) {
  const { W, H, pos } = info;
  let s = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W.toFixed(2)}mm" height="${H.toFixed(2)}mm" viewBox="0 0 ${W.toFixed(3)} ${H.toFixed(3)}">\n<defs><image id="m" width="${pr.w.toFixed(3)}" height="${pr.h.toFixed(3)}" href="${href}" xlink:href="${href}"/></defs>\n<g id="Umriss_nur_zur_Ausrichtung"><rect x="0.05" y="0.05" width="${(W - 0.1).toFixed(3)}" height="${(H - 0.1).toFixed(3)}" fill="none" stroke="#ff0000" stroke-width="0.1"/></g>\n<g id="Motive">`;
  for (const [x, y] of pos) s += `\n<use href="#m" xlink:href="#m" x="${(x + pr.minx + W / 2).toFixed(3)}" y="${(H / 2 - (y + pr.miny + pr.h)).toFixed(3)}"/>`;
  return s + "\n</g>\n</svg>";
}
function readme(list) {
  const c = cfg.coin;
  return `${cfg.name} – dreiteilige Münzen für den 3D-Druck
${"=".repeat(Math.max(10, cfg.name.length + 40))}

Werte: ${list.map(i => `${cfg.values[i].v} (${cfg.shape?.type && cfg.shape.type !== "circle" ? "" : "Ø "}${cfg.values[i].d} mm)`).join(", ")}${cfg.hole?.on ? (cfg.hole.shape === "washer" ? `\nLoch in der Mitte: rund, genau so groß wie das Scheibenloch (${[...new Set(core.plan(cfg).per.filter(Boolean).map(w => "Ø " + String(+w.id.toFixed(2)).replace(".", ",") + " mm"))].join(" / ") || "ohne Scheibe Ø " + cfg.hole.d + " mm"})${cfg.hole.bezel ? " mit Lochrand" : ""}. Kein Mittelzapfen – der Stahl ist im Loch sichtbar; 6 Rippen in der Tasche zentrieren die Scheibe (Scheibe mit leichtem Druck einlegen). Keine Passstifte: Avers und Revers nach Augenmaß ausrichten.` : `\nLoch in der Mitte: ${cfg.hole.shape === "square" ? "eckig, Kante" : "rund, Ø"} ${cfg.hole.d} mm${cfg.hole.bezel ? " mit Lochrand" : ""} – geht durch beide Hälften (und durch die Stahlscheibe).`) : ""}
Dicke ${core.plan(cfg).c.T.toFixed(2)} mm, Randbreite ${c.rimW} mm, Spiel ${c.fit} mm, Relief ${c.relief} mm.

Dateien je Wert
- *_rand.stl      Rand mit innerem V-Steg (flach drucken, Schicht 0,2 mm)
${["avers", "revers"].map(s => cfg[s].mode === "print"
  ? `- *_${s}_koerper.stl + *_${s}_einlage.stl  ${s === "avers" ? "obere" : "untere"} Hälfte mit UV-Druckfläche. Liegt schon richtig:\n                  Druckfläche nach UNTEN aufs Bett. Beide Dateien zusammen in Bambu Studio ziehen\n                  ("als ein Objekt mit mehreren Teilen laden"): Körper weiß, Einlage Metallfarbe.\n                  Ohne Rahmen/Bogentext gibt es nur *_${s}.stl.`
  : `- *_${s}.stl     ${s === "avers" ? "obere" : "untere"} Mittel-Hälfte, Rückseite aufs Bett, Relief oben`).join("\n")}
${cfg.tray.on ? "- *_schablone.stl UV-Druckschablone; Zapfen greifen in die Passstift-Löcher\n" : ""}- *_druckflaeche_*.svg  Umriss der Druckfläche in Originalgröße (mm) als Vorlage für eigene Motive
- *_uv_*.png      UV-Motiv auf den Umriss zugeschnitten, 720 dpi (Größe in der Datei hinterlegt)
- *_layout_*.svg  alle Motive an den Taschen der Schablone (optional; roter Umriss nur zum\n                  Ausrichten, vor dem Druck ausblenden). Kennt dein Programm keine SVG-<use>-\n                  Verweise, das PNG einzeln auf die Taschen setzen.

${(() => { const d = dens(), ok = WT.key === wkey(), rows = list.map(i => { const x = ok ? WT.v[i] : null, v = cfg.values[i]; if (!x || x.err) return null;
  const pl = x.cm3 * d; return `- Wert ${v.v} (${cfg.shape?.type && cfg.shape.type !== "circle" ? "" : "Ø "}${v.d} mm): ≈ ${de(pl + x.st)} g = Kunststoff ${de(pl)} g${x.st ? ` + Stahl ${x.w.n === 2 ? `2 × ${de(x.w.each)} = ` : ""}${de(x.st)} g` : ""}`; }).filter(Boolean);
  return rows.length ? `Gewicht je Münze (Kunststoff massiv mit ${String(d).replace(".", ",")} g/cm³ – Slicer meist 0–5 % weniger; Stahl aus den Scheibenmaßen, 7,85 g/cm³):\n${rows.join("\n")}\nZum Vergleich: ${REF_COINS.map(r => `${r.n} ${fx(r.g)} g`).join(" · ")} · Cartwheel-Penny 1797 28,35 g\n\n` : ""; })()}${(() => { const P = core.plan(cfg), used = {}; list.forEach(i => { const w = P.per[i]; if (w) used[w.key] = (used[w.key] || 0) + 1; });
  const k = Object.keys(used); if (!k.length) return "";
  const n = String(cfg.washer.count) === "2" ? 2 : 1;
  return `Stahlscheibe (Gewicht) – je Münze ${n} Stück:\n` + list.map(i => { const w = P.per[i]; return w ? `- Wert ${cfg.values[i].v}: ${w.name} – ${w.custom ? (w.shop || "eigene Scheibe") : "HORNBACH"}${w.art ? ", Art.-Nr. " + w.art : ""}${w.price ? ", " + w.price : ""}${w.url ? ", " + w.url : ""} – ${de(washerMass(w), 2)} g je Stück` : `- Wert ${cfg.values[i].v}: keine`; }).join("\n") + `\n  Ringtasche je Hälfte ${(P.per.find(Boolean).p).toFixed(2)} mm hoch (oben–unten), Münze ${P.c.T.toFixed(2)} mm dick.\n  Relief-Seiten: die Decke der Tasche wird gebrückt (Bambu-Standard). UV-Seiten: Tasche liegt oben, keine Brücke.\n  Scheibe vor dem Zusammenbau entfetten; ein Tropfen Kleber verhindert Klappern.\n\n`; })()}Drucktipps
${tipsText(true)}

Zusammenbau
${(() => { const hw = cfg.hole?.on && cfg.hole.shape === "washer", ws = core.plan(cfg).per.some(Boolean), two = String(cfg.washer.count) === "2";
  const pin = c.pins.on && !hw ? `Stück(e) 1,75-mm-Filament à ${(2 * c.pins.depth - 0.2).toFixed(1)} mm in das Loch / die Löcher des Avers stecken (sofern die Hälfte welche hat).` : (hw ? "Keine Passstifte (Loch wie Scheibenloch)." : "–");
  const wtx = !ws ? "" : "\n   " + (hw ? (two ? "Je eine Stahlscheibe mit leichtem Druck in die Ringtasche von Avers und Revers drücken" : "Stahlscheibe mit leichtem Druck in die Ringtasche des Avers drücken") + " – die 6 Rippen zentrieren sie, ihr Loch fluchtet dann mit dem Münzloch."
    : (two ? "Je eine Stahlscheibe in die Ringtasche von Avers und Revers legen (Zapfen durchs Loch)." : "Stahlscheibe in die Ringtasche des Avers legen (Zapfen durchs Loch)."));
  return `1. ${pin}${wtx}
2. Avers mit Motiv nach oben von oben in den Rand setzen – liegt auf dem Steg.
3. Tropfen Sekundenkleber auf die Rückseite des Avers.
4. Münze wenden, Revers von unten einsetzen und andrücken.${hw ? " Vorher so drehen, dass Avers und Revers zueinander passen." : ""}`; })()}

Erstellt mit dem Münz-Konfigurator. Einstellungen: einstellungen.json (dort wieder ladbar).
`;
}
async function exportZip() {
  if (!core) return;
  const list = exp.all ? cfg.values.map((_, i) => i) : [vi], zip = new JSZip(), base = slug(cfg.name);
  for (const i of list) {
    const v = cfg.values[i], tag = `${base}_${slug(v.v)}`;
    status(`Exportiere Wert ${v.v} …`); await new Promise(r => setTimeout(r, 30));
    const r = core.build(cfg, i, { rim: true, avers: true, revers: true, tray: cfg.tray.on }); wtStore(i, r);
    zip.file(`${tag}_rand.stl`, stlBinary(r.rim, tag + " rand"));
    for (const side of ["avers", "revers"]) {
      if (!r[side].faceDown) { zip.file(`${tag}_${side}.stl`, stlBinary(r[side], tag + " " + side)); continue; }
      const fz = r.coin.fieldZ, il = r[side + "Inlay"];
      if (il) { zip.file(`${tag}_${side}_koerper.stl`, stlBinary(flipForPrint(r[side], fz), tag + " " + side + " koerper")); zip.file(`${tag}_${side}_einlage.stl`, stlBinary(flipForPrint(il, fz), tag + " " + side + " einlage")); }
      else zip.file(`${tag}_${side}.stl`, stlBinary(flipForPrint(r[side], fz), tag + " " + side));
    }
    if (r.tray) zip.file(`${tag}_schablone.stl`, stlBinary(r.tray, tag + " schablone"));
    for (const side of ["avers", "revers"]) {
      const pr = r[side].print; if (!pr) continue;
      zip.file(`${tag}_druckflaeche_${side}.svg`, shapeSVG(pr));
      if (uvImg[side]) {
        const png = await uvPng(side, pr); zip.file(`${tag}_uv_${side}.png`, png, { compression: "STORE" });
        if (r.trayInfo) { let s = ""; for (let k = 0; k < png.length; k += 32768) s += String.fromCharCode.apply(null, png.subarray(k, k + 32768)); zip.file(`${tag}_layout_${side}.svg`, layoutSVG(r.trayInfo, pr, "data:image/png;base64," + btoa(s))); }
      }
    }
  }
  zip.file("einstellungen.json", JSON.stringify(cfg, null, 1)); zip.file("LIESMICH.txt", readme(list));
  status("ZIP wird gepackt …");
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 3 } });
  await saveFile(base + ".zip", blob);
}

// ---------------------------------------------------------------- Start
render();
loadUV("avers"); loadUV("revers");

(async () => {
  try {
    for (const k of Object.keys(FONTS)) fonts[k] = opentype.parse(b64buf(FONTS[k]));
    if (cfg.customFont?.b64) { try { fonts.custom = opentype.parse(b64buf(cfg.customFont.b64)); } catch (e) { } }
    const W = await Module({ wasmBinary: new Uint8Array(b64buf(WASM)) }); W.setup();
    core = createCore(W, fonts, MOTIFS);
    render(); schedule(0);
  } catch (err) { status("Rechenkern konnte nicht geladen werden."); console.error(err); }
})();
