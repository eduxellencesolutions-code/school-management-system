const fs = require("fs");
const path = require("path");

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== "node_modules" && e.name !== ".next") walk(p, out); }
    else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}
function flat(o, prefix = "", out = new Set()) {
  for (const [k, v] of Object.entries(o)) {
    const key = prefix ? prefix + "." + k : k;
    if (v && typeof v === "object") flat(v, key, out); else out.add(key);
  }
  return out;
}

const msgs = {};
for (const l of ["en", "fr", "es"]) msgs[l] = flat(JSON.parse(fs.readFileSync("messages/" + l + ".json", "utf8")));

let problems = 0;
for (const f of walk("src")) {
  const src = fs.readFileSync(f, "utf8");
  const vars = {};
  const re = /const\s+(\w+)\s*=\s*(?:await\s+)?(?:useTranslations|getTranslations)\(\s*['"]([^'"]+)['"]\s*\)/g;
  let m;
  while ((m = re.exec(src))) vars[m[1]] = m[2];
  for (const [v, ns] of Object.entries(vars)) {
    const call = new RegExp("\\b" + v + "(?:\\.rich|\\.has)?\\(\\s*['\"]([^'\"]+)['\"]", "g");
    let c;
    while ((c = call.exec(src))) {
      if (c[1].endsWith(".")) continue;
      const full = ns + "." + c[1];
      // Skip dynamic keys: template literals (e.g. t(`uni_${field}`)) and concatenations
      const after = src.slice(call.lastIndex, call.lastIndex + 2);
      if (after.startsWith('${') || after.startsWith('" +') || after.startsWith("' +") || after.startsWith("` +")) continue;
      // Also skip if literal is only a prefix of existing keys (dynamic tail)
      if ([...msgs.en].some(k => k.startsWith(full) && k !== full)) continue;
      if (!msgs.en.has(full)) { console.log("MISSING en  ", full, "  (" + f + ")"); problems++; }
    }
  }
}
for (const a of ["en", "fr", "es"]) for (const b of ["en", "fr", "es"]) {
  if (a === b) continue;
  const miss = [...msgs[a]].filter(k => !msgs[b].has(k));
  if (miss.length) { console.log(`In ${a} but not ${b}: ${miss.length}`, miss.slice(0, 15)); problems++; }
}
console.log(problems ? `\n${problems} problem group(s).` : "\nAll literal keys found and all three languages match.");