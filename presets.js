// Vorlagen für den Münz-Konfigurator
import { DEFAULTS } from "./coin-core.js";

const clone = o => JSON.parse(JSON.stringify(o));

// Klassische Spielgeld-Münze: Bogenschrift oben, Motiv in der Mitte, Wert auf der Rückseite, Text auf der Randkante
function spielgeld(name, motif, unit, emb, edge) {
  const c = clone(DEFAULTS); c.name = "Spielgeld " + name;
  Object.assign(c.avers, { mode: "relief", frame: "none", topText: "SPIELGELD", bottomText: "", sideDots: true, content: "motif", motif });
  Object.assign(c.revers, { smallText: unit, mainText: "{wert}", emblem: emb });
  c.edge = { ...c.edge, mode: "text", text: edge, size: 2.3, sep: emb === "star" ? "star" : emb === "rose" ? "rose" : "diamond" };
  return c;
}

export const PRESETS = {
  "spielgeld-fabrik": ["Spielgeld: Fabrik & Kanal", spielgeld("Fabrik", "fabrik", "TALER", "diamond", "GLÜCK AUF")],
  "spielgeld-rose": ["Spielgeld: Heraldische Rose", spielgeld("Rose", "rose", "GULDEN", "rose", "{wert} GULDEN")],
  "spielgeld-bohrturm": ["Spielgeld: Bohrturm", spielgeld("Bohrturm", "bohrturm", "DOLLAR", "star", "SCHWARZES GOLD")],
  "uv-zahnkranz": ["UV-Druck mit Zahnkranz", (() => { const c = spielgeld("UV", "fabrik", "TALER", "diamond", "GLÜCK AUF"); c.name = "UV-Muenze"; Object.assign(c.avers, { mode: "print", frame: "gear", topText: "", bottomText: "" }); return c; })()],
  "schlicht": ["Schlicht: Perlkreis + Zahl", (() => {
    const c = clone(DEFAULTS); c.name = "Spielgeld"; c.font = "poppins";
    Object.assign(c.avers, { mode: "relief", frame: "beads", topText: "", bottomText: "", content: "text", smallText: "", mainText: "{wert}", ornament: "none", emblem: "none" });
    Object.assign(c.revers, { mode: "relief", frame: "ring", topText: "SPIELGELD", bottomText: "", content: "text", smallText: "", mainText: "{wert}", ornament: "line", emblem: "star" });
    return c;
  })()],
};
export const DEFAULT_PRESET = "spielgeld-fabrik";
