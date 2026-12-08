// WebMCP: Werkzeuge, mit denen ein KI-Agent im Browser Schalen anlegen und einstellen kann.
// Entwurf des W3C/WebML-CG (document.modelContext, früher navigator.modelContext).
// Ohne Unterstützung im Browser passiert hier nichts.

const P = {
  name: { type: "string", description: "Name of the tray (also the tab label and file name)" },
  shape: { type: "string", enum: ["rect", "round", "hex"], description: "Outline: rectangle, round, or hexagon" },
  W: { type: "number", minimum: 20, maximum: 300, description: "Outer width in mm (rect only)" },
  D: { type: "number", minimum: 20, maximum: 300, description: "Outer depth in mm (rect only)" },
  Dm: { type: "number", minimum: 20, maximum: 300, description: "Outer diameter in mm (round) or width across flats (hex)" },
  H: { type: "number", minimum: 6, maximum: 120, description: "Total height in mm" },
  t: { type: "number", minimum: 0.8, maximum: 8, description: "Wall thickness in mm" },
  f: { type: "number", minimum: 0.6, maximum: 8, description: "Floor thickness in mm" },
  ro: { type: "number", minimum: 0, maximum: 60, description: "Outer corner radius in mm (rect, hex)" },
  rb: { type: "number", minimum: 0, maximum: 10, description: "Rounding of the bottom outer edge in mm" },
  rt: { type: "number", minimum: 0, maximum: 4, description: "Rounding of the top edges in mm" },
  tp: { type: "number", minimum: 0, maximum: 20, description: "Outward draft angle of the outer wall in degrees" },
  cols: { type: "integer", minimum: 1, maximum: 12, description: "Compartments side by side (rect)" },
  rows: { type: "integer", minimum: 1, maximum: 12, description: "Compartments front to back (rect)" },
  n: { type: "integer", minimum: 1, maximum: 12, description: "Number of pie sectors (round, hex); 1 = one compartment" },
  rot: { type: "number", minimum: -180, maximum: 180, description: "Rotation of the sector dividers in degrees" },
  dt: { type: "number", minimum: 0.8, maximum: 6, description: "Divider thickness in mm" },
  hd: { type: "number", minimum: 20, maximum: 100, description: "Divider height in percent of the compartment depth" },
  rf: { type: "number", minimum: 0, maximum: 40, description: "Scoop radius between floor and walls in mm (large = coins slide out easily)" },
  ri: { type: "number", minimum: 0, maximum: 30, description: "Compartment corner radius in mm" },
  stack: { type: "object", description: "Stacking foot", properties: { on: { type: "boolean" }, sh: { type: "number", minimum: 1, maximum: 8, description: "Foot height mm" }, cl: { type: "number", minimum: 0, maximum: 1, description: "Clearance mm" } } },
  grip: { type: "object", description: "Finger notches on two sides", properties: { on: { type: "boolean" }, r: { type: "number", minimum: 4, maximum: 30, description: "Notch radius mm" } } },
  color: { type: "string", description: "Preview colour as #rrggbb" },
};

function clean(params) {
  const out = {};
  for (const [k, v] of Object.entries(params || {})) {
    const s = P[k]; if (!s) continue;
    if (s.type === "object") { const o = {}; for (const [kk, vv] of Object.entries(v || {})) { const ss = s.properties[kk]; if (!ss) continue; o[kk] = ss.type === "boolean" ? !!vv : clampNum(vv, ss); } out[k] = o; continue; }
    if (s.type === "string") { const t = String(v).slice(0, 40); if (s.enum && !s.enum.includes(t)) throw new Error(`${k} must be one of ${s.enum.join(", ")}`); if (k === "color" && !/^#[0-9a-f]{6}$/i.test(t)) throw new Error("color must be #rrggbb"); out[k] = t; continue; }
    out[k] = clampNum(v, s);
  }
  return out;
}
function clampNum(v, s) { let n = Number(v); if (!isFinite(n)) throw new Error("not a number: " + v); if (s.type === "integer") n = Math.round(n); return Math.min(s.maximum ?? n, Math.max(s.minimum ?? n, n)); }

export function setupWebMCP(api) {
  const mc = document.modelContext ?? navigator.modelContext;
  if (!mc || typeof mc.registerTool !== "function") return false;
  const ok = x => JSON.stringify(x);
  const tools = [
    {
      name: "list_trays",
      description: "List all trays (one per tab) with their settings and computed results: outer size, compartment size, compartment depth, estimated PLA weight, warnings. Units are mm.",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => ok(api.list()),
    },
    {
      name: "list_presets",
      description: "List the built-in tray presets (key and German title).",
      inputSchema: { type: "object", properties: {} },
      annotations: { readOnlyHint: true },
      execute: async () => ok(api.presets()),
    },
    {
      name: "add_tray",
      description: "Add a new tray as a new tab and select it. Optionally start from a preset and set parameters right away. Returns the computed tray.",
      inputSchema: { type: "object", properties: { preset: { type: "string", description: "Preset key from list_presets" }, params: { type: "object", properties: P, description: "Parameters to set (see set_tray_params)" } } },
      execute: async ({ preset, params } = {}) => ok(api.add(preset, clean(params))),
    },
    {
      name: "select_tray",
      description: "Select the tray tab by index (0-based) or by name, so the user sees it in the 3D preview.",
      inputSchema: { type: "object", properties: { index: { type: "integer", minimum: 0 }, name: { type: "string" } } },
      execute: async ({ index, name } = {}) => ok(api.select(index, name)),
    },
    {
      name: "set_tray_params",
      description: "Change parameters of a tray (default: the selected one) and rebuild it. Only the given parameters change. Returns the computed tray with size, compartment size and warnings, e.g. if a radius had to be reduced.",
      inputSchema: { type: "object", properties: { index: { type: "integer", minimum: 0, description: "Tray index; default is the selected tray" }, params: { type: "object", properties: P } }, required: ["params"] },
      execute: async ({ index, params } = {}) => ok(api.set(index, clean(params))),
    },
    {
      name: "download_zip",
      description: "Download a ZIP with the STL file(s) for 3D printing, the settings and print notes. all=true includes every tray.",
      inputSchema: { type: "object", properties: { all: { type: "boolean" } } },
      execute: async ({ all } = {}) => ok(await api.download(!!all)),
    },
  ];
  for (const t of tools) { try { const r = mc.registerTool(t); if (r && r.catch) r.catch(e => console.warn("WebMCP", t.name, e)); } catch (e) { console.warn("WebMCP", t.name, e); } }
  return true;
}
