// Offres publiées directement sur les sites carrières des grandes entreprises.
// On utilise uniquement les API publiques prévues pour diffuser les offres
// (SmartRecruiters, Greenhouse, Lever), une fois par jour et en petit volume.
// Workday (Sanofi, Airbus, Air Liquide, Renault, Michelin…) refuse les lectures automatiques :
// ces offres arrivent via Google Jobs (JSearch) quand l'entreprise y publie.
//
// Pour ajouter une entreprise, regarde l'adresse de sa page d'offres :
//  - https://jobs.smartrecruiters.com/IDENTIFIANT   -> { name, ats: "smartrecruiters", id: "IDENTIFIANT" }
//  - https://boards.greenhouse.io/IDENTIFIANT       -> { name, ats: "greenhouse", id: "IDENTIFIANT" }
//  - https://jobs.lever.co/IDENTIFIANT              -> { name, ats: "lever", id: "IDENTIFIANT" }

const COMPANIES = [
  // SmartRecruiters (API publique officielle)
  { name: "LVMH", ats: "smartrecruiters", id: "LVMH", cac40: true },
  { name: "Thales", ats: "smartrecruiters", id: "Thales", cac40: true },
  { name: "Saint-Gobain", ats: "smartrecruiters", id: "SaintGobain", cac40: true },
  { name: "Accor", ats: "smartrecruiters", id: "Accor" },
  { name: "Sodexo", ats: "smartrecruiters", id: "Sodexo" },
  { name: "Eurofins", ats: "smartrecruiters", id: "Eurofins" },
  { name: "Bosch", ats: "smartrecruiters", id: "BoschGroup" },
  { name: "Sopra Steria", ats: "smartrecruiters", id: "SopraSteria1" },
  { name: "Alten", ats: "smartrecruiters", id: "Alten" },
  { name: "Devoteam", ats: "smartrecruiters", id: "Devoteam" },
  { name: "Forvis Mazars", ats: "smartrecruiters", id: "Mazars" },
  { name: "Sia Partners", ats: "smartrecruiters", id: "Sia" },
  { name: "Ubisoft", ats: "smartrecruiters", id: "Ubisoft2" },
  { name: "Iliad (Free)", ats: "smartrecruiters", id: "Iliad-Free" },
  { name: "Talan", ats: "smartrecruiters", id: "Talan" },
  { name: "Meetic", ats: "smartrecruiters", id: "MeeticGroup" },
  // Greenhouse (API publique officielle)
  { name: "Datadog", ats: "greenhouse", id: "datadog" },
  { name: "Databricks", ats: "greenhouse", id: "databricks" },
  { name: "Stripe", ats: "greenhouse", id: "stripe" },
  { name: "Airbnb", ats: "greenhouse", id: "airbnb" },
  { name: "Dataiku", ats: "greenhouse", id: "dataiku" },
  { name: "Mirakl", ats: "greenhouse", id: "mirakl" },
  { name: "Algolia", ats: "greenhouse", id: "algolia" },
  { name: "Deliveroo", ats: "greenhouse", id: "deliveroo" },
  { name: "Monzo", ats: "greenhouse", id: "monzo" },
  { name: "PayPay", ats: "greenhouse", id: "paypay" },
  // Lever (API publique officielle)
  { name: "Spotify", ats: "lever", id: "spotify" },
  { name: "Palantir", ats: "lever", id: "palantir" },
  { name: "Malt", ats: "lever", id: "malt" },
  { name: "Paytm", ats: "lever", id: "paytm" },
  { name: "Meesho", ats: "lever", id: "meesho" },
  { name: "Zeta", ats: "lever", id: "zeta" },
  { name: "CRED", ats: "lever", id: "cred" },
];

// Rattache un lieu à une des zones de recherche.
const ZONE_WORDS = {
  paris: ["paris", "île-de-france", "ile-de-france", "la défense", "la defense", "nanterre", "boulogne", "issy", "saint-denis", "courbevoie", "puteaux", "neuilly", "levallois", "montrouge", "bagneux", "gentilly", "vélizy", "velizy", "saclay", "massy", "guyancourt", "rueil", "clichy", "ivry", "saint-ouen", "montreuil", "vincennes", "suresnes", "chilly-mazarin", "vitry", "cergy", "versailles", "marne-la-vallée", "noisy", "créteil", "pantin", "aubervilliers", "gennevilliers", "colombes", "malakoff", "châtillon", "clamart", "meudon", "sèvres", "saint-cloud", "roissy", "orly", "évry", "les ulis", "plessis-robinson", "trappes", "élancourt"],
  gb: ["united kingdom", "royaume-uni", "uk", "england", "scotland", "wales", "london", "londres", "manchester", "birmingham", "edinburgh", "glasgow", "leeds", "bristol", "cambridge", "oxford", "reading"],
  ch: ["switzerland", "suisse", "schweiz", "geneva", "genève", "geneve", "zurich", "zürich", "lausanne", "basel", "bâle", "bern", "berne", "lugano", "zug"],
  in: ["india", "inde", "bengaluru", "bangalore", "mumbai", "pune", "hyderabad", "chennai", "gurgaon", "gurugram", "noida", "delhi", "kolkata", "ahmedabad"],
  lu: ["luxembourg"],
  jp: ["japan", "japon", "tokyo", "osaka", "yokohama", "kyoto", "nagoya", "fukuoka", "kobe"],
};
function zoneOf(text) {
  const t = ` ${String(text || "").toLowerCase().replace(/[,;/|()_-]+/g, " ")} `;
  for (const [zone, words] of Object.entries(ZONE_WORDS)) {
    if (words.some(w => t.includes(` ${w} `) || t.includes(` ${w.replace(/-/g, " ")} `))) return zone;
  }
  return null;
}

const UA = { "User-Agent": "mes-offres-emploi (veille personnelle, 1 passage par jour)", Accept: "application/json" };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function getJSON(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { ...UA, ...(opts.headers || {}) }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText}`);
  return r.json();
}
const titleMatches = (title, keywords) => {
  const t = title.toLowerCase();
  return keywords.some(k => k.toLowerCase().split(/\s+/).every(w => t.includes(w)));
};

// --- Greenhouse ---
const decode = h => String(h || "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&");
async function greenhouse(c, keywords, max) {
  const j = await getJSON(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(c.id)}/jobs?content=true`);
  const offers = [];
  for (const p of j.jobs || []) {
    if (offers.length >= max || !titleMatches(p.title, keywords)) continue;
    const loc = [p.location?.name, ...(p.offices || []).map(o => o.name)].filter(Boolean).join(" | ");
    const zone = zoneOf(loc);
    if (!zone) continue;
    offers.push({ source: `Site carrière ${c.name}`, company: c.name, title: p.title, zone, location: p.location?.name || loc,
      date: p.first_published || p.updated_at, contract: "", description: decode(p.content), url: p.absolute_url, cac40: !!c.cac40 });
  }
  return offers;
}

// --- Lever ---
async function lever(c, keywords, max) {
  const j = await getJSON(`https://api.lever.co/v0/postings/${encodeURIComponent(c.id)}?mode=json`);
  const offers = [];
  for (const p of j || []) {
    if (offers.length >= max || !titleMatches(p.text, keywords)) continue;
    const loc = [p.categories?.location, ...(p.categories?.allLocations || []), p.country].filter(Boolean).join(" | ");
    const zone = zoneOf(loc + (p.country ? ` | ${{ FR: "France", GB: "United Kingdom", CH: "Switzerland", IN: "India", LU: "Luxembourg", JP: "Japan" }[p.country] || ""}` : ""));
    if (!zone || (zone === "paris" && !zoneOf(p.categories?.location || ""))) continue;
    offers.push({ source: `Site carrière ${c.name}`, company: c.name, title: p.text, zone, location: p.categories?.location || loc,
      date: p.createdAt ? new Date(p.createdAt).toISOString() : null, contract: p.categories?.commitment || "",
      description: [p.descriptionPlain, ...(p.lists || []).map(l => `${l.text}\n${String(l.content || "").replace(/<[^>]+>/g, " ")}`), p.additionalPlain].filter(Boolean).join("\n"),
      url: p.hostedUrl, cac40: !!c.cac40 });
  }
  return offers;
}

// --- SmartRecruiters (API publique officielle) ---
async function smartrecruiters(c, keywords, maxDetails) {
  const found = new Map();
  for (const kw of keywords) {
    const j = await getJSON(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(c.id)}/postings?q=${encodeURIComponent(kw)}&limit=100`);
    for (const p of j.content || []) if (titleMatches(p.name, keywords)) found.set(p.id, p);
    await sleep(300);
  }
  const offers = [];
  for (const p of found.values()) {
    if (offers.length >= maxDetails) break;
    const loc = [p.location?.city, p.location?.region, p.location?.country === "fr" ? "France" : "", p.location?.country === "jp" ? "Japan" : "", p.location?.country === "gb" ? "United Kingdom" : "", p.location?.country === "ch" ? "Switzerland" : "", p.location?.country === "in" ? "India" : "", p.location?.country === "lu" ? "Luxembourg" : ""].filter(Boolean).join(", ");
    const zone = zoneOf(loc);
    if (!zone) continue;
    let d = null;
    try { d = await getJSON(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(c.id)}/postings/${p.id}`); } catch {}
    await sleep(300);
    const s = d?.jobAd?.sections || {};
    offers.push({
      source: `Site carrière ${c.name}`, company: c.name, title: p.name, zone, location: loc,
      date: p.releasedDate, contract: p.typeOfEmployment?.label || "",
      description: [s.jobDescription?.text, s.qualifications?.text].filter(Boolean).join("\n"),
      url: d?.postingUrl || `https://jobs.smartrecruiters.com/${c.id}/${p.id}`, cac40: !!c.cac40,
    });
  }
  return offers;
}

async function careerSites(keywords, { maxDetails = 25 } = {}) {
  const report = [], offers = [];
  for (const c of COMPANIES) {
    try {
      const fn = { smartrecruiters, greenhouse, lever }[c.ats];
      const list = await fn(c, keywords, maxDetails);
      offers.push(...list);
      report.push({ company: c.name, ok: true, count: list.length });
    } catch (e) {
      report.push({ company: c.name, ok: false, error: e.message });
    }
  }
  return { offers, report };
}

module.exports = { careerSites, COMPANIES, zoneOf };

if (require.main === module) {
  // Test : node scripts/career-sites.js  -> affiche ce que chaque site renvoie
  careerSites(["data engineer", "analytics engineer", "data analyst"], { maxDetails: 3 }).then(({ offers, report }) => {
    for (const r of report) console.log(`${r.ok ? "OK " : "ERR"} ${r.company.padEnd(18)} ${r.ok ? r.count + " offre(s)" : r.error}`);
    for (const o of offers.slice(0, 10)) console.log(`- [${o.zone}] ${o.company} — ${o.title} — ${o.location} — ${o.date} — ${o.description.length} car.`);
  });
}
