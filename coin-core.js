// Münz-Konfigurator – Geometrie-Kern (ohne DOM). Nutzt manifold-3d (WASM) und opentype.js.
// Alle Teile drucken stützenfrei: Rand mit innerem 45°-V-Steg, zwei Mittel-Hälften mit Rückenfase.

export const RHO_REF = 14 - 2.5 - 0.12; // Feldradius der 28-mm-Bezugsmünze, auf den sich die Layout-Maße beziehen

// Unterlegscheiben von HORNBACH (Reyher, galv. verzinkt). Dicke der Kotflügelscheiben 8,4×20/25 laut Normreihe 1,5 mm – nachmessen.
export const WASHERS = {
  "din125-8.4": { name: "DIN 125 Ø 8,4 – 16 × 1,6", od: 16, id: 8.4, t: 1.6, art: "10317026", price: "3,45 € / 100 St.", url: "https://www.hornbach.de/p/unterlegscheibe-reyher-din-125-o-8-4-mm-galv-verzinkt-100-stueck/10317026/" },
  "kfs-8.4x20": { name: "Kotflügelscheibe 8,4 × 20 × 1,5", od: 20, id: 8.4, t: 1.5, art: "10316644", price: "4,60 € / 100 St.", url: "https://www.hornbach.de/p/kotfluegelscheibe-reyher-8-4x20-mm-galv-verzinkt-100-stueck/10316644/" },
  "kfs-8.4x25": { name: "Kotflügelscheibe 8,4 × 25 × 1,5", od: 25, id: 8.4, t: 1.5, art: "10317045", price: "5,80 € / 100 St.", url: "https://www.hornbach.de/p/kotfluegelscheibe-reyher-8-4x25-mm-galv-verzinkt-100-stueck/10317045/" },
  "kfs-8.4x30": { name: "Kotflügelscheibe 8,4 × 30 × 1,5", od: 30, id: 8.4, t: 1.5, art: "10316525", price: "7,95 € / 100 St.", url: "https://www.hornbach.de/p/kotfluegelscheibe-reyher-8-4x30-mm-galv-verzinkt-100-stueck/10316525/" },
  "din125-13": { name: "DIN 125 Ø 13 – 24 × 2,5", od: 24, id: 13, t: 2.5, art: "10316724", price: "", url: "https://www.hornbach.de/p/unterlegscheibe-reyher-din-125-o-13-mm-galv-verzinkt-100-stueck/10316724/" },
};
// Gewicht einer Scheibe aus den Maßen (Stahl 7,85 g/cm³), in Gramm
export const washerMass = w => Math.PI / 4 * (w.od ** 2 - w.id ** 2) * w.t * 7.85e-3;
export const WASHER_AUTO = ["kfs-8.4x30", "kfs-8.4x25", "kfs-8.4x20", "din125-8.4"];
// Eigene Scheiben: { key, name, od, id, t, shop, art, url, auto }
export const customWasherOk = c => c && +c.od > 0 && +c.id > 0 && +c.t > 0 && +c.od >= +c.id + 2 && +c.od <= 80 && +c.t <= 8;
export const customWasherName = c => (c.name || "").trim() || `Eigene Scheibe ${String(+c.od).replace(".", ",")} × ${String(+c.id).replace(".", ",")} × ${String(+c.t).replace(".", ",")}`;
export function washersOf(cfg) {
  const t = { ...WASHERS };
  for (const c of cfg?.washer?.custom || []) if (c?.key && customWasherOk(c))
    t[c.key] = { name: customWasherName(c), od: +c.od, id: +c.id, t: +c.t, art: c.art || "", price: c.price || "", url: c.url || "", shop: c.shop || "", custom: true, auto: c.auto !== false };
  return t;
}
// Kandidaten für „Auto“: größte passende zuerst (bei gleichem Außen-Ø die schwerere)
export function washerAutoList(cfg) {
  const t = washersOf(cfg), keys = [...WASHER_AUTO, ...Object.keys(t).filter(k => t[k].custom && t[k].auto)];
  return keys.sort((a, b) => t[b].od - t[a].od || washerMass(t[b]) - washerMass(t[a]));
}

export const DEFAULTS = {
  name: "Eigene Münze",
  font: "bitter",
  coin: {
    T: 4.0, rimW: 2.5, ridgeH: 0.9, ridgeFlat: 0.3, fit: 0.12, fieldZ: 1.3, relief: 0.6,
    edgeChamfer: 0.4, boreChamfer: 0.3,
    reed: { on: true, pitch: 1.4, r: 0.4, depth: 0.3 },
    pins: { on: true, d: 1.95, depth: 0.9 },
    inlay: 0.4,
    segments: 200,
  },
  values: [
    { v: "1", d: 28, color: "#a8673a", w: "auto" },
    { v: "5", d: 32, color: "#aeb2b6", w: "auto" },
    { v: "10", d: 36, color: "#c39a3e", w: "auto" },
    { v: "20", d: 40, color: "#86693a", w: "auto" },
  ],
  colors: { field: "#2a221d", print: "#ece6d8" },
  avers: {
    mode: "relief", frame: "none", topText: "SPIELGELD", bottomText: "", arcSize: 2.35,
    sideDots: true, innerRing: false, content: "motif", motif: "fabrik",
    smallText: "", mainText: "", ornament: "none", emblem: "diamond",
  },
  revers: {
    mode: "relief", frame: "gear", topText: "", bottomText: "", arcSize: 2.35,
    sideDots: false, innerRing: false, content: "text", motif: "none",
    smallText: "TALER", mainText: "{wert}", ornament: "line", emblem: "diamond",
  },
  tray: { on: true, nx: 4, ny: 4 },
  // Form: circle | oval | rect | polygon | reuleaux; Größe je Wert = Außenmaß links–rechts
  shape: { type: "circle", aspect: 0.7, corner: 3, sides: 6, pointTop: false },
  // Loch in der Mitte: rund, eckig (Kantenlänge) oder "washer" = genau der Innen-Ø der Stahlscheibe; optional erhabener Lochrand
  hole: { on: false, shape: "round", d: 5, bezel: true },
  // Randkante: "reed" Riffel, "plain" glatt, "text" Kantenschrift
  edge: { mode: "reed", text: "{wert}", size: 2.4, depth: 0.4, raised: false, repeat: true, sep: "diamond" },
  // Stahlscheibe als Gewicht: Ringtasche in beiden Rückseiten, Mittelzapfen füllt das Scheibenloch
  washer: { on: true, count: "1", clear: 0.1, roof: 0.6, radial: 0.25, tMeasured: 0, idMeasured: 0, custom: [] },
  // Düse für Hälften und Kantenschrift: bestimmt Mindest-Schrifthöhe und Krümelprüfung
  print: { nozzle: "0.4", density: 1.24 },
};
// Grenzen je Düse (gemessen an Bitter/Poppins/Bonum): ab ~4,25 × Düse Versalhöhe keine Teile schmaler als 0,85 × Düse
export function nozzleLimits(cfg) {
  const nz = +(cfg?.print?.nozzle) || 0.4, de = v => String(+v.toFixed(2)).replace(".", ",");
  return { nz, minW: 0.85 * nz, dropW: 0.3 * nz, warnCap: 4.75 * nz, dropCap: 2.5 * nz, txt: `${de(nz)}er-Düse` };
}

export function createCore(W, fonts, motifs) {
  const { Manifold, CrossSection } = W;
  // ---- einfache Speicherverwaltung: alles Erzeugte wird nach jedem Bau gelöscht ----
  const reg = [];
  if (!W.__gc) {
    const wrap = (obj, names) => { for (const n of names) { const f = obj[n]; obj[n] = function (...a) { const r = f.apply(this, a); reg.push(r); return r; }; } };
    wrap(Manifold, ["cube", "cylinder", "extrude", "revolve", "union", "difference", "intersection", "hull"]);
    wrap(Manifold.prototype, ["add", "subtract", "intersect", "translate", "rotate", "scale", "mirror", "warp"]);
    wrap(CrossSection, ["square", "circle", "union", "difference", "intersection", "ofPolygons"]);
    wrap(CrossSection.prototype, ["add", "subtract", "intersect", "translate", "rotate", "scale", "mirror", "offset", "simplify", "decompose"]);
    W.__gc = true;
  }
  const cleanup = () => { for (const o of reg) { try { Array.isArray(o) ? o.forEach(e => e.delete()) : o.delete(); } catch (e) { } } reg.length = 0; };
  const CS = (polys, rule = "EvenOdd") => { const c = new CrossSection(polys, rule); reg.push(c); return c; };

  // ---- 2D-Grundformen ----
  const SEG = 96;
  const circle = (r, x = 0, y = 0) => CrossSection.circle(r, SEG).translate([x, y]);
  const ring = (r1, r2) => circle(r2).subtract(circle(r1));
  const box = (x0, y0, x1, y1) => CS([[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]]);
  const U = (list) => { const l = list.filter(Boolean); return l.length ? CrossSection.union(l) : null; };
  const stroke = (x0, y0, x1, y1, w) => {
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L * w / 2, ny = dx / L * w / 2;
    return CS([[[x0 + nx, y0 + ny], [x1 + nx, y1 + ny], [x1 - nx, y1 - ny], [x0 - nx, y0 - ny]]]);
  };

  // ---- Schrift ----
  const gcache = new Map();
  function fontOf(key) { return fonts[key] || fonts.bitter; }
  function capRatio(font) {
    if (font.__cap) return font.__cap;
    const bb = font.charToGlyph("H").getBoundingBox();
    font.__cap = (bb.y2 || bb.yMax || 0.7 * font.unitsPerEm) / font.unitsPerEm;
    return font.__cap;
  }
  // Glyph in Einheiten "Versalhöhe = 1": Konturen + Vorschub
  function glyphUnit(fkey, ch) {
    const k = fkey + "\u0000" + ch;
    if (gcache.has(k)) return gcache.get(k);
    const font = fontOf(fkey), em = 1 / capRatio(font);
    let res;
    if (ch === " ") res = { c: [], adv: 0.28 * em };
    else if (ch === "–" || ch === "-") { const w = 0.55; res = { c: [[[0.08, 0.36], [0.08 + w, 0.36], [0.08 + w, 0.62], [0.08, 0.62]]], adv: w + 0.16, bar: true }; }
    else {
      const g = font.charToGlyph(ch), p = g.getPath(0, 0, em), c = []; let cur = null, lx = 0, ly = 0;
      for (const cmd of p.commands) {
        if (cmd.type === "M") { if (cur && cur.length > 2) c.push(cur); cur = [[cmd.x, -cmd.y]]; lx = cmd.x; ly = cmd.y; }
        else if (cmd.type === "L") { cur.push([cmd.x, -cmd.y]); lx = cmd.x; ly = cmd.y; }
        else if (cmd.type === "Q") { for (let i = 1; i <= 6; i++) { const t = i / 6, a = (1 - t) ** 2, b = 2 * (1 - t) * t, d = t * t; cur.push([a * lx + b * cmd.x1 + d * cmd.x, -(a * ly + b * cmd.y1 + d * cmd.y)]); } lx = cmd.x; ly = cmd.y; }
        else if (cmd.type === "C") { for (let i = 1; i <= 8; i++) { const t = i / 8, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, d = 3 * (1 - t) * t * t, e = t ** 3; cur.push([a * lx + b * cmd.x1 + d * cmd.x2 + e * cmd.x, -(a * ly + b * cmd.y1 + d * cmd.y2 + e * cmd.y)]); } lx = cmd.x; ly = cmd.y; }
        else if (cmd.type === "Z") { if (cur && cur.length > 2) c.push(cur); cur = null; }
      }
      if (cur && cur.length > 2) c.push(cur);
      res = { c, adv: g.advanceWidth * em / font.unitsPerEm };
    }
    gcache.set(k, res);
    return res;
  }
  function glyphCS(fkey, ch, cap) {
    const g = glyphUnit(fkey, ch);
    if (!g.c.length) return { cs: null, adv: g.adv * cap };
    if (g.bar) { const c = g.c[0].map(([x, y]) => [x * cap, y < 0.5 ? 0.36 * cap : 0.36 * cap + Math.max(0.6, 0.26 * cap)]); return { cs: CS([c]), adv: g.adv * cap }; }
    // TrueType-Konturen können sich überlappen (z. B. instanziierte Variable Fonts): Nonzero-Regel wie im Font
    return { cs: CS(g.c.map(r => r.map(([x, y]) => [x * cap, y * cap])), "NonZero"), adv: g.adv * cap };
  }
  function textLine(fkey, s, cap, track = 0.15) {
    let x = 0; const parts = [];
    for (const ch of s) { const { cs, adv } = glyphCS(fkey, ch, cap); if (cs) parts.push(cs.translate([x, 0])); x += adv + track; }
    const u = U(parts); if (!u) return null;
    const b = u.bounds();
    return u.translate([-(b.min[0] + b.max[0]) / 2, -cap / 2]);
  }
  function textArc(fkey, s, cap, r, centerDeg, track, bottom) {
    const gl = [...s].map(ch => glyphCS(fkey, ch, cap));
    const total = gl.reduce((a, g) => a + g.adv, 0) + track * (gl.length - 1);
    const rMid = bottom ? r - cap / 2 : r + cap / 2, span = total / rMid, parts = [];
    let cum = 0;
    for (const g of gl) {
      const c = cum + g.adv / 2;
      const th = bottom ? centerDeg * Math.PI / 180 - span / 2 + c / rMid : centerDeg * Math.PI / 180 + span / 2 - c / rMid;
      const rot = th * 180 / Math.PI + (bottom ? 90 : -90);
      if (g.cs) parts.push(g.cs.translate([-g.adv / 2, 0]).rotate(rot).translate([r * Math.cos(th), r * Math.sin(th)]));
      cum += g.adv + track;
    }
    return { cs: U(parts), spanDeg: span * 180 / Math.PI };
  }

  // ---- Zierformen ----
  function emblem(kind, x, y, s) {
    let e = null;
    if (kind === "rose") e = U([circle(0.5 * s), ...[0, 1, 2, 3, 4].map(k => { const a = (90 + 72 * k) * Math.PI / 180; return circle(0.42 * s, 0.5 * s * Math.cos(a), 0.5 * s * Math.sin(a)); })]);
    else if (kind === "star") { const p = []; for (let k = 0; k < 10; k++) { const r = (k % 2 ? 0.45 : 1.05) * s, a = (90 + 36 * k) * Math.PI / 180; p.push([r * Math.cos(a), r * Math.sin(a)]); } e = CS([p]); }
    else if (kind === "diamond") e = box(-0.6 * s, -0.6 * s, 0.6 * s, 0.6 * s).rotate(45);
    else if (kind === "dot") e = circle(0.55 * s);
    return e ? e.translate([x, y]) : null;
  }
  // ---- Umriss / Form ----
  const SEGS = 192;
  const polyArea = p => { let a = 0; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; a += x1 * y2 - x2 * y1; } return a / 2; };
  function polyOf(cs) {
    let best = null, ba = 0;
    for (const p of cs.toPolygons()) { const a = Math.abs(polyArea(p)); if (a > ba) { ba = a; best = p; } }
    if (!best) return [];
    const pts = best.map(v => [v[0], v[1]]); if (polyArea(pts) < 0) pts.reverse(); return pts;
  }
  function inradius(poly) {
    let m = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const [ax, ay] = poly[i], [bx, by] = poly[(i + 1) % poly.length], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2)); m = Math.min(m, Math.hypot(ax + t * dx, ay + t * dy));
    }
    return m;
  }
  const fitW = (cs, D) => { const b = cs.bounds(), f = D / (b.max[0] - b.min[0]); return cs.scale([f, f]); };
  function shapeBase(cfg, D) {
    const S = cfg.shape || {}, asp = Math.max(0.25, +S.aspect || 1);
    if (S.type === "oval") return CrossSection.circle(1, SEGS).scale([D / 2, D * asp / 2]);
    if (S.type === "rect") {
      const w = D, h = D * asp, r = Math.max(0, Math.min(+S.corner || 0, w / 2 - 0.5, h / 2 - 0.5));
      const c0 = CrossSection.square([w - 2 * r, h - 2 * r], true);
      return r > 0 ? c0.offset(r, "Round", 2, SEGS) : c0;
    }
    if (S.type === "polygon" || S.type === "reuleaux") {
      let n = Math.max(3, Math.min(16, Math.round(+S.sides || 6)));
      if (S.type === "reuleaux" && n % 2 === 0) n += 1;
      const a0 = 90 + (S.type === "polygon" && !S.pointTop ? 180 / n : 0), vs = [];
      for (let i = 0; i < n; i++) { const a = (a0 + 360 * i / n) * Math.PI / 180; vs.push([Math.cos(a), Math.sin(a)]); }
      if (S.type === "reuleaux") {
        // Gleichdick: Schnitt von n Kreisen (Mittelpunkt je Ecke, Radius = Breite D)
        const Rc = D / (2 * Math.cos(Math.PI / (2 * n)));
        let cs = null;
        for (const [x, y] of vs) { const c = CrossSection.circle(D, SEGS * 3).translate([x * Rc, y * Rc]); cs = cs ? cs.intersect(c) : c; }
        const r = Math.max(0, Math.min(+S.corner || 0, D / 6));
        return r > 0 ? fitW(cs.offset(-r, "Round", 2, SEGS).offset(r, "Round", 2, SEGS), D) : cs;
      }
      const xs = vs.map(v => v[0]), sc = D / (Math.max(...xs) - Math.min(...xs));
      let cs = CS([vs.map(([x, y]) => [x * sc, y * sc])]);
      const r = Math.max(0, Math.min(+S.corner || 0, D / 4));
      if (r > 0) cs = fitW(cs.offset(-r, "Round", 2, SEGS).offset(r, "Round", 2, SEGS), D);
      return cs;
    }
    return CrossSection.circle(D / 2, SEGS);
  }
  // Umriss mit Versatz d (positiv = nach außen)
  function outlineFn(cfg, D) {
    const S = cfg.shape || {};
    if (!S.type || S.type === "circle") return d => CrossSection.circle(D / 2 + d, SEGS);
    const base = shapeBase(cfg, D), cache = new Map();
    return d => { const k = d.toFixed(4); if (!cache.has(k)) cache.set(k, Math.abs(d) < 1e-9 ? base : base.offset(d, "Round", 2, SEGS)); return cache.get(k); };
  }
  // Pfad entlang eines Umrisses (gegen den Uhrzeigersinn), gleichmäßig abgetastet
  function pathOf(poly) {
    const n = poly.length, L = [0];
    for (let i = 0; i < n; i++) { const a = poly[i], b = poly[(i + 1) % n]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const len = L[n], m = Math.max(96, Math.ceil(len / 0.2)), P = [];
    let j = 0;
    for (let q = 0; q < m; q++) {
      const s = q * len / m; while (j < n - 1 && L[j + 1] < s) j++;
      const a = poly[j], b = poly[(j + 1) % n], u = (s - L[j]) / ((L[j + 1] - L[j]) || 1);
      P.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]);
    }
    const Tn = P.map((_, q) => { const a = P[(q - 2 + m) % m], b = P[(q + 2) % m], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; });
    const at = s => {
      s = ((s % len) + len) % len; const x = s / len * m, q = Math.floor(x) % m, r = x - Math.floor(x), q2 = (q + 1) % m;
      const p = [P[q][0] + (P[q2][0] - P[q][0]) * r, P[q][1] + (P[q2][1] - P[q][1]) * r];
      let t = [Tn[q][0] * (1 - r) + Tn[q2][0] * r, Tn[q][1] * (1 - r) + Tn[q2][1] * r]; const l = Math.hypot(t[0], t[1]) || 1; t = [t[0] / l, t[1] / l];
      return { p, t, n: [t[1], -t[0]] };
    };
    const pick = (score) => { let best = 0; for (let q = 1; q < m; q++) if (score(P[q]) > score(P[best]) + 1e-9) best = q; return best; };
    const iTop = pick(p => p[1] * 1000 - Math.abs(p[0])), iBot = pick(p => -p[1] * 1000 - Math.abs(p[0]));
    const iL = pick(p => -p[0] * 1000 - Math.abs(p[1])), iR = pick(p => p[0] * 1000 - Math.abs(p[1]));
    return { len, at, sTop: iTop * len / m, sBot: iBot * len / m, left: P[iL], right: P[iR] };
  }
  function textPath(fkey, s, cap, P, sCenter, dir, track) {
    const gl = [...s].map(ch => glyphCS(fkey, ch, cap)), total = gl.reduce((a, g) => a + g.adv, 0) + track * (gl.length - 1), parts = [];
    let cum = 0;
    for (const g of gl) {
      const c = cum + g.adv / 2, { p, t } = P.at(sCenter + dir * (c - total / 2)), ang = Math.atan2(dir * t[1], dir * t[0]) * 180 / Math.PI;
      if (g.cs) parts.push(g.cs.translate([-g.adv / 2, -cap / 2]).rotate(ang).translate(p));
      cum += g.adv + track;
    }
    return { cs: U(parts), len: total };
  }
  function gearAlong(F, k) {
    const band = F(1.45 * k).subtract(F(2.35 * k)), P = pathOf(polyOf(F(1.55 * k))), parts = [band];
    const n = Math.max(8, Math.round(P.len / (2.17 * k))), wb = 1.15 * k, wt = 0.75 * k, H = 1.0 * k;
    for (let i = 0; i < n; i++) {
      const { p, t, n: no } = P.at(i * P.len / n), pt = (u, v) => [p[0] + u * t[0] + v * no[0], p[1] + u * t[1] + v * no[1]];
      parts.push(CS([[pt(-wb / 2, 0), pt(wb / 2, 0), pt(wt / 2, H), pt(-wt / 2, H)]]));
    }
    return U(parts);
  }

  // ---- Seite (Avers/Revers) in 2D – entlang des Umrisses ----
  function face2D(face, M, value, fkey, warn, label) {
    const rho = M.rho, k = rho / RHO_REF, parts = [], F = M.face, pathAt = d => pathOf(polyOf(F(d))), NL = M.NL;
    let rc = 0.55 * k;
    if (face.frame === "gear") { parts.push(gearAlong(F, k)); rc = 2.8 * k; }
    else if (face.frame === "ring") { parts.push(F(0.6 * k).subtract(F(1.25 * k))); rc = 1.7 * k; }
    else if (face.frame === "beads") {
      const P = pathAt(1.0 * k), n = Math.max(6, Math.round(P.len / (1.45 * k)));
      for (let i = 0; i < n; i++) { const { p } = P.at(i * P.len / n); parts.push(circle(0.42 * k, p[0], p[1])); }
      rc = 1.82 * k;
    }
    const sub = s => (s || "").replaceAll("{wert}", value);
    const top = sub(face.topText).trim(), bot = sub(face.bottomText).trim();
    if (top || bot) {
      const capT = face.arcSize * k, capB = 0.9 * face.arcSize * k;
      if (capB < NL.warnCap) warn.push(`${label}: Bogenschrift nur ${capB.toFixed(1).replace(".", ",")} mm hoch – mit ${NL.txt} unsauber.`);
      if (top) { const P = pathAt(rc + 0.2 * k + capT / 2), t = textPath(fkey, top, capT, P, P.sTop, -1, 0.22 * k); if (t.cs) parts.push(t.cs); if (t.len > 0.48 * P.len) warn.push(`${label}: Text oben ist zu lang.`); }
      if (bot) { const P = pathAt(rc + 0.2 * k + capB / 2), t = textPath(fkey, bot, capB, P, P.sBot, 1, 0.18 * k); if (t.cs) parts.push(t.cs); if (t.len > 0.42 * P.len) warn.push(`${label}: Text unten ist zu lang.`); }
      if (face.sideDots && top && bot) { const P = pathAt(rc + 0.35 * k + capT / 2); parts.push(circle(0.5 * k, ...P.left), circle(0.5 * k, ...P.right)); }
      rc += 0.2 * k + capT + 0.45 * k;
    }
    if (face.innerRing) { parts.push(F(rc).subtract(F(rc + 0.55 * k))); rc += 0.9 * k; }
    const I = F(rc), Ip = polyOf(I), rI = inradius(Ip), Ib = I.bounds(), bw = Ib.max[0] - Ib.min[0];
    let print = null;
    if (face.mode === "print") print = { poly: Ip, minx: Ib.min[0], miny: Ib.min[1], w: bw, h: Ib.max[1] - Ib.min[1], round: !(M.shape?.type) || M.shape.type === "circle" };
    else if (face.content === "motif" && motifs[face.motif]) {
      const m = motifs[face.motif], s = rI / m.r;
      parts.push(CS(m.rings).scale([s, s]).intersect(I));
    } else if (face.content === "text" && M.hole) {
      // Lochmünze: kleine Zeile über dem Loch, Haupttext darunter
      const u = rI / 8.58, small = sub(face.smallText).trim(), main = sub(face.mainText).trim();
      const hc = M.holeR + HOLE_CLEAR + (M.bezel ? BEZEL : 0) + 0.4, band = rI - hc, yc = (hc + rI) / 2;
      const chord = y => 2 * Math.sqrt(Math.max(0, (rI - 0.6 * u) ** 2 - y * y)) * 0.9;
      if (band < 2) warn.push(`${label}: Zwischen Loch und Rand ist kaum Platz für Text.`);
      if (main) {
        let cap = Math.min(0.72 * band, 6.6 * u), t = null;
        for (let i = 0; i < 12; i++) { t = textLine(fkey, main, cap, 0.15 * u); const bb = t.bounds(), w = bb.max[0] - bb.min[0], maxW = chord(yc + cap / 2); if (w <= maxW) break; cap *= Math.max(0.6, maxW / w * 0.98); }
        if (cap < NL.dropCap) warn.push(`${label}: Haupttext weggelassen – zwischen Loch und Rand wäre er nur ${cap.toFixed(1).replace(".", ",")} mm hoch und fiele mit ${NL.txt} beim Slicen weg.`);
        else parts.push(t.translate([0, -yc]));
      }
      if (small) {
        let cap = Math.min(0.6 * band, 2.4 * u), t = null;
        for (let i = 0; i < 12; i++) { t = textLine(fkey, small, cap, 0.3 * u); const bb = t.bounds(), w = bb.max[0] - bb.min[0], maxW = chord(yc + cap / 2); if (w <= maxW) break; cap *= Math.max(0.6, maxW / w * 0.98); }
        if (cap < NL.dropCap) warn.push(`${label}: kleine Zeile weggelassen – über dem Loch wäre sie nur ${cap.toFixed(1).replace(".", ",")} mm hoch und fiele mit ${NL.txt} beim Slicen weg.`);
        else { parts.push(t.translate([0, yc])); if (cap < NL.warnCap) warn.push(`${label}: kleine Zeile nur ${cap.toFixed(1).replace(".", ",")} mm hoch – mit ${NL.txt} unsauber.`); }
      }
    } else if (face.content === "text") {
      const u = rI / 8.58, small = sub(face.smallText).trim(), main = sub(face.mainText).trim();
      const orn = face.ornament === "line";
      if (small) { const t = textLine(fkey, small, 1.95 * u, 0.35 * u); if (t) parts.push(t.translate([0, 4.35 * u])); if (1.95 * u < NL.warnCap) warn.push(`${label}: kleine Zeile nur ${(1.95 * u).toFixed(1).replace(".", ",")} mm hoch – mit ${NL.txt} unsauber.`); }
      if (main) {
        const maxW = (bw - 2.0 * u) * 0.86 * ((small || orn) ? 1 : 1.05), maxC = (small || orn) ? 6.6 * u : 8.6 * u;
        let cap = maxC, t = null;
        for (let i = 0; i < 12; i++) { t = textLine(fkey, main, cap, 0.15 * u); const b = t.bounds(); const w = b.max[0] - b.min[0]; if (w <= maxW) break; cap *= Math.max(0.6, maxW / w * 0.98); }
        parts.push(t.translate([0, (small || orn) ? -0.9 * u : 0]));
      }
      if (orn) parts.push(stroke(-3.8 * u, -5.3 * u, -1.25 * u, -5.3 * u, 0.5 * u), stroke(1.25 * u, -5.3 * u, 3.8 * u, -5.3 * u, 0.5 * u), emblem(face.emblem, 0, -5.3 * u, u));
      else if (face.emblem !== "none" && !main) parts.push(emblem(face.emblem, 0, 0, 3 * u));
    }
    let cs = U(parts);
    if (M.hole) {
      const keep = M.hole(HOLE_CLEAR + (M.bezel ? BEZEL : 0) + 0.3);
      if (cs && face.mode !== "print" && face.content !== "text" && cs.intersect(keep).area() > 1.0) warn.push(`${label}: ${face.content === "motif" ? "Motiv" : "Text"} wird vom Loch angeschnitten.`);
      if (cs) cs = cs.subtract(M.hole(HOLE_CLEAR + (M.bezel ? BEZEL + 0.3 : 0)));
      if (M.bezel) cs = U([cs, M.hole(HOLE_CLEAR + BEZEL).subtract(M.hole(HOLE_CLEAR))]);
      if (print) print.holes = [polyOf(M.hole(M.bezel ? HOLE_CLEAR + BEZEL + 0.3 : 0.3))];
    }
    if (cs) cs = cs.intersect(F(0.05));
    if (cs && !cs.isEmpty()) {
      // Krümelprüfung: Teile, die überall schmaler sind als die Düse sauber druckt
      const pcs = cs.decompose(), thin = pcs.filter(q => q.offset(-NL.minW / 2, "Round", 2, 24).isEmpty());
      if (thin.length) {
        const gone = thin.filter(q => q.offset(-NL.dropW / 2, "Round", 2, 24).isEmpty());
        if (gone.length) cs = U(pcs.filter(q => !gone.includes(q)));
        const de = v => String(+v.toFixed(2)).replace(".", ",");
        const rest = thin.filter(q => !gone.includes(q)), fine = NL.nz > 0.25 && rest.every(q => !q.offset(-0.085, "Round", 2, 24).isEmpty());
        if (rest.length) warn.push(`${label}: ${rest.length} ${rest.length === 1 ? "Detail ist" : "Details sind"} schmaler als ${de(NL.minW)} mm – druckt mit ${NL.txt} nur als dünne Linie. ${fine ? "Mit 0,2er-Düse wäre es sauber." : "Text oder Motiv größer machen."}`);
        if (gone.length) warn.push(`${label}: ${gone.length} ${gone.length === 1 ? "winziges Detail" : "winzige Details"} unter ${de(NL.dropW)} mm entfernt – ${gone.length === 1 ? "es fiele" : "sie fielen"} beim Slicen ohnehin weg.`);
      }
    }
    return { cs, print, rI };
  }

  // ---- Loch ----
  const holeOn = cfg => !!(cfg.hole && cfg.hole.on && +cfg.hole.d > 0.5);
  const holeR = cfg => holeOn(cfg) ? (cfg.hole.shape === "square" ? +cfg.hole.d / Math.SQRT2 : +cfg.hole.d / 2) : 0;
  function holeCS(cfg, extra = 0) {
    const d = +cfg.hole.d;
    if (cfg.hole.shape === "square") { const q = CrossSection.square([d, d], true); return extra > 0 ? q.offset(extra, "Round", 2, 48) : q; }
    return CrossSection.circle(d / 2 + extra, 96);
  }
  const HOLE_CLEAR = 0.6, BEZEL = 0.8, RIBS = 6, RIB_R = 0.8;
  // "wie Scheibenloch": je Wert rundes Loch mit genau dem Innen-Ø der Scheibe dieses Werts
  function holeFor(cfg, w, warn, label) {
    if (!(cfg.hole && cfg.hole.on && cfg.hole.shape === "washer")) return cfg;
    if (w) return { ...cfg, hole: { ...cfg.hole, shape: "round", d: w.id, washer: true } };
    warn.push(`${label}: ohne Stahlscheibe – Loch bekommt den eingestellten Ø ${String(cfg.hole.d).replace(".", ",")} mm.`);
    return { ...cfg, hole: { ...cfg.hole, shape: "round" } };
  }

  // ---- 3D ----
  function metricsFor(cfg, D) {
    const out = outlineFn(cfg, D), rw = cfg.coin.rimW, e = cfg.coin.fit, Fc = out(-rw - e), b = Fc.bounds(), ob = out(0).bounds();
    const hc = new Map(), holeRv = holeR(cfg), hole = holeOn(cfg) ? (x => { const k = x.toFixed(3); if (!hc.has(k)) hc.set(k, holeCS(cfg, x)); return hc.get(k); }) : null;
    return { out, face: d => out(-rw - e - d), rho: inradius(polyOf(Fc)), bw: b.max[0] - b.min[0], bh: b.max[1] - b.min[1], ow: ob.max[0] - ob.min[0], oh: ob.max[1] - ob.min[1], shape: cfg.shape, hole, holeR: holeRv, bezel: hole && cfg.hole.bezel, NL: nozzleLimits(cfg) };
  }
  let depth = 0;
  const guarded = fn => (...a) => { depth++; try { return fn(...a); } finally { depth--; if (!depth) cleanup(); } };
  const dims = guarded((cfg, D) => { const M = metricsFor(cfg, D); return { rho: M.rho, bw: M.bw, bh: M.bh, ow: M.ow, oh: M.oh }; });
  // größte Scheibe, die in die Rückseite der Hälfte passt (0,8 mm Wand bis zur Fase)
  const maxOD = guarded((cfg, D) => { const W = cfg.washer || {}; return 2 * (metricsFor(cfg, D).rho - cfg.coin.ridgeH - 0.8 - (W.radial ?? 0.25)); });
  const plan = guarded(cfg => {
    const W = cfg.washer || {}, c = { ...cfg.coin }, per = [], warn = [], WT = washersOf(cfg), AUTO = washerAutoList(cfg);
    let pMax = 0;
    cfg.values.forEach((v, i) => {
      let key = null;
      if (W.on) {
        const want = v.w || "auto", lim = maxOD(cfg, +v.d);
        if (want === "auto") key = AUTO.find(k => WT[k].od <= lim) || null;
        else if (want !== "none" && !WT[want]) warn.push(`Wert ${v.v}: gewählte Scheibe gibt es nicht mehr (gelöscht oder unvollständig) – ohne Scheibe.`);
        else if (want !== "none" && WT[want]) { if (WT[want].od <= lim) key = want; else warn.push(`Wert ${v.v}: ${WT[want].name} ist zu groß (max. Ø ${lim.toFixed(1).replace(".", ",")} mm) – ohne Scheibe.`); }
        if (want === "auto" && !key) warn.push(`Wert ${v.v}: keine Scheibe aus der Liste passt.`);
      }
      if (key && holeOn(cfg) && cfg.hole.shape !== "washer" && WT[key].id / 2 - (W.radial ?? 0.25) - holeR(cfg) < 0.8) {
        const lim = WT[key].id / 2 - (W.radial ?? 0.25) - 0.8;
        warn.push(`Wert ${v.v}: Loch zu groß für die Scheibe – mit Scheibe max. ${cfg.hole.shape === "square" ? `Kante ${(Math.floor(lim * Math.SQRT2 * 10) / 10).toFixed(1).replace(".", ",")}` : `Ø ${(Math.floor(2 * lim * 10) / 10).toFixed(1).replace(".", ",")}`} mm, jetzt ohne Scheibe.`); key = null;
      }
      if (key) {
        // Messwerte gelten nur für die Katalogscheiben – eigene Scheiben sind schon mit eigenen Maßen angelegt
        const d = WT[key], t = !d.custom && W.tMeasured > 0 ? W.tMeasured : d.t, id = !d.custom && W.idMeasured > 0 ? +W.idMeasured : d.id, n = +(W.count || 1) === 2 ? 2 : 1, p = n * t / 2 + (W.clear ?? 0.1);
        per.push({ key, ...d, t, id, idNominal: d.id, n, p }); pMax = Math.max(pMax, p);
      } else per.push(null);
    });
    if (pMax > 0) {
      c.fieldZ = Math.max(c.fieldZ, pMax + (W.roof ?? 0.6));
      c.T = Math.max(c.T, 2 * (c.fieldZ + c.relief) + 0.2);
    }
    return { c, per, warn, raised: c.T > cfg.coin.T + 1e-6 };
  });
  function pinPos(cfg, rho, w) {
    if (!cfg.coin.pins.on) return [];
    const pr = cfg.coin.pins.d / 2, rh = holeR(cfg), free = (x, y) => !rh || Math.hypot(x, y) - pr >= rh + HOLE_CLEAR + (cfg.hole.bezel ? BEZEL : 0) + 0.3;
    if (!w) {
      for (const [a, b] of [[0.4, 0.3], [0.55, 0.2]]) if (free(a * rho, b * rho)) return [[-a * rho, b * rho], [a * rho, b * rho]];
      return [];
    }
    const ri = w.id / 2 - (cfg.washer.radial ?? 0.25), b = Math.min(0.3 * rho, ri - pr - 0.6);
    return b >= 0.8 && free(0, b) ? [[0, b]] : [];
  }
  const EDGE_GAP = 0.2; // Abstand Kantentext ↔ Fase (oben–unten)
  const prism = (cs, z0, z1) => Manifold.extrude(cs, z1 - z0).translate([0, 0, z0]);
  function hullOf(list) { const pts = []; for (const [cs, z] of list) for (const p of cs.toPolygons()) for (const v of p) pts.push([v[0], v[1], z]); return Manifold.hull(pts); }
  function makeRim(cfg, D, c, value, warn, M) {
    const out = M.out, T = c.T, zm = T / 2, h = c.ridgeH, f = c.ridgeFlat, ch = c.edgeChamfer, ci = c.boreChamfer, rw = c.rimW, E2 = 0.001;
    let rim = hullOf([[out(-ch), 0], [out(0), ch], [out(0), T - ch], [out(-ch), T]]);
    const B = d => out(-rw + d);
    rim = rim.subtract(Manifold.union([
      hullOf([[B(ci), -0.01], [B(0), ci + E2]]), prism(B(0), ci, zm - f / 2 - h + E2),
      hullOf([[B(0), zm - f / 2 - h], [B(-h), zm - f / 2 + E2]]), prism(B(-h), zm - f / 2, zm + f / 2 + E2),
      hullOf([[B(-h), zm + f / 2], [B(0), zm + f / 2 + h + E2]]), prism(B(0), zm + f / 2 + h, T - ci + E2),
      hullOf([[B(0), T - ci], [B(ci), T + 0.01]]),
    ]));
    const E = cfg.edge || { mode: c.reed.on ? "reed" : "plain" }, P = pathOf(polyOf(out(0)));
    if (E.mode === "text") {
      const s = (E.text || "").replaceAll("{wert}", value).trim(), d = Math.max(0.15, E.depth), Cf = P.len;
      // Nur die glatte Kante zwischen den Fasen ist beschriftbar – mit EDGE_GAP Abstand zu jeder Fase.
      // Gemessen wird die echte Ausdehnung (Unterlängen, Umlaute, Apostroph, Trenner), nicht nur die Versalhöhe.
      const lo = ch + EDGE_GAP, hi = T - ch - EDGE_GAP, band = hi - lo, mm = v => v.toFixed(1).replace(".", ",");
      const layout = cap => {
        const line = textLine(cfg.font, s, cap, 0.16 * cap); if (!line) return null;
        const b = line.bounds(), w = b.max[0] - b.min[0], gap = 0.9 * cap;
        const sepS = E.sep !== "none" ? emblem(E.sep, 0, 0, cap * 0.42) : null, sw = sepS ? sepS.bounds().max[0] - sepS.bounds().min[0] : 0;
        const unit = w + (sepS ? 2 * gap + sw : 2 * gap);
        const n = E.repeat ? Math.max(1, Math.floor(Cf / unit)) : 1, pitch = E.repeat ? Cf / n : unit;
        const parts = [];
        for (let k = 0; k < n; k++) {
          const x0 = k * pitch + gap;
          parts.push(line.translate([x0 + w / 2, 0]));
          if (sepS && (E.repeat || n > 1)) parts.push(sepS.translate([x0 + w + gap + sw / 2, 0]));
        }
        const strip = U(parts), sb = strip.bounds();
        return { strip, w, gap, unit, y0: sb.min[1], y1: sb.max[1] };
      };
      let cap = E.size, L = s && band >= 0.8 ? layout(cap) : null;
      if (s && band < 0.8) warn.push(`Kante zu schmal für Text: zwischen den Fasen bleiben nur ${mm(T - 2 * ch)} mm – Kantenfase verkleinern oder Münze dicker machen.`);
      if (L && L.y1 - L.y0 > band) {
        cap = Math.floor(20 * cap * band / (L.y1 - L.y0)) / 20;
        L = layout(cap);
        while (L && L.y1 - L.y0 > band && cap > 0.6) { cap = Math.round(20 * cap - 1) / 20; L = layout(cap); }
        warn.push(`Kantentext auf ${String(+cap.toFixed(2)).replace(".", ",")} mm Versalhöhe verkleinert, damit nichts in die Fase ragt (glatte Kante ${mm(T - 2 * ch)} mm hoch${(L.y1 - L.y0) > 1.08 * cap ? ", Unter-/Oberlängen und Umlaute brauchen zusätzlich Platz" : ""}).`);
      }
      if (L) {
        const { w, gap, unit } = L, NL = nozzleLimits(cfg);
        if (cap < NL.warnCap) warn.push(`Kantentext nur ${mm(cap)} mm hoch – mit ${NL.txt} unsauber.`);
        if (unit > Cf) warn.push("Kantentext ist länger als der Umfang.");
        // Versalhöhe mittig; nur so weit verschieben, dass Ober-/Unterlängen vor der Fase bleiben
        const yOff = Math.min(Math.max(T / 2, lo - L.y0), hi - L.y1);
        const strip = L.strip.translate([0, yOff]);
        // flaches Band (x = Weg entlang der Kante, y = Höhe, z = nach außen) auf die Außenkante wickeln
        const z0 = E.raised ? -0.6 : -d, z1 = E.raised ? d : 1.0, s0 = P.sTop - (E.repeat ? 0 : (w + 2 * gap) / 2);
        const band3 = Manifold.extrude(strip, z1 - z0).translate([0, 0, z0]).warp(v => {
          const { p, n: no } = P.at(s0 + v[0]), z = v[1], r = v[2];
          v[0] = p[0] + no[0] * r; v[1] = p[1] + no[1] * r; v[2] = z;
        });
        rim = E.raised ? rim.add(band3) : rim.subtract(band3);
      }
    } else if (E.mode === "reed") {
      const n = Math.round(P.len / c.reed.pitch), rr = c.reed.r, cut = [];
      for (let i = 0; i < n; i++) { const { p, n: no } = P.at((i + 0.3711) * P.len / n); cut.push(Manifold.cylinder(T + 2, rr, rr, 12).translate([p[0] + no[0] * (rr - c.reed.depth), p[1] + no[1] * (rr - c.reed.depth), -1])); }
      rim = rim.subtract(Manifold.union(cut));
    }
    return rim;
  }
  function makeHalf(cfg, D, art, c, w, flat, M) {
    const h = c.ridgeH, f = c.ridgeFlat, zf = c.fieldZ, F = M.face, E2 = 0.001;
    let body = Manifold.union([prism(F(h), 0, f / 2 + E2), hullOf([[F(h), f / 2], [F(0), f / 2 + h + E2]]), prism(F(0), f / 2 + h, zf)]), inlay = null;
    if (art && !art.isEmpty()) {
      if (flat) {
        // Druckseite: Fläche bleibt flach (liegt beim Drucken auf dem Bett), Rahmen/Texte als bündige Einlage
        const di = Math.max(0.2, Math.min(c.inlay ?? 0.4, zf - (w ? w.p : 0) - 0.2));
        inlay = Manifold.extrude(art, di).translate([0, 0, zf - di]).intersect(body);
        body = body.subtract(inlay);
      } else body = body.add(Manifold.extrude(art, c.relief + 0.01).translate([0, 0, zf - 0.01]));
    }
    if (w) {
      const rad = cfg.washer.radial ?? 0.25, ro = w.od / 2 + rad, ri = w.id / 2 - rad;
      let pk = Manifold.cylinder(w.p + 0.01, ro, ro, c.segments).translate([0, 0, -0.01]);
      if (cfg.hole?.washer) {
        // Loch = Scheibenloch: kein Zapfen, die Scheibe liegt frei im Loch. Damit sie trotzdem genau mittig sitzt,
        // drücken RIBS Zentrierrippen außen gegen den Scheibenrand (Rippenspitze 0,05 mm im Übermaß).
        const rc = w.od / 2 - 0.05 + RIB_R, ribs = [];
        for (let k = 0; k < RIBS; k++) { const a = (k + 0.5) * 2 * Math.PI / RIBS; ribs.push(Manifold.cylinder(w.p + 0.1, RIB_R, RIB_R, 24).translate([rc * Math.cos(a), rc * Math.sin(a), -0.05])); }
        pk = pk.subtract(Manifold.union(ribs));
      } else if (ri > 0.6) pk = pk.subtract(Manifold.cylinder(w.p + 0.05, ri, ri, 64).translate([0, 0, -0.03]));
      body = body.subtract(pk);
    }
    for (const [x, y] of pinPos(cfg, M.rho, w)) body = body.subtract(Manifold.cylinder(c.pins.depth + 0.01, c.pins.d / 2, c.pins.d / 2, 32).translate([x, y, -0.01]));
    if (M.hole) { const hp = Manifold.extrude(M.hole(0), zf + c.relief + 2).translate([0, 0, -1]); body = body.subtract(hp); if (inlay) inlay = inlay.subtract(hp); }
    return { body, inlay };
  }
  function makeTray(cfg, D, label, c, w, M) {
    const nx = cfg.tray.nx, ny = cfg.tray.ny, pp = pinPos(cfg, M.rho, w), pocket = M.face(-0.25), pb = pocket.bounds();
    const pw = pb.max[0] - pb.min[0], ph = pb.max[1] - pb.min[1], gx = pw + 5, gy = ph + 5, margin = 9;
    const W = nx * gx - 5 + 2 * margin, H = ny * gy - 5 + 2 * margin + 8, base = 1.2, dep = 1.0;
    let tray = Manifold.cube([W, H, base + dep]).translate([-W / 2, -H / 2, 0]);
    const pockets = [], pegs = [], pos = [];
    const x0 = -W / 2 + margin + pw / 2, y0 = -H / 2 + margin + 8 + ph / 2;
    const pocket3 = Manifold.extrude(pocket, dep + 1);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const cx = x0 + i * gx, cy = y0 + j * gy; pos.push([cx, cy]);
      pockets.push(pocket3.translate([cx - (pb.min[0] + pb.max[0]) / 2, cy - (pb.min[1] + pb.max[1]) / 2, base]));
      for (const [px, py] of pp) pegs.push(Manifold.cylinder(0.71, 0.875, 0.74, 32).translate([cx - (pb.min[0] + pb.max[0]) / 2 + px, cy - (pb.min[1] + pb.max[1]) / 2 + py, base - 0.01]));
      if (!pp.length && M.hole) pegs.push(Manifold.extrude(M.hole(0).offset(-0.2, "Round", 2, 48), 1.21).translate([cx - (pb.min[0] + pb.max[0]) / 2, cy - (pb.min[1] + pb.max[1]) / 2, base - 0.01]));
    }
    tray = tray.subtract(Manifold.union(pockets));
    if (pegs.length) tray = tray.add(Manifold.union(pegs));
    const t1 = textLine("bitter", "OBEN", 4.0, 0.4), t2 = textLine("bitter", label, 4.0, 0.4);
    const w1 = t1.bounds().max[0] - t1.bounds().min[0], w2 = t2 ? t2.bounds().max[0] - t2.bounds().min[0] : 0;
    const arrow = CS([[[-1.6, -2.0], [1.6, -2.0], [1.6, 0.4], [3.0, 0.4], [0, 3.2], [-3.0, 0.4], [-1.6, 0.4]]]);
    const lab = U([t1.translate([-W / 2 + margin + w1 / 2, 0]), arrow.translate([-W / 2 + margin + w1 + 5, -0.2]), t2 && t2.translate([W / 2 - margin - w2 / 2, 0])]).translate([0, -H / 2 + 6]);
    tray = tray.subtract(Manifold.extrude(lab, 1.0).translate([0, 0, base + dep - 0.4]));
    // Mittelpunkte der Hälften (Ursprung der Hälfte) für Layout-Dateien
    return { m: tray, info: { W, H, pos: pos.map(([x, y]) => [x - (pb.min[0] + pb.max[0]) / 2, y - (pb.min[1] + pb.max[1]) / 2]), pins: pp } };
  }
  function meshOf(m) {
    const g = m.getMesh(), np = g.numProp, v = g.vertProperties, n = v.length / np, out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { out[i * 3] = v[i * np]; out[i * 3 + 1] = v[i * np + 1]; out[i * 3 + 2] = v[i * np + 2]; }
    return { vert: out, tri: new Uint32Array(g.triVerts), volume: m.volume ? m.volume() : 0, genus: m.genus ? m.genus() : 0 };
  }

  return {
    dims,
    clearFontCache() { gcache.clear(); },
    maxOD,
    plan,
    build: guarded((cfg, vi, want = { rim: true, avers: true, revers: true }) => {
      const val = cfg.values[vi], D = +val.d, out = {}, P = plan(cfg), c = { ...P.c, rimW: cfg.coin.rimW }, w = P.per[vi], warn = [...P.warn.filter(x => x.startsWith(`Wert ${val.v}:`))];
      out.warn = warn; out.coin = c;
      out.washer = w ? { ...w, massEach: washerMass(w), mass: w.n * washerMass(w) } : null;
      cfg = holeFor(cfg, w, warn, `Wert ${val.v}`);
      out.hole = holeOn(cfg) ? { shape: cfg.hole.shape, d: +cfg.hole.d, washer: !!cfg.hole.washer } : null;
      const M = metricsFor(cfg, D);
      out.metrics = { rho: M.rho, bw: M.bw, bh: M.bh, ow: M.ow, oh: M.oh };
      if (cfg.coin.rimW < 1.2) warn.push("Rand sehr schmal (< 1,2 mm).");
      if (M.rho < 6) warn.push("Mittelteil sehr klein – Größe erhöhen oder Rand schmaler machen.");
      if (c.fieldZ + c.relief > c.T / 2) warn.push("Relief ragt über den Rand hinaus – Dicke erhöhen.");
      if (c.ridgeFlat / 2 + c.ridgeH > c.fieldZ) warn.push("Steg höher als das Feld – Feldhöhe erhöhen oder Steg verkleinern.");
      if (cfg.coin.pins.on && !pinPos(cfg, M.rho, w).length) warn.push(M.hole ? (cfg.hole.washer ? "Loch wie Scheibenloch: kein Platz für Passstifte – Avers und Revers lassen sich gegeneinander verdrehen, beim Kleben nach Augenmaß ausrichten." : `Kein Platz für Passstifte neben dem Loch – ${cfg.hole.shape === "square" ? "das eckige Loch richtet die Hälften aus" : "Hälften lassen sich verdrehen; eckiges Loch richtet sie aus"}.`) : "Scheibenloch zu klein für den Passstift – ohne Stift.");
      if (M.hole && holeR(cfg) + HOLE_CLEAR + BEZEL > M.rho * 0.6) warn.push("Loch ist sehr groß für diese Münze.");
      if (want.rim) out.rim = meshOf(makeRim(cfg, D, c, val.v, warn, M));
      for (const side of ["avers", "revers"]) if (want[side]) {
        const f = face2D(cfg[side], M, val.v, cfg.font, warn, side === "avers" ? "Avers" : "Revers");
        const flat = cfg[side].mode === "print", hb = makeHalf(cfg, D, f.cs, c, w, flat, M);
        out[side] = meshOf(hb.body);
        out[side].print = f.print; out[side].printD = f.print ? Math.max(f.print.w, f.print.h) : null;
        out[side].faceDown = flat;
        if (hb.inlay && !hb.inlay.isEmpty()) { out[side + "Inlay"] = meshOf(hb.inlay); out[side].volume += out[side + "Inlay"].volume; }
      }
      if (want.tray) { const t = makeTray(cfg, D, `${cfg.name.toUpperCase().slice(0, 18)} ${val.v}`.trim(), c, w, M); out.tray = meshOf(t.m); out.trayInfo = t.info; }
      return out;
    }),
  };
}

// Druckseite umdrehen: Drehung um 180° um die x-Achse, Sichtfläche liegt danach auf z = 0
export function flipForPrint(mesh, zf) {
  const v = mesh.vert, o = new Float32Array(v.length);
  for (let i = 0; i < v.length; i += 3) { o[i] = v[i]; o[i + 1] = -v[i + 1]; o[i + 2] = zf - v[i + 2]; }
  return { ...mesh, vert: o };
}

// ---- Binär-STL ----
export function stlBinary(mesh, name = "coin") {
  const nt = mesh.tri.length / 3, buf = new ArrayBuffer(84 + nt * 50), dv = new DataView(buf), v = mesh.vert, t = mesh.tri;
  const hdr = new TextEncoder().encode(("Muenz-Konfigurator " + name).slice(0, 79));
  new Uint8Array(buf, 0, 80).set(hdr);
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
