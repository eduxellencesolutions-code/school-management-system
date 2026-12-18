const fs = require("fs");

const strings = {
  en: {
    standardAfrica: { label: "Standard African" },
    international: { label: "International" },
    economy: { label: "Economy / Rural" },
    economyNote: "1,000+ active students, subject to approval",
    perStudentTerm: "per active student per term",
    minimumPrefix: "Minimum",
    perTerm: "per term",
    examplePrefix: "Example:",
    students: "students",
    term: "term",
    annualDiscountBold: "Save 10%",
    annualDiscountRest: "with annual prepayment (3 terms)",
    facts: {
      allFeatures: { title: "All features included", desc: "No feature restrictions based on school size or tier" },
      freeSetup: { title: "Pay for active students only", desc: "Graduated, withdrawn and transferred students are not billed." },
      localCurrency: { title: "Pay in your currency", desc: "Prices are set in USD and converted to your local currency at checkout, with the rate shown on your invoice." }
    }
  },
  es: {
    standardAfrica: { label: "\u00C1frica Est\u00E1ndar" },
    international: { label: "Internacional" },
    economy: { label: "Econom\u00EDa / Rural" },
    economyNote: "M\u00E1s de 1.000 estudiantes activos, sujeto a aprobaci\u00F3n",
    perStudentTerm: "por estudiante activo por trimestre",
    minimumPrefix: "M\u00EDnimo",
    perTerm: "por trimestre",
    examplePrefix: "Ejemplo:",
    students: "estudiantes",
    term: "trimestre",
    annualDiscountBold: "Ahorra 10%",
    annualDiscountRest: "con prepago anual (3 trimestres)",
    facts: {
      allFeatures: { title: "Todas las funciones incluidas", desc: "Sin restricciones por tama\u00F1o o nivel" },
      freeSetup: { title: "Pague solo por estudiantes activos", desc: "Los estudiantes graduados, retirados o transferidos no se cobran." },
      localCurrency: { title: "Pague en su moneda", desc: "Los precios se fijan en USD y se convierten a su moneda local al pagar; la tasa aparece en su factura." }
    }
  },
  fr: {
    standardAfrica: { label: "Afrique Standard" },
    international: { label: "International" },
    economy: { label: "\u00C9conomie / Rural" },
    economyNote: "Plus de 1 000 \u00E9tudiants actifs, sous r\u00E9serve d'approbation",
    perStudentTerm: "par \u00E9tudiant actif par trimestre",
    minimumPrefix: "Minimum",
    perTerm: "par trimestre",
    examplePrefix: "Exemple :",
    students: "\u00E9tudiants",
    term: "trimestre",
    annualDiscountBold: "\u00C9conomisez 10 %",
    annualDiscountRest: "avec paiement annuel (3 trimestres)",
    facts: {
      allFeatures: { title: "Toutes les fonctionnalit\u00E9s incluses", desc: "Aucune restriction selon la taille ou le niveau" },
      freeSetup: { title: "Payez uniquement les \u00E9tudiants actifs", desc: "Les \u00E9tudiants dipl\u00F4m\u00E9s, retir\u00E9s ou transf\u00E9r\u00E9s ne sont pas factur\u00E9s." },
      localCurrency: { title: "Payez dans votre monnaie", desc: "Les prix sont fix\u00E9s en USD et convertis dans votre monnaie locale au paiement ; le taux figure sur votre facture." }
    }
  }
};

for (const loc of Object.keys(strings)) {
  const p = `messages/${loc}.json`;
  if (!fs.existsSync(p)) { console.log(`Skipping ${p} (not found)`); continue; }
  const raw = fs.readFileSync(p, "utf8").replace(/^\uFEFF/, "");
  let json;
  try { json = JSON.parse(raw); } catch (e) { console.log(`ERROR ${p}: invalid JSON - ${e.message}`); continue; }
  fs.writeFileSync(`${p}.bak`, raw, "utf8");
  json.landing = json.landing || {};
  json.landing.formulaPricing = strings[loc];
  fs.writeFileSync(p, JSON.stringify(json, null, 2) + "\n", "utf8");
  console.log(`Updated ${p} (backup: ${p}.bak)`);
}