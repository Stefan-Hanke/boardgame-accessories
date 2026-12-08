import Module from "../manifold.js";
import { WASM } from "../assets.js";
import { createCore, DEFAULTS, stlBinary } from "./schalen-core.js";
import { setupWebMCP } from "./webmcp.js";

// ---------------------------------------------------------------- Vorlagen
const clone = o => JSON.parse(JSON.stringify(o));
const P = o => { const c = clone(DEFAULTS); for (const k in o) c[k] = (o[k] && typeof o[k] === "object") ? { ...c[k], ...o[k] } : o[k]; return c; };
const PRESETS = {
  muenzen3: ["Münzschale, 3 Fächer", P({ name: "Muenzschale", W: 120, D: 70, H: 20, cols: 3, rows: 1, rf: 10, ri: 6 })],
  token4: ["Token-Schale 2 × 2, stapelbar", P({ name: "Token-Schale", W: 90, D: 90, H: 18, cols: 2, rows: 2, rf: 8, ri: 5, stack: { on: true } })],
  rund: ["Ressourcenschale rund", P({ name: "Ressourcen", shape: "round", Dm: 80, H: 24, n: 1, rf: 14, tp: 4 })],
  hex6: ["Sechseck, 6 Fächer", P({ name: "Sechseck", shape: "hex", Dm: 100, H: 20, n: 6, ro: 4, rf: 6, ri: 3 })],
  karten: ["Kartenablage 63 × 88", P({ name: "Kartenablage", W: 72, D: 97, H: 22, t: 2, cols: 1, rows: 1, rf: 3, ri: 3, ro: 5, grip: { on: true, r: 12 } })],
};
const DEFAULT_PRESET = "muenzen3";
function normalize(c) { const d = clone(DEFAULTS); if (!c || typeof c !== "object") return d; for (const k in d) if (c[k] !== undefined) d[k] = (d[k] && typeof d[k] === "object") ? { ...d[k], ...c[k] } : c[k]; return d; }
const LS = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
// Mehrere Schalen als Tabs: { trays: [cfg, …], active }
const S0 = LS.get("sg.state");
let state = S0 && Array.isArray(S0.trays) && S0.trays.length
  ? { trays: S0.trays.map(normalize), active: Math.min(Math.max(S0.active | 0, 0), S0.trays.length - 1) }
  : { trays: [normalize(LS.get("sg.cfg") || PRESETS[DEFAULT_PRESET][1])], active: 0 };
let cfg = state.trays[state.active], core = null, last = null, timer = null, expAll = false, delArm = -1, delTimer = null;
const persist = () => LS.set("sg.state", state);

// ---------------------------------------------------------------- Helfer
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const de = (n, d = 1) => Number(n).toFixed(d).replace(".", ",");
const slug = s => (s || "schale").toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "schale";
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
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 1, 1, 5000);
const ctr = new THREE.OrbitControls(cam, renderer.domElement); ctr.enableDamping = true;
scene.add(new THREE.HemisphereLight(0xfff3dd, 0x2a1e14, 0.55));
const key = new THREE.DirectionalLight(0xffffff, 0.7); key.position.set(60, 120, 80); scene.add(key);
const rimL = new THREE.DirectionalLight(0xffd9a8, 0.45); rimL.position.set(-80, -20, -60); scene.add(rimL);
const plane = new THREE.Plane(new THREE.Vector3(0, 0, -1), 0);
const data = new THREE.Group(); data.rotation.x = -Math.PI / 2; scene.add(data);
const matA = new THREE.MeshPhongMaterial({ color: cfg.color, shininess: 45, specular: 0x3a3026 });
const matB = new THREE.MeshBasicMaterial({ color: 0xc8643a, side: THREE.BackSide });
let mesh = null, cut = false, camT = null, firstView = true, lastSize = 0, viewDir = [0.55, 0.75, 1];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

function show(r) {
  if (mesh) { mesh.children[0].geometry.dispose(); data.remove(mesh); }
  const m = r.mesh, pos = new Float32Array(m.tri.length * 3);
  for (let i = 0; i < m.tri.length; i++) { const k = m.tri[i] * 3; pos[i * 3] = m.vert[k]; pos[i * 3 + 1] = m.vert[k + 1]; pos[i * 3 + 2] = m.vert[k + 2]; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
  mesh = new THREE.Group(); mesh.add(new THREE.Mesh(g, matA), new THREE.Mesh(g, matB));
  mesh.position.z = -r.info.size[2] / 2; data.add(mesh);
  matA.color.set(cfg.color);
  const S = Math.max(...r.info.size);
  if (firstView || Math.abs(S - lastSize) > 0.15 * lastSize) { fly(...viewDir, firstView); firstView = false; }
  lastSize = S;
}
function camDir(x, y, z) { const S = last ? Math.hypot(...last.info.size) : 120, hf = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), r = S / 2 + 4; return new THREE.Vector3(x, y, z).normalize().multiplyScalar(r / Math.min(hf, hf * cam.aspect) * 1.02); }
function fly(x, y, z, now) { const to = camDir(x, y, z); ctr.target.set(0, 0, 0); if (now || still) { cam.position.copy(to); camT = null; } else camT = { from: cam.position.clone(), to, t0: performance.now() }; }
function setCut() { for (const m of [matA, matB]) { m.clippingPlanes = cut ? [plane] : []; m.needsUpdate = true; } }
const ro = new ResizeObserver(() => { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); }); ro.observe(view);
const press = id => { for (const b of ["v3d", "vtop"]) $(b).setAttribute("aria-pressed", b === id); };
$("v3d").onclick = () => { viewDir = [0.55, 0.75, 1]; press("v3d"); fly(...viewDir); };
$("vtop").onclick = () => { viewDir = [0, 1, 0.0001]; press("vtop"); fly(...viewDir); };
$("cut").onclick = e => { cut = !cut; e.currentTarget.setAttribute("aria-pressed", cut); setCut(); if (cut) { press(""); viewDir = [0.4, 0.6, 1]; fly(...viewDir); } };
(function tick(now) {
  requestAnimationFrame(tick);
  if (camT) { const u = Math.min((now - camT.t0) / 900, 1); cam.position.lerpVectors(camT.from, camT.to, 1 - Math.pow(1 - u, 3)); if (u >= 1) camT = null; }
  ctr.update(); renderer.render(scene, cam);
})(0);

// ---------------------------------------------------------------- Tabs
let ren = -1;
function renderTabs() {
  const n = state.trays.length;
  $("tabs").innerHTML = state.trays.map((t, i) => `<div class="tab${i === state.active ? " on" : ""}">${i === ren
    ? `<input class="tren" id="tren" value="${esc(t.name || "")}" maxlength="40" aria-label="Name der Schale">`
    : `<button type="button" role="tab" aria-selected="${i === state.active}" data-tab="${i}" title="Doppelklick: umbenennen">${esc(t.name || "Schale")}</button>`}${n > 1 && i !== ren ? `<button type="button" class="tx${delArm === i ? " arm" : ""}" data-del="${i}" aria-label="${esc(t.name || "Schale")} löschen" title="Löschen">${delArm === i ? "Löschen?" : "×"}</button>` : ""}</div>`).join("");
  const inp = $("tren"); if (inp) { inp.focus(); inp.select(); }
}
function rename(ok) {
  if (ren < 0) return;
  const v = $("tren")?.value.trim(), i = ren; ren = -1;
  if (ok && v) { state.trays[i].name = v; persist(); if (i === state.active) render(); }
  renderTabs();
}
function select(i) {
  state.active = Math.min(Math.max(i, 0), state.trays.length - 1); cfg = state.trays[state.active];
  matA.color.set(cfg.color); delArm = -1; ren = -1; render(); renderTabs(); persist(); schedule(0);
}
const freeName = base => { const names = new Set(state.trays.map(t => t.name)); if (!names.has(base)) return base; let k = 2; while (names.has(`${base} ${k}`)) k++; return `${base} ${k}`; };
$("tabs").addEventListener("dblclick", e => { const b = e.target.closest("[data-tab]"); if (b) { if (+b.dataset.tab !== state.active) select(+b.dataset.tab); ren = state.active; renderTabs(); } });
$("tabs").addEventListener("keydown", e => { if (e.target.id !== "tren") return; if (e.key === "Enter") rename(true); if (e.key === "Escape") rename(false); });
$("tabs").addEventListener("focusout", e => { if (e.target.id === "tren") rename(true); });
$("tabbar").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.add === "ren") { ren = state.active; renderTabs(); return; }
  if (b.dataset.tab) { if (+b.dataset.tab !== state.active) select(+b.dataset.tab); return; }
  if (b.dataset.add === "new") { const c = clone(PRESETS[DEFAULT_PRESET][1]); c.name = freeName("Schale"); state.trays.push(c); select(state.trays.length - 1); return; }
  if (b.dataset.add === "dup") { const c = clone(cfg); c.name = freeName(cfg.name + " Kopie"); state.trays.splice(state.active + 1, 0, c); select(state.active + 1); return; }
  if (b.dataset.del) {
    const i = +b.dataset.del; clearTimeout(delTimer);
    if (delArm !== i) { delArm = i; renderTabs(); delTimer = setTimeout(() => { delArm = -1; renderTabs(); }, 3000); return; }
    state.trays.splice(i, 1); select(i < state.active ? state.active - 1 : Math.min(state.active, state.trays.length - 1));
  }
});

// ---------------------------------------------------------------- Einstellungen
const isRect = () => cfg.shape === "rect";
const num = (p, label, unit, min, max, step, hint) => `<div class="f"><label for="f-${p}">${label}</label><div class="unit"><input type="number" id="f-${p}" data-p="${p}" value="${getP(cfg, p)}" min="${min}" max="${max}" step="${step}" inputmode="decimal">${unit ? `<i>${unit}</i>` : ""}<span class="stp"><button type="button" tabindex="-1" data-step="-1" data-for="f-${p}" aria-label="${label} verringern">−</button><button type="button" tabindex="-1" data-step="1" data-for="f-${p}" aria-label="${label} erhöhen">+</button></span></div>${hint ? `<p class="hint">${hint}</p>` : ""}</div>`;
const chk = (p, label) => `<label class="check"><input type="checkbox" data-p="${p}" ${getP(cfg, p) ? "checked" : ""}> ${label}</label>`;
const seg = (p, opts) => `<div class="seg" role="group">${opts.map(([v, l]) => `<button type="button" data-seg="${p}" data-v="${v}" aria-pressed="${getP(cfg, p) === v}">${l}</button>`).join("")}</div>`;
const OPEN = new Set(["vorlage", "form", "faecher", "export"]);
const sec = (id, title, body) => `<details class="sec" data-sec="${id}" ${OPEN.has(id) ? "open" : ""}><summary>${title}</summary><div class="body">${body}</div></details>`;

function render() {
  const r = isRect(), hex = cfg.shape === "hex";
  $("panel").innerHTML = [
    sec("vorlage", "Schale", `<div class="f"><label for="f-name">Name</label><input type="text" id="f-name" data-p="name" value="${esc(cfg.name)}" maxlength="40"></div><div class="f"><label for="preset">Vorlage laden</label><select id="preset"><option value="">– auswählen –</option>${Object.entries(PRESETS).map(([k, [n]]) => `<option value="${k}">${esc(n)}</option>`).join("")}</select></div>`),
    sec("form", "Form & Maße", `${seg("shape", [["rect", "Rechteck"], ["round", "Rund"], ["hex", "Sechseck"]])}
      ${r ? `<div class="row2">${num("W", "Breite", "mm", 20, 300, 1)}${num("D", "Tiefe", "mm", 20, 300, 1)}</div>`
        : num("Dm", hex ? "Schlüsselweite (über die Flächen)" : "Durchmesser", "mm", 20, 300, 1)}
      <div class="row2">${num("H", "Höhe gesamt", "mm", 6, 120, 0.5)}${r || hex ? num("ro", "Eckradius außen", "mm", 0, 60, 0.5) : ""}</div>`),
    sec("faecher", "Fächer", `${r ? `<div class="row2">${num("cols", "nebeneinander", "", 1, 12, 1)}${num("rows", "hintereinander", "", 1, 12, 1)}</div>`
        : `<div class="row2">${num("n", "Sektoren", "", 1, 12, 1)}${num("rot", "Drehung", "°", -180, 180, 5)}</div><p class="hint">Sektoren 1 = ein großes Fach.</p>`}
      <div class="row2">${num("dt", "Trennwand", "mm", 0.8, 6, 0.1)}${num("hd", "Trennwandhöhe", "%", 20, 100, 5)}</div>
      <div class="row2">${num("rf", "Ausrollradius am Boden", "mm", 0, 40, 0.5)}${num("ri", "Fach-Eckradius", "mm", 0, 30, 0.5)}</div>
      <p class="hint">Der Ausrollradius rundet den Übergang von Boden zu Wand. Groß gewählt lassen sich Münzen und Plättchen mit dem Finger herausschieben.</p>`),
    sec("wand", "Wände & Kanten", `<div class="row2">${num("t", "Wandstärke", "mm", 0.8, 8, 0.1)}${num("f", "Bodenstärke", "mm", 0.6, 8, 0.1)}</div>
      <div class="row2">${num("rb", "Rundung unten", "mm", 0, 10, 0.5)}${num("rt", "Rundung Oberkante", "mm", 0, 4, 0.1)}</div>
      ${num("tp", "Außenwand-Schräge", "°", 0, 20, 0.5, "Nach oben weiter werdende Außenwand, z. B. 3–5°.")}
      <p class="hint">Mit 0,4-mm-Düse: Wand 1,6 oder 2,0 mm ergibt saubere Linien (4 bzw. 5 Bahnen), Trennwand 1,2–1,6 mm.</p>`),
    sec("extras", "Stapeln & Griffmulden", `${chk("stack.on", "Stapelbar: Fuß greift in die Schale darunter")}
      ${cfg.stack.on ? `<div class="row2">${num("stack.sh", "Fußhöhe", "mm", 1, 8, 0.5)}${num("stack.cl", "Spiel", "mm", 0, 1, 0.05)}</div>` : ""}
      ${chk("grip.on", "Griffmulden an zwei Seiten")}
      ${cfg.grip.on ? num("grip.r", "Muldenradius", "mm", 4, 30, 0.5) : ""}`),
    sec("export", "Farbe & Export", `<div class="f"><label for="f-color">Vorschaufarbe</label><input type="color" id="f-color" data-p="color" value="${esc(cfg.color)}"></div>
      ${state.trays.length > 1 ? `<label class="check"><input type="checkbox" id="expall" ${expAll ? "checked" : ""}> Alle ${state.trays.length} Schalen in ein ZIP</label>` : ""}
      <button class="btn main" id="dl" type="button">ZIP mit STL speichern</button>
      <div class="row2"><button class="btn" id="dljson" type="button">Einstellungen sichern</button><label class="btn" style="display:flex;align-items:center;justify-content:center">Einstellungen laden<input type="file" id="ljson" accept=".json,application/json" hidden></label></div>`),
  ].join("");
  $("tipsbody").innerHTML = `<ul class="tips">${tips().map(t => `<li>${t}</li>`).join("")}</ul>`;
}
function tips() {
  return [
    "Mit dem Boden aufs Bett drucken, <b>ohne Stützen</b>. Alle Rundungen sind von unten aufgebaut.",
    "Schichthöhe 0,2 mm reicht. Bei großem Ausrollradius sehen 0,12–0,16 mm glatter aus.",
    "Wand- und Trennwandstärke als Vielfaches der Linienbreite wählen (0,4er-Düse: 1,2 / 1,6 / 2,0 mm), dann füllt der Slicer ohne Lücken.",
    cfg.stack.on ? `Stapelbar: Erst zwei flache Probestücke drucken. Klemmt der Fuß, <b>Spiel</b> erhöhen (aktuell ${de(cfg.stack.cl, 2)} mm).` : "",
    "Infill 15 % genügt, die meisten Teile sind ohnehin massiv aus Wänden.",
  ].filter(Boolean);
}

function info(r) {
  const I = r.info, S = I.size, g = I.volume / 1000 * 1.24;
  const fach = I.cell ? `${I.count} ${I.count === 1 ? "Fach" : "Fächer"} je <b>${de(I.cell[0])} × ${de(I.cell[1])} mm</b>` : `${I.count === 1 ? "1 Fach" : I.count + " Sektoren"}, innen <b>${cfg.shape === "hex" ? "SW" : "Ø"} ${de(I.inner)} mm</b>`;
  $("info").innerHTML = `<b>${de(S[0])} × ${de(S[1])} × ${de(S[2])} mm</b> · ${fach} · Fachtiefe <b>${de(I.depth)} mm</b>${I.rf ? ` · Ausrollradius ${de(I.rf)} mm` : ""} · <b>≈ ${de(g, 0)} g PLA</b> (massiv gerechnet) · ${(r.mesh.tri.length / 3).toLocaleString("de-DE")} Dreiecke`;
  $("warns").innerHTML = r.warns.map(x => `<div class="warn">${esc(x)}</div>`).join("");
}

function schedule(ms = 200) { clearTimeout(timer); status("rechnet …"); timer = setTimeout(rebuild, ms); }
function rebuild() {
  timer = null; if (!core) return;
  try { const r = core.build(cfg); last = r; show(r); info(r); status(""); persist(); }
  catch (err) { status(""); $("warns").innerHTML = `<div class="warn">${esc(err.message || "Fehler beim Rechnen – Werte prüfen.")}</div>`; console.error(err); }
}

$("panel").addEventListener("toggle", e => { const d = e.target.closest?.("details.sec"); if (d) d.open ? OPEN.add(d.dataset.sec) : OPEN.delete(d.dataset.sec); }, true);
$("panel").addEventListener("input", e => {
  const t = e.target, p = t.dataset.p;
  if (t.id === "expall") { expAll = t.checked; return; }
  if (!p) return;
  if (t.type === "checkbox") { setP(cfg, p, t.checked); render(); schedule(0); return; }
  if (t.type === "number") { const v = parseFloat(String(t.value).replace(",", ".")); if (!isFinite(v)) return; const lo = +t.min, hi = +t.max; setP(cfg, p, Math.min(hi, Math.max(lo, v))); schedule(); return; }
  setP(cfg, p, t.value);
  if (p === "name") renderTabs();
  if (p === "color") { matA.color.set(t.value); persist(); return; }
  persist();
});
$("panel").addEventListener("change", e => {
  const t = e.target;
  if (t.id === "preset" && PRESETS[t.value]) { const c = clone(PRESETS[t.value][1]); c.name = freeName(c.name); state.trays[state.active] = c; select(state.active); return; }
  if (t.id === "ljson" && t.files[0]) { const fr = new FileReader(); fr.onload = () => { try {
    const j = JSON.parse(fr.result);
    if (Array.isArray(j?.trays) && j.trays.length) state = { trays: j.trays.map(normalize), active: Math.min(Math.max(j.active | 0, 0), j.trays.length - 1) };
    else state.trays.push(normalize(j)), state.active = state.trays.length - 1;
    select(state.active);
  } catch (_) { status("Datei konnte nicht gelesen werden."); } }; fr.readAsText(t.files[0]); t.value = ""; }
});
$("panel").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.step) {
    const inp = $(b.dataset.for), st = +inp.step || 1, v = parseFloat(inp.value) || 0;
    const n = Math.min(+inp.max, Math.max(+inp.min, Math.round((v + st * +b.dataset.step) / st) * st));
    inp.value = +n.toFixed(4); inp.dispatchEvent(new Event("input", { bubbles: true })); return;
  }
  if (b.dataset.seg) { setP(cfg, b.dataset.seg, b.dataset.v); render(); schedule(0); return; }
  if (b.id === "dl") exportZip();
  if (b.id === "dljson") saveFile((state.trays.length > 1 ? "schalen" : slug(cfg.name)) + ".json", JSON.stringify(state, null, 1));
});

// ---------------------------------------------------------------- Export
async function saveFile(filename, data) {
  const dl = await dlP;
  if (!dl) {
    const type = filename.endsWith(".zip") ? "application/zip" : "application/json";
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob), a = document.createElement("a");
    a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000); status("Heruntergeladen."); setTimeout(() => status(""), 2500); return;
  }
  try { await dl.save({ filename, data }); status("Gespeichert."); setTimeout(() => status(""), 2500); }
  catch (err) { status({ declined: "Speichern abgebrochen.", rate_limited: "Bitte kurz warten und noch einmal versuchen.", host_unavailable: "Diese App kann keine Dateien speichern – im Browser öffnen." }[err?.code] || "Speichern nicht möglich."); }
}
function readme(items) {
  const one = ({ c, r, file }) => { const I = r.info, S = I.size; return `${c.name}
${"-".repeat(c.name.length)}
Datei: ${file}
Außenmaß: ${de(S[0])} × ${de(S[1])} × ${de(S[2])} mm
${I.cell ? `Fächer: ${I.count} je ${de(I.cell[0])} × ${de(I.cell[1])} mm` : `Fächer: ${I.count}, innen ${de(I.inner)} mm`}, Fachtiefe ${de(I.depth)} mm
Gewicht massiv gerechnet: ca. ${de(I.volume / 1000 * 1.24, 0)} g PLA
`; };
  return `Schalen-Generator
=================

${items.map(one).join("\n")}
Alle STL-Dateien liegen richtig: Boden aufs Bett, ohne Stützen.
einstellungen.json: alle Einstellungen, im Generator unter „Einstellungen laden“ wieder öffnen.

Drucktipps
${tips().map(t => "- " + t.replace(/<[^>]+>/g, "")).join("\n")}
`;
}
async function exportZip() {
  if (!core || !last) return;
  status("ZIP wird gepackt …");
  const all = expAll && state.trays.length > 1, list = all ? state.trays : [cfg], zip = new JSZip(), used = new Set(), items = [];
  try {
    for (const c of list) {
      const r = c === cfg ? last : core.build(c);
      let b = slug(c.name), k = 2; while (used.has(b)) b = `${slug(c.name)}-${k++}`; used.add(b);
      zip.file(`${b}.stl`, stlBinary(r.mesh, c.name)); items.push({ c, r, file: `${b}.stl` });
    }
  } catch (err) { status(""); $("warns").innerHTML = `<div class="warn">${esc("Export: " + (err.message || "Fehler beim Rechnen"))}</div>`; return; }
  zip.file("einstellungen.json", JSON.stringify(all ? state : { trays: [cfg], active: 0 }, null, 1));
  zip.file("LIESMICH.txt", readme(items));
  const blob = await zip.generateAsync({ type: "blob", compression: "DEFLATE", compressionOptions: { level: 3 } });
  await saveFile((all ? "schalen" : slug(cfg.name)) + ".zip", blob);
}

// ---------------------------------------------------------------- WebMCP (Werkzeuge für KI-Agenten im Browser)
const r1 = v => Math.round(v * 10) / 10;
function summary(i) {
  const c = state.trays[i]; let r = null, error = null;
  try { r = core.build(c); } catch (e) { error = e.message; }
  return {
    index: i, selected: i === state.active, settings: c, error,
    result: r && { size_mm: r.info.size.map(r1), compartments: r.info.count, compartment_mm: r.info.cell ? r.info.cell.map(r1) : null, inner_mm: r.info.inner ? r1(r.info.inner) : null, depth_mm: r1(r.info.depth), scoop_radius_mm: r1(r.info.rf), pla_g: Math.round(r.info.volume / 1000 * 1.24), warnings: r.warns },
  };
}
const merge = (c, p) => { for (const [k, v] of Object.entries(p || {})) { if (v && typeof v === "object") Object.assign(c[k], v); else c[k] = v; } return c; };
const need = () => { if (!core) throw new Error("Geometry engine is still loading, try again in a moment."); };
const api = {
  list() { need(); return state.trays.map((_, i) => summary(i)); },
  presets() { return Object.entries(PRESETS).map(([key, [title]]) => ({ key, title })); },
  add(preset, params) {
    need(); if (preset && !PRESETS[preset]) throw new Error("Unknown preset: " + preset);
    const c = merge(clone(PRESETS[preset || DEFAULT_PRESET][1]), params); c.name = freeName(params.name || (preset ? c.name : "Schale"));
    state.trays.push(c); select(state.trays.length - 1); return summary(state.active);
  },
  select(index, name) {
    need(); const i = Number.isInteger(index) ? index : state.trays.findIndex(t => t.name === name);
    if (i < 0 || i >= state.trays.length) throw new Error("No such tray"); select(i); return summary(i);
  },
  set(index, params) {
    need(); const i = Number.isInteger(index) ? index : state.active;
    if (i < 0 || i >= state.trays.length) throw new Error("No such tray");
    merge(state.trays[i], params); persist();
    if (i === state.active) { render(); renderTabs(); clearTimeout(timer); rebuild(); } else renderTabs();
    return summary(i);
  },
  async download(all) { need(); expAll = all && state.trays.length > 1; render(); await exportZip(); return { ok: true, note: "ZIP offered to the user for download." }; },
};

// ---------------------------------------------------------------- Start
render(); renderTabs();
(async () => {
  try {
    const W = await Module({ wasmBinary: new Uint8Array(b64buf(WASM)) }); W.setup();
    core = createCore(W); schedule(0);
    if (setupWebMCP(api)) console.info("WebMCP: Werkzeuge angemeldet");
  } catch (err) { status("Rechenkern konnte nicht geladen werden."); console.error(err); }
})();
