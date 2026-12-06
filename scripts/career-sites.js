// Offres publiées directement sur les sites carrières des grandes entreprises.
// On lit les mêmes listes publiques que celles affichées par leurs pages carrières,
// une fois par jour et en petit volume.
//
// Pour ajouter une entreprise :
//  - Workday : l'adresse de son site ressemble à https://TENANT.wdN.myworkdayjobs.com/fr-FR/SITE
//    -> { name, ats: "workday", tenant: "TENANT", wd: "wdN", site: "SITE" }
//  - SmartRecruiters : l'adresse ressemble à https://jobs.smartrecruiters.com/IDENTIFIANT
//    -> { name, ats: "smartrecruiters", id: "IDENTIFIANT" }

const COMPANIES = [
  // CAC 40
  { name: "Sanofi", ats: "workday", tenant: "sanofi", wd: "wd3", site: "SanofiCareers", cac40: true },
  { name: "Airbus", ats: "workday", tenant: "ag", wd: "wd3", site: "Airbus", cac40: true },
  { name: "Air Liquide", ats: "workday", tenant: "airliquidehr", wd: "wd3", site: "AirLiquideExternalCareer", cac40: true },
  { name: "Pernod Ricard", ats: "workday", tenant: "pernodricard", wd: "wd3", site: "pernod-ricard", cac40: true },
  { name: "Renault Group", ats: "workday", tenant: "alliancewd", wd: "wd3", site: "renault-group-careers", cac40: true },
  { name: "Stellantis", ats: "workday", tenant: "stellantis", wd: "wd3", site: "External_Career_Site_ID01", cac40: true },
  { name: "Michelin", ats: "workday", tenant: "michelinhr", wd: "wd3", site: "Michelin", cac40: true },
  { name: "Kering", ats: "workday", tenant: "kering", wd: "wd3", site: "Kering", cac40: true }, // à vérifier
  // Autres grandes entreprises
  { name: "Chanel", ats: "workday", tenant: "cc", wd: "wd3", site: "ChanelCareers" },
  { name: "Accenture", ats: "workday", tenant: "accenture", wd: "wd103", site: "AccentureCareers" },
  { name: "Havas", ats: "workday", tenant: "havas", wd: "wd3", site: "GroupExternalCareerSite" },
  { name: "Ardian", ats: "workday", tenant: "ardian", wd: "wd103", site: "ArdianCareers" },
  { name: "Pierre Fabre", ats: "workday", tenant: "pierrefabre", wd: "wd3", site: "External_Career_Site" },
  { name: "Rothschild & Co", ats: "workday", tenant: "rothschildandco", wd: "wd3", site: "RothschildAndCo_Lateral" },
  { name: "onepoint", ats: "workday", tenant: "onepoint", wd: "wd3", site: "OnepointFR" },
  { name: "Iliad (Free)", ats: "smartrecruiters", id: "Iliad-Free" },
  { name: "Talan", ats: "smartrecruiters", id: "Talan" },
  { name: "Ubisoft", ats: "smartrecruiters", id: "Ubisoft2" }, // à vérifier
  { name: "Meetic", ats: "smartrecruiters", id: "MeeticGroup" },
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

// --- Workday ---
async function workday(c, keywords, maxDetails) {
  const base = `https://${c.tenant}.${c.wd}.myworkdayjobs.com`;
  const api = `${base}/wday/cxs/${c.tenant}/${c.site}`;
  const found = new Map();
  for (const kw of keywords) {
    for (let offset = 0; offset < 100; offset += 20) {
      const j = await getJSON(`${api}/jobs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ appliedFacets: {}, limit: 20, offset, searchText: kw }) });
      for (const p of j.jobPostings || []) if (p.externalPath && titleMatches(p.title, keywords)) found.set(p.externalPath, p);
      if (!j.jobPostings || j.jobPostings.length < 20) break;
      await sleep(300);
    }
  }
  const offers = [];
  for (const p of [...found.values()]) {
    if (offers.length >= maxDetails) break;
    let zone = zoneOf(p.locationsText);
    let info = null;
    if (zone || /locations?/i.test(p.locationsText || "")) {
      try { info = (await getJSON(`${api}${p.externalPath}`)).jobPostingInfo; } catch { info = null; }
      await sleep(300);
      if (info) zone = zoneOf([info.location, ...(info.additionalLocations || []), info.country?.descriptor].join(" | ")) || zone;
    }
    if (!zone) continue;
    offers.push({
      source: `Site carrière ${c.name}`, company: c.name, title: p.title, zone,
      location: info?.location || p.locationsText || "", date: info?.startDate || null,
      contract: info?.timeType || "", description: info?.jobDescription || "",
      url: info?.externalUrl || `${base}/fr-FR/${c.site}${p.externalPath}`, cac40: !!c.cac40,
    });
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
      const list = c.ats === "workday" ? await workday(c, keywords, maxDetails) : await smartrecruiters(c, keywords, maxDetails);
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
