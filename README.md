# CS2 Stats website

Real Steam lookups: paste any public Steam profile URL and the server fetches the stats.

## Run it locally
1. Get a free Steam Web API key: https://steamcommunity.com/dev/apikey
2. `STEAM_API_KEY=yourkey node server.js` (Node 18+)
3. Open http://localhost:3000

## Put it online for everyone (Render, free tier)
1. Upload this folder to a GitHub repository.
2. On render.com choose New > Web Service and connect the repository.
3. Build command: leave empty. Start command: `node server.js`
4. Add an environment variable `STEAM_API_KEY` with your key. Deploy.
Railway, Fly.io and any Node host work the same way.

## Limits
- The player must set Game details to Public in Steam privacy settings.
- Steam only exposes lifetime totals: kills, deaths, headshots, damage, rounds, matches, weapon kills, map round wins and hit groups. Premier rating, aim scores, clutches and match history come from Leetify, not Steam, so live lookups hide those sections.
