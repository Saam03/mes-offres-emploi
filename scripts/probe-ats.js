// Vérifie quels identifiants d'entreprises répondent sur les API publiques SmartRecruiters, Greenhouse et Lever.
const C = {
  smartrecruiters: ["Sodexo","Ubisoft2","BoschGroup","Visa","Equans","Decathlon","Capgemini","Atos","Eviden","SopraSteria1","Alten","Devoteam","PublicisGroupe","LVMH","Accor","Veolia","Allianz","AXA","Orange","Thales","Safran","Engie","Schneider","SaintGobain","Danone","Hermes","BNPParibas","SocieteGenerale","CreditAgricole","Carrefour","Bouygues","Vinci","Legrand","Teleperformance","Edenred","BureauVeritas","Eurofins","Capgemini1","Worldline","Ipsen","Servier","Lactalis","LOreal","TotalEnergies","Michelin","Kering","Ubisoft","Ledger","Criteo","Deezer","Amundi","Natixis","SNCF","EDF","Airfrance","AirFranceKLM","Renault","Valeo","Forvia","Faurecia","Alstom","Nexans","Arkema","Bic","Sanofi","Pernod","Dior","Chanel","Clarins","Fnac","FnacDarty","Leroy-Merlin","Auchan","Galeries","Publicis","Mazars","Forvis","EY","KPMG","Deloitte","PwC","Wavestone","Sia","Accenture"],
  greenhouse: ["datadog","doctolib","mirakl","contentsquare","alan","qonto","backmarket","spendesk","blablacar","dataiku","algolia","ledger","criteo","deezer","swile","pennylane","payfit","aircall","ubisoft","sorare","mistral","huggingface","shift","agicap","vestiaire","manomano","ovhcloud","sncf","indeed","booking","revolut","wise","monzo","deliveroo","snowflake","databricks","palantir","stripe","airbnb","rakuten","mercari","smartnews","paypay","flipkart","swiggy","zomato","razorpay","cred","phonepe","meesho"],
  lever: ["mistral","ledger","alan","qonto","welcometothejungle","malt","spotify","palantir","netflix","rakuten","mercari","paytm","swiggy","cred","zeta","meesho","gojek","grab","n26","bolt"],
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  for (const [ats, ids] of Object.entries(C)) for (const id of ids) {
    const url = ats === "smartrecruiters" ? `https://api.smartrecruiters.com/v1/companies/${id}/postings?limit=1`
      : ats === "greenhouse" ? `https://boards-api.greenhouse.io/v1/boards/${id}/jobs` : `https://api.lever.co/v0/postings/${id}?mode=json&limit=500`;
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
      const j = r.ok ? await r.json() : null;
      const n = !j ? 0 : ats === "smartrecruiters" ? j.totalFound : ats === "greenhouse" ? (j.jobs || []).length : j.length;
      const name = ats === "smartrecruiters" ? j?.content?.[0]?.company?.name : ats === "greenhouse" ? j?.jobs?.[0]?.company_name : "";
      if (n > 0) console.log(`FOUND ${ats} ${id} ${n} ${name || ""}`);
    } catch (e) {}
    await sleep(200);
  }
})();
