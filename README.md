# Mes offres d'emploi

Site qui rassemble chaque matin les offres **Data Engineer, Analytics Engineer et Data Analyst** à Paris et alentours, au Royaume-Uni, en Suisse, en Inde, au Luxembourg et au Japon, et les classe selon leur correspondance avec ton CV.

## Comment ça marche

- `scripts/fetch-jobs.js` interroge les API et écrit `public/offers.json`.
  - **France Travail** : Paris et 50 km autour.
  - **Adzuna** : Paris, Royaume-Uni, Suisse, Inde.
  - **JSearch** (Google Jobs, qui reprend LinkedIn, Indeed, Welcome to the Jungle et beaucoup de sites carrières) : Paris, Japon, Luxembourg.
  - **Sites carrières des grandes entreprises** (`scripts/career-sites.js`, sans clé) : les entreprises dont le site carrière repose sur Workday ou SmartRecruiters (Sanofi, Airbus, Air Liquide, Pernod Ricard, Renault, Stellantis, Michelin, Chanel, Accenture…). La liste se complète en haut du fichier. Les groupes qui ont un site maison (L'Oréal, Orange, TotalEnergies, BNP Paribas…) sont couverts via Google Jobs quand ils y publient.
- `public/index.html` est le site. Il lit `offers.json`, extrait les compétences de ton CV et de chaque offre, puis calcule le score.
- `.github/workflows/daily.yml` lance la collecte tous les jours à 6 h (heure de Paris) et publie le site sur GitHub Pages.

## Clés d'API (gratuites)

| Source | Où s'inscrire | Variables |
|---|---|---|
| Adzuna | https://developer.adzuna.com/signup | `ADZUNA_APP_ID`, `ADZUNA_APP_KEY` |
| France Travail | https://francetravail.io (créer une application, API « Offres d'emploi v2 ») | `FRANCE_TRAVAIL_CLIENT_ID`, `FRANCE_TRAVAIL_CLIENT_SECRET` |
| JSearch | https://rapidapi.com (API « JSearch », plan gratuit) | `JSEARCH_API_KEY` |

Sur GitHub, ajoute-les dans *Settings → Secrets and variables → Actions*. En local, copie `.env.example` en `.env`.

## Lancer en local

```bash
node scripts/fetch-jobs.js        # Node 18 ou plus
cd public && python3 -m http.server 8000
# puis ouvre http://localhost:8000
```

Sans clé, le site affiche des offres de démonstration fictives.

## Tester les sites carrières

Onglet Actions › « Tester les sites carrières » › Run workflow : affiche pour chaque entreprise si la lecture fonctionne.

## Réglages

- Métiers recherchés : variable `KEYWORDS` (ex. `data engineer,analytics engineer,data analyst`).
- Zones : objet `ZONES` en haut de `scripts/fetch-jobs.js`.
- Compétences reconnues : objet `SKILLS` dans `public/index.html`.
