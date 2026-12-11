# Metal Rates (Next.js)

Gold / Silver / Platinum rates in INR, with a making-charges + GST calculator and live updates (polls every 30s).

## Run locally
```
npm install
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
Set `ADMIN_PASSCODE` and `SESSION_SECRET` to enable the passcode-protected customer area. For deployment on Vercel, configure both `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`; local development stores customers in the ignored `data/customers.json` file.
