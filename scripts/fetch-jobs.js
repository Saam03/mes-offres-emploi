// Collecte quotidienne des offres — Node.js 18+ sans dépendance.
// Lance : node scripts/fetch-jobs.js  -> écrit public/offers.json
// Les clés d'API viennent du fichier .env (en local) ou des secrets GitHub (en automatique).
const fs = require("fs");
const path = require("path");
const { careerSites } = require("./career-sites");

// --- Lecture du .env (sans dépendance) ---
const envFile = path.join(__dirname, "..", ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
// Nettoie les espaces ou retours à la ligne collés par erreur avec les clés.
const ENV = Object.fromEntries(Object.entries(process.env).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]));
const KEYWORDS = (ENV.KEYWORDS || "data engineer,analytics engineer,data analyst").split(",").map(s => s.trim()).filter(Boolean);

// --- Zones de recherche ---
const ZONES = {
  paris: { label: "Paris et alentours", country: "France", adzuna: { country: "fr", where: "Paris", distance: 50 }, francetravail: { commune: "75056", distance: 50 }, jsearch: { country: "fr", place: "Paris, France" } },
  gb: { label: "Royaume-Uni", country: "Royaume-Uni", adzuna: { country: "gb" }, jsearch: { country: "gb", place: "United Kingdom" } },
  ch: { label: "Suisse", country: "Suisse", adzuna: { country: "ch" }, jsearch: { country: "ch", place: "Switzerland" } },
  in: { label: "Inde", country: "Inde", adzuna: { country: "in" }, jsearch: { country: "in", place: "India" } },
  lu: { label: "Luxembourg", country: "Luxembourg", jsearch: { country: "lu", place: "Luxembourg" } },
  jp: { label: "Japon", country: "Japon", jsearch: { country: "jp", place: "Tokyo, Japan" } },
};

const has = {
  adzuna: !!(ENV.ADZUNA_APP_ID && ENV.ADZUNA_APP_KEY),
  francetravail: !!(ENV.FRANCE_TRAVAIL_CLIENT_ID && ENV.FRANCE_TRAVAIL_CLIENT_SECRET),
  jsearch: !!ENV.JSEARCH_API_KEY,
};

async function getJSON(url, opts = {}) {
  const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(45000) });
  if (!r.ok) throw new Error(`${r.status} ${r.statusText} — ${(await r.text()).slice(0, 200)}`);
  return r.status === 204 ? {} : r.json();
}

// --- Adzuna ---
async function adzuna(zone, kw) {
  const p = new URLSearchParams({ app_id: ENV.ADZUNA_APP_ID, app_key: ENV.ADZUNA_APP_KEY, what: kw, results_per_page: "50", max_days_old: "30", sort_by: "date", "content-type": "application/json" });
  if (zone.adzuna.where) { p.set("where", zone.adzuna.where); p.set("distance", String(zone.adzuna.distance || 30)); }
  const j = await getJSON(`https://api.adzuna.com/v1/api/jobs/${zone.adzuna.country}/search/1?${p}`);
  return (j.results || []).map(o => ({
    source: "Adzuna", title: o.title, company: o.company?.display_name || "Entreprise non précisée",
    location: o.location?.display_name || zone.label, date: o.created, contract: [o.contract_type, o.contract_time].filter(Boolean).join(" · "),
    description: o.description, url: o.redirect_url, truncated: true,
  }));
}

// --- France Travail ---
let ftToken = null;
async function ftAuth() {
  if (ftToken && ftToken.exp > Date.now()) return ftToken.value;
  const body = new URLSearchParams({ grant_type: "client_credentials", client_id: ENV.FRANCE_TRAVAIL_CLIENT_ID, client_secret: ENV.FRANCE_TRAVAIL_CLIENT_SECRET, scope: "api_offresdemploiv2 o2dsoffre" });
  const j = await getJSON("https://entreprise.francetravail.fr/connexion/oauth2/access_token?realm=%2Fpartenaire", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  ftToken = { value: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
  return ftToken.value;
}
async function francetravail(zone, kw) {
  const token = await ftAuth();
  const p = new URLSearchParams({ motsCles: kw, commune: zone.francetravail.commune, distance: String(zone.francetravail.distance), range: "0-149", publieeDepuis: "31" });
  const j = await getJSON(`https://api.francetravail.io/partenaire/offresdemploi/v2/offres/search?${p}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
  return (j.resultats || []).map(o => ({
    source: "France Travail", title: o.intitule, company: o.entreprise?.nom || "Entreprise non précisée",
    location: o.lieuTravail?.libelle || zone.label, date: o.dateCreation, contract: [o.typeContratLibelle, o.dureeTravailLibelleConverti].filter(Boolean).join(" · "),
    description: o.description, url: o.origineOffre?.urlOrigine || `https://candidat.francetravail.fr/offres/recherche/detail/${o.id}`,
    skills: (o.competences || []).map(c => c.libelle),
  }));
}

// --- JSearch (Google for Jobs, via RapidAPI) ---
// JSearch limite le nombre de requêtes par seconde : on les fait une par une, espacées, avec une nouvelle tentative.
let jsQueue = Promise.resolve();
function jsearch(zone, kw) {
  const run = jsQueue.then(async () => {
    for (let attempt = 1; ; attempt++) {
      try { return await jsearchOnce(zone, kw); }
      catch (e) {
        if (attempt >= 3 || !/429|timeout|aborted/i.test(e.message)) throw e;
        await new Promise(r => setTimeout(r, 5000 * attempt));
      }
    }
  });
  jsQueue = run.catch(() => {}).then(() => new Promise(r => setTimeout(r, 2000)));
  return run;
}
async function jsearchOnce(zone, kw) {
  // Une seule requête par zone (tous les métiers) pour rester dans le quota gratuit.
  const p = new URLSearchParams({ query: `${kw.split(",").join(" OR ")} in ${zone.jsearch.place}`, country: zone.jsearch.country, date_posted: "month", num_pages: "1" });
  const j = await getJSON(`https://jsearch.p.rapidapi.com/search-v2?${p}`, { headers: { "X-RapidAPI-Key": ENV.JSEARCH_API_KEY, "X-RapidAPI-Host": "jsearch.p.rapidapi.com" } });
  // /search-v2 renvoie { data: { jobs: [...] } } (l'ancien /search renvoyait { data: [...] })
  const list = Array.isArray(j.data) ? j.data : (j.data?.jobs || j.jobs || []);
  if (list[0] && zone === ZONES.paris) console.log(`JSearch : champs reçus : ${Object.keys(list[0]).join(", ")}`);
  if (!list.length) console.log(`JSearch (${zone.label}) : 0 offre, clés de la réponse : ${Object.keys(j.data || j).join(", ")}`);
  return list.map(o => ({
    source: "JSearch", title: o.job_title || o.title, company: o.employer_name || o.company_name || "Entreprise non précisée",
    location: [o.job_city, o.job_country].filter(Boolean).join(", ") || o.job_location || zone.label, date: o.job_posted_at_datetime_utc || (o.job_posted_at_timestamp ? new Date(o.job_posted_at_timestamp * 1000).toISOString() : null) || o.job_posted_at || o.date_posted || null,
    contract: o.job_employment_type || "", description: o.job_description, url: o.job_apply_link || o.job_google_link,
  }));
}

// --- Collecte ---
const OUT = path.join(__dirname, "..", "public", "offers.json");
const KEEP_DAYS = 45;

async function searchZone(id) {
  const zone = ZONES[id];
  const tasks = [], errors = [];
  for (const kw of KEYWORDS) {
    if (zone.francetravail && has.francetravail) tasks.push(francetravail(zone, kw).catch(e => (errors.push(`France Travail (${zone.label}, ${kw}) : ${e.message}`), [])));
    if (zone.adzuna && has.adzuna) tasks.push(adzuna(zone, kw).catch(e => (errors.push(`Adzuna (${zone.label}, ${kw}) : ${e.message}`), [])));
  }
  if (zone.jsearch && has.jsearch) tasks.push(jsearch(zone, KEYWORDS.join(",")).catch(e => (errors.push(`JSearch (${zone.label}) : ${e.message}`), [])));
  return { offers: (await Promise.all(tasks)).flat().map(o => ({ ...o, zone: id, country: zone.country })), errors };
}

(async () => {
  let previous = { offers: [] };
  try { previous = JSON.parse(fs.readFileSync(OUT, "utf8")); } catch {}
  const now = new Date().toISOString();
  const parts = await Promise.all(Object.keys(ZONES).map(searchZone));
  // Sites carrières des grandes entreprises (sans clé)
  const cs = await careerSites(KEYWORDS);
  parts.push({ offers: cs.offers.map(o => ({ ...o, country: ZONES[o.zone].country })), errors: cs.report.filter(r => !r.ok).map(r => `Site carrière ${r.company} : ${r.error}`) });
  console.log("Sites carrières :\n" + cs.report.map(r => `  ${r.ok ? "OK " : "ERR"} ${r.company} ${r.ok ? r.count : r.error}`).join("\n"));
  const errors = parts.flatMap(p => p.errors);
  const firstSeen = new Map((previous.offers || []).map(o => [o.key, o.firstSeen]));
  const byKey = new Map();
  for (const o of parts.flatMap(p => p.offers)) {
    if (!o.url || !o.title) continue;
    const key = `${o.title}|${o.company}|${o.zone}`.toLowerCase().replace(/\s+/g, " ");
    if (!byKey.has(key)) byKey.set(key, { ...o, key, firstSeen: firstSeen.get(key) || now, lastSeen: now });
  }
  // Garde quelque temps les offres d'hier qui ne remontent plus (quota, pagination), puis les oublie.
  const limit = Date.now() - KEEP_DAYS * 864e5;
  for (const o of previous.offers || []) {
    if (!byKey.has(o.key) && new Date(o.date || o.firstSeen) > limit && Date.now() - new Date(o.lastSeen) < 7 * 864e5) byKey.set(o.key, o);
  }
  const anySource = true; // les sites carrières ne demandent pas de clé
  const out = {
    updatedAt: now, keywords: KEYWORDS,
    sources: { ...has, careerSites: true },
    zones: Object.entries(ZONES).map(([id, z]) => ({ id, label: z.label, country: z.country, available: true })),
    errors, offers: [...byKey.values()],
  };
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(out));
  console.log(`${out.offers.length} offres écrites dans public/offers.json`);
  if (errors.length) console.log("Erreurs :\n- " + errors.join("\n- "));
  if (anySource && !parts.some(p => p.offers.length)) process.exit(1);
})();
