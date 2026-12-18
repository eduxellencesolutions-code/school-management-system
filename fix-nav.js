const fs = require("fs");
const labels = {
  en: "Communication Wallet",
  es: "Billetera de comunicaci\u00F3n",
  fr: "Portefeuille de communication"
};
for (const loc of Object.keys(labels)) {
  const p = `messages/${loc}.json`;
  if (!fs.existsSync(p)) { console.log(`Skipping ${p}`); continue; }
  const raw = fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "");
  const json = JSON.parse(raw);
  fs.writeFileSync(`${p}.bak2`, raw, "utf8");
  json.settingsNav = json.settingsNav || {};
  json.settingsNav.wallet = labels[loc];
  fs.writeFileSync(p, JSON.stringify(json, null, 2) + "\n", "utf8");
  console.log(`Updated ${p}`);
}