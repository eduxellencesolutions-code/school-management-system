// check-i18n.js  -  run: node check-i18n.js
// 1) every key exists in en, fr and es (same type, same array length)
// 2) every key used by src/app/page.tsx exists in all three files
const fs = require("fs");
const path = require("path");
const LOCALES = ["en", "fr", "es"];
const NS = "landing";
const PAGE = path.join(__dirname, "src", "app", "page.tsx");

function flat(o, p = "", out = {}) {
  for (const [k, v] of Object.entries(o)) {
    const key = p ? p + "." + k : k;
    if (v && typeof v === "object" && !Array.isArray(v)) flat(v, key, out);
    else out[key] = v;
  }
  return out;
}

const msgs = {};
for (const l of LOCALES) {
  const raw = fs.readFileSync(path.join(__dirname, "messages", l + ".json"), "utf8").replace(/^\uFEFF/, "");
  msgs[l] = flat(JSON.parse(raw));
}

let problems = 0;
const bad = (m) => { problems++; console.log("  x " + m); };

console.log("Parity against en.json");
for (const l of LOCALES.filter((x) => x !== "en")) {
  for (const k of Object.keys(msgs.en)) {
    if (!(k in msgs[l])) bad(l + " is missing " + k);
    else if (Array.isArray(msgs.en[k]) !== Array.isArray(msgs[l][k])) bad(l + " has the wrong type for " + k);
    else if (Array.isArray(msgs.en[k]) && msgs.en[k].length !== msgs[l][k].length) bad(l + " has " + msgs[l][k].length + " items in " + k + ", en has " + msgs.en[k].length);
  }
  for (const k of Object.keys(msgs[l])) if (!(k in msgs.en)) bad(l + " has an extra key " + k);
}

console.log("Keys used by page.tsx");
const src = fs.readFileSync(PAGE, "utf8");
const ids = {};
for (const name of ["FEATURES", "TERTIARY", "SECURITY"]) {
  const m = src.match(new RegExp("const " + name + "\\s*=\\s*\\[([\\s\\S]*?)\\n\\]"));
  ids[name.toLowerCase()] = m ? [...m[1].matchAll(/id:\s*'(\w+)'/g)].map((x) => x[1]) : [];
}
const used = new Set();
for (const m of src.matchAll(/\b(?:t|t\.raw|list)\(\s*'([^']+)'/g)) used.add(m[1]);
for (const m of src.matchAll(/\bt\(\s*`([^`]+)`/g)) {
  const tpl = m[1].match(/^(features|tertiary|security)\.\$\{\w+\.id\}\.(\w+)$/);
  if (tpl) for (const id of ids[tpl[1]]) used.add(tpl[1] + "." + id + "." + tpl[2]);
  else if (!m[1].includes("${")) used.add(m[1]);
  else bad("dynamic key not checked: " + m[1]);
}
for (const k of used) {
  const full = NS + "." + k;
  for (const l of LOCALES) if (!(full in msgs[l])) bad(l + " is missing " + full);
}
console.log(used.size + " keys checked.");
console.log(problems ? problems + " problem(s) found." : "All good.");
process.exit(problems ? 1 : 0);
