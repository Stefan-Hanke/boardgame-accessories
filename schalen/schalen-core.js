// Schalen-Generator – Geometrie-Kern (ohne DOM). Nutzt manifold-3d (WASM).
// Jede Form ist konvex und wird als Hülle (hull) aus waagerechten Schnitten gebaut:
// so entstehen Rundungen an Boden, Oberkante und Fachböden ohne Stützen und exakt geschlossen.

export const DEFAULTS = {
  name: "Schale",
  shape: "rect",            // rect | round | hex
  W: 120, D: 70, Dm: 90,    // Außenmaße (mm); Dm = Durchmesser bzw. Schlüsselweite beim Sechseck
  H: 20, t: 1.8, f: 1.4,    // Höhe, Wand, Boden
  ro: 6,                    // Eckradius außen (Rechteck, Sechseck)
  rb: 1.5, rt: 0.6,         // Rundung Unterkante / Oberkante
  tp: 0,                    // Schräge der Außenwand in Grad
  cols: 3, rows: 1,         // Fächer im Rechteck
  n: 1, rot: 0,             // Sektoren bei rund/Sechseck, Drehung in Grad
  dt: 1.4,                  // Trennwanddicke
  hd: 100,                  // Trennwandhöhe in % der Fachtiefe
  rf: 10, ri: 6,            // Ausrollradius am Fachboden, Fach-Eckradius
  stack: { on: false, sh: 2, cl: 0.25 },
  grip: { on: false, r: 10 },
  color: "#c39a3e",
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ARC = 24;

// Konvexes Polygon aus Halbebenen n·p <= c (Sutherland–Hodgman)
function clip(planes) {
  let poly = [[-1e4, -1e4], [1e4, -1e4], [1e4, 1e4], [-1e4, 1e4]];
  for (const [nx, ny, c] of planes) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const A = poly[i], B = poly[(i + 1) % poly.length];
      const da = nx * A[0] + ny * A[1] - c, db = nx * B[0] + ny * B[1] - c;
      if (da <= 0) out.push(A);
      if ((da <= 0) !== (db <= 0)) { const s = da / (da - db); out.push([A[0] + s * (B[0] - A[0]), A[1] + s * (B[1] - A[1])]); }
    }
    poly = out; if (poly.length < 3) return [];
  }
  return poly;
}
const area = p => { let a = 0; for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length]; a += A[0] * B[1] - B[0] * A[1]; } return Math.abs(a) / 2; };

// Form = { planes, r }: Kern (Halbebenen um r eingerückt) plus Kreis r. Versatz d > 0 schrumpft.
function ring(shape, d, z, pts) {
  const k = Math.max(shape.r, d), rr = k - d, core = clip(shape.planes.map(([a, b, c]) => [a, b, c - k]));
  if (!core.length) return false;
  for (const [x, y] of core) {
    if (rr < 1e-4) { pts.push([x, y, z]); continue; }
    for (let i = 0; i < ARC; i++) { const a = i / ARC * 2 * Math.PI; pts.push([x + rr * Math.cos(a), y + rr * Math.sin(a), z]); }
  }
  return true;
}
const fits = (shape, d) => { const k = Math.max(shape.r, d), core = clip(shape.planes.map(([a, b, c]) => [a, b, c - k])); return core.length >= 3 && area(core) > 0.05; };
const steps = r => clamp(Math.ceil(r / 0.35), 3, 12);
const polyPlanes = (n, c, a0 = 0) => Array.from({ length: n }, (_, i) => { const a = a0 + i / n * 2 * Math.PI; return [Math.cos(a), Math.sin(a), c]; });

export function createCore(W) {
  const { Manifold } = W;
  const reg = [];
  const keep = m => { reg.push(m); return m; };
  const cleanup = () => { for (const o of reg) { try { o.delete(); } catch (e) { } } reg.length = 0; };
  const hull = pts => keep(Manifold.hull(pts));

  function outerShape(c) {
    if (c.shape === "round") return { planes: polyPlanes(128, c.Dm / 2), r: 0 };
    if (c.shape === "hex") { const a = c.Dm / 2; return { planes: polyPlanes(6, a, Math.PI / 6), r: clamp(c.ro, 0, a * 0.95) }; }
    return { planes: [[1, 0, c.W / 2], [-1, 0, c.W / 2], [0, 1, c.D / 2], [0, -1, c.D / 2]], r: clamp(c.ro, 0, Math.min(c.W, c.D) / 2 - 0.01) };
  }

  // Außenkörper: Unterkante rb, Oberkante rt, Schräge tn; off = zusätzlicher Einzug
  function body(S, z0, z1, rb, rt, tn, off) {
    const pts = [];
    if (rb > 0) { const n = steps(rb); for (let i = 0; i <= n; i++) { const p = i / n * Math.PI / 2, z = z0 + rb * (1 - Math.cos(p)); ring(S, off + rb * (1 - Math.sin(p)) - z * tn, z, pts); } }
    else ring(S, off - z0 * tn, z0, pts);
    if (rt > 0) { const n = steps(rt); for (let i = 0; i <= n; i++) { const p = i / n * Math.PI / 2, z = z1 - rt + rt * Math.sin(p); ring(S, off + rt * (1 - Math.cos(p)) - z * tn, z, pts); } }
    else ring(S, off - z1 * tn, z1, pts);
    return hull(pts);
  }

  // Hohlraum (Fach): Boden bei zb mit Ausrollradius rf, oben bis über H mit gerundeter Kante rt
  function cavity(S, zb, rf, H, rt, tn, off) {
    const lo = [], parts = [];
    if (rf > 0) { const n = steps(rf); for (let i = 0; i <= n; i++) { const p = i / n * Math.PI / 2, z = zb + rf * (1 - Math.cos(p)); ring(S, off + rf * (1 - Math.sin(p)) - z * tn, z, lo); } }
    else ring(S, off - zb * tn, zb, lo);
    const zt = H - rt;
    ring(S, off - zt * tn, zt, lo);
    if (rt <= 0) { ring(S, off - (H + 1) * tn, H + 1, lo); return hull(lo); }
    parts.push(hull(lo));
    const L = [], n = steps(rt);
    for (let i = 0; i <= n; i++) { const p = i / n * Math.PI / 2, z = zt + rt * Math.sin(p); L.push([off - rt * (1 - Math.cos(p)) - z * tn, z]); }
    L.push([off - rt - (H + 1) * tn, H + 1]);
    for (let i = 0; i < L.length - 1; i++) { const pts = []; ring(S, L[i][0], L[i][1], pts); ring(S, L[i + 1][0], L[i + 1][1], pts); parts.push(hull(pts)); }
    return keep(Manifold.union(parts));
  }

  function build(c) {
    const warns = [], tn = Math.tan(clamp(c.tp, 0, 30) * Math.PI / 180);
    const H = c.H, t = c.t, O = outerShape(c);
    const sh = c.stack.on ? c.stack.sh : 0, fe = sh + c.f;
    const rt = clamp(c.rt, 0, Math.min(t, c.dt) / 2 - 0.05) > 0 ? clamp(c.rt, 0, Math.min(t, c.dt) / 2 - 0.05) : 0;
    if (c.rt > rt + 1e-6) warns.push(`Rundung der Oberkante auf ${rt.toFixed(2).replace(".", ",")} mm begrenzt (höchstens halbe Wand- bzw. Trennwanddicke).`);
    if (H - fe < 2) throw new Error("Die Schale ist zu flach für Boden und Fuß.");
    const rb = clamp(c.rb, 0, Math.min((c.stack.on ? sh : H) - 0.05, 10));

    // Außenkörper
    let solid;
    if (c.stack.on) {
      const foot = body(O, 0, sh, rb, 0, tn, t + c.stack.cl);
      const up = body(O, sh, H, 0, rt, tn, 0);
      solid = keep(Manifold.union([foot, up]));
    } else solid = body(O, 0, H, rb, rt, tn, 0);

    // Fächer
    const inner = { planes: O.planes.map(([a, b, cc]) => [a, b, cc - t]), r: Math.max(O.r - t, 0) };
    const pockets = [];
    let info;
    if (c.shape === "rect") {
      const iw = c.W - 2 * t, id = c.D - 2 * t, cols = Math.max(1, c.cols | 0), rows = Math.max(1, c.rows | 0);
      const cw = (iw - (cols - 1) * c.dt) / cols, ch = (id - (rows - 1) * c.dt) / rows;
      if (cw < 3 || ch < 3) throw new Error("Zu viele Fächer für diese Größe.");
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
        const x0 = -iw / 2 + i * (cw + c.dt), x1 = x0 + cw, y0 = -id / 2 + j * (ch + c.dt), y1 = y0 + ch;
        const planes = [[1, 0, x1], [-1, 0, -x0], [0, 1, y1], [0, -1, -y0]];
        if (cols * rows === 1) pockets.push({ planes: inner.planes, r: Math.max(inner.r, Math.min(c.ri, cw / 2, ch / 2) - 0.01) });
        else {
          // Fächer an Außenecken folgen dem Außenradius
          pockets.push({ planes, r: clamp(c.ri, 0, Math.min(cw, ch) / 2 - 0.01) });
        }
      }
      info = { cell: [cw, ch], count: cols * rows };
    } else {
      const n = Math.max(1, c.n | 0), seg = 2 * Math.PI / n, a0 = (c.shape === "hex" ? 0 : Math.PI / 2) + (c.rot || 0) * Math.PI / 180;
      for (let s = 0; s < n; s++) {
        if (n === 1) { pockets.push({ planes: inner.planes, r: Math.max(inner.r, 0) }); break; }
        const A = a0 + s * seg, B = A + seg, h = c.dt / 2;
        const planes = [...inner.planes, [Math.sin(A), -Math.cos(A), -h], [-Math.sin(B), Math.cos(B), -h]];
        pockets.push({ planes, r: c.ri });
      }
      const ir = c.shape === "round" ? c.Dm / 2 - t : c.Dm / 2 - t;
      info = { inner: 2 * ir, count: n };
    }
    // Radien so begrenzen, dass jede Fachform noch existiert
    let rf = Math.min(c.rf, H - rt - fe - 0.3);
    for (const P of pockets) {
      while (P.r > 0 && !fits(P, 0)) P.r = Math.max(0, P.r - 0.25);
      if (!fits(P, 0)) throw new Error("Ein Fach ist zu klein – weniger Fächer oder dünnere Trennwände wählen.");
      while (rf > 0 && !fits(P, rf)) rf = Math.max(0, rf - 0.25);
    }
    if (rf < c.rf - 0.01) warns.push(`Ausrollradius auf ${rf.toFixed(1).replace(".", ",")} mm begrenzt (Fach zu schmal oder zu flach).`);
    const cuts = pockets.map(P => cavity(P, fe, Math.max(rf, 0), H, rt, tn, 0));

    // niedrigere Trennwände: Bereich über der Trennwand freiräumen
    let zd = fe + (H - fe) * clamp(c.hd, 0, 100) / 100;
    if (c.stack.on) zd = Math.min(zd, H - sh - 0.2);
    const multi = pockets.length > 1;
    if (multi && zd < H - 0.05) cuts.push(cavity({ planes: O.planes, r: O.r }, Math.max(zd, fe + 0.5), 0, H, rt, tn, t));
    if (multi && c.stack.on && c.hd >= 100) warns.push("Stapelbar: Trennwände sind um die Fußhöhe niedriger, damit die obere Schale aufsitzt.");

    // Griffmulden
    if (c.grip.on) {
      const gr = c.grip.r, zc = H + gr * 0.35, ex = H * tn - t / 2;
      const P = c.shape === "rect" ? [[c.W / 2 + ex, 0], [-c.W / 2 - ex, 0]] : c.shape === "round" ? [[c.Dm / 2 + ex, 0], [-c.Dm / 2 - ex, 0]] : [[0, c.Dm / 2 + ex], [0, -c.Dm / 2 - ex]];
      for (const [x, y] of P) cuts.push(keep(keep(Manifold.sphere(gr, 64)).translate([x, y, zc])));
    }
    const m = keep(solid.subtract(keep(Manifold.union(cuts))));
    const mesh = meshOf(m);
    const bb = m.boundingBox();
    cleanup();
    return { mesh, warns, info: { ...info, depth: H - fe, size: [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]], volume: mesh.volume, rf, zd } };
  }

  function meshOf(m) {
    const g = m.getMesh(), np = g.numProp, v = g.vertProperties, n = v.length / np, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { out[i * 3] = v[i * np]; out[i * 3 + 1] = v[i * np + 1]; out[i * 3 + 2] = v[i * np + 2]; }
    return { vert: out, tri: new Uint32Array(g.triVerts), volume: m.volume ? m.volume() : 0, genus: m.genus ? m.genus() : 0 };
  }

  return { build };
}

export function stlBinary(mesh, name = "schale") {
  const nt = mesh.tri.length / 3, buf = new ArrayBuffer(84 + nt * 50), dv = new DataView(buf), v = mesh.vert, t = mesh.tri;
  new Uint8Array(buf, 0, 80).set(new TextEncoder().encode(("Schalen-Generator " + name).slice(0, 79)));
  dv.setUint32(80, nt, true);
  let o = 84;
  for (let i = 0; i < nt; i++) {
    const a = t[i * 3] * 3, b = t[i * 3 + 1] * 3, c = t[i * 3 + 2] * 3;
    const ux = v[b] - v[a], uy = v[b + 1] - v[a + 1], uz = v[b + 2] - v[a + 2], wx = v[c] - v[a], wy = v[c + 1] - v[a + 1], wz = v[c + 2] - v[a + 2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true); o += 12;
    for (const p of [a, b, c]) { dv.setFloat32(o, v[p], true); dv.setFloat32(o + 4, v[p + 1], true); dv.setFloat32(o + 8, v[p + 2], true); o += 12; }
    dv.setUint16(o, 0, true); o += 2;
  }
  return buf;
}
