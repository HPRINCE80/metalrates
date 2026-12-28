# Metal Rates (Next.js) made by Manu Tech Solution
Gold / Silver / Platinum rates in INR, with a making-charges + GST calculator and live updates (polls every 30s).

## Run locally
```
npm install & npm i 
cp .env.example .env.local   # add your METAL_API_KEY
npm run dev
```
Open http://localhost:3000. Without a key, the app runs in demo mode with drifting sample rates.

## Deploy on Vercel
1. Push this folder to GitHub and import it on vercel.com.
2. Add env vars: `METAL_API_KEY` (from metalpriceapi.com) and optionally `IMPORT_DUTY` (default 1.06).
3. Deploy.

## Customize
- Per-city premiums: `CITIES` in `app/page.js`
- Poll interval: `POLL_MS` in `app/page.js`
- Cache time / data source: `app/api/rates/route.js`

## Customer area (/admin)
Set `ADMIN_PASSCODE` and `SESSION_SECRET` to enable the passcode-protected customer area.

### MongoDB storage
Set `MONGO_URI` to a MongoDB Atlas or MongoDB connection string. Optionally set `MONGO_DB_NAME` (default: `metalrates`). On Vercel, add both variables in Project Settings > Environment Variables and allow the deployed app IP/network in MongoDB Atlas.

The app uses MongoDB for customer, sale, loan, commitment and payment records when `MONGO_URI` is configured. Upstash Redis is used as the next fallback, and local development falls back to `data/customers.json` when no database is configured.
