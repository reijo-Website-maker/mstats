// CS2 Stats: serves the page and looks up real Steam stats. No dependencies, Node 18+.
const http = require("http"), fs = require("fs"), path = require("path");
const KEY = process.env.STEAM_API_KEY, PORT = process.env.PORT || 3000;
if (!KEY) console.warn("STEAM_API_KEY is not set. Lookups will fail until you set it.");
const API = "https://api.steampowered.com";
const cache = new Map(), hits = new Map();

function fail(code) { const e = new Error(code); e.code = code; return e; }
async function steam(url) {
  const r = await fetch(url);
  if (!r.ok) { const e = fail(r.status === 403 || r.status === 500 ? "private" : "server"); throw e; }
  return r.json();
}
async function resolveId(q) {
  q = q.trim(); let m;
  if (/^7656119\d{10}$/.test(q)) return q;
  if ((m = q.match(/steamcommunity\.com\/profiles\/(7656119\d{10})/i))) return m[1];
  if ((m = q.match(/steamcommunity\.com\/id\/([A-Za-z0-9_-]{2,32})/i))) {
    const j = await steam(`${API}/ISteamUser/ResolveVanityURL/v1/?key=${KEY}&vanityurl=${m[1]}`);
    if (j.response && j.response.success === 1) return j.response.steamid;
  }
  throw fail("notfound");
}
const WEAPONS = { ak47: "AK-47", m4a1: "M4A1/M4A4", awp: "AWP", deagle: "Desert Eagle", hkp2000: "USP/P2000", glock: "Glock-18", famas: "FAMAS", galilar: "Galil AR", ssg08: "SSG 08", p250: "P250", mp9: "MP9", aug: "AUG", sg556: "SG 553" };
const MAPS = { de_dust2: "Dust II", de_inferno: "Inferno", de_mirage: "Mirage", de_nuke: "Nuke", de_overpass: "Overpass", de_ancient: "Ancient", de_anubis: "Anubis", de_vertigo: "Vertigo", de_train: "Train" };

async function profile(id) {
  const sum = await steam(`${API}/ISteamUser/GetPlayerSummaries/v2/?key=${KEY}&steamids=${id}`);
  const p = sum.response.players[0];
  if (!p) throw fail("notfound");
  let raw;
  try { raw = await steam(`${API}/ISteamUserStats/GetUserStatsForGame/v2/?key=${KEY}&steamid=${id}&appid=730`); }
  catch (e) { throw fail(e.code === "private" ? "private" : "server"); }
  const s = {}; (raw.playerstats.stats || []).forEach(x => s[x.name] = x.value);
  const g = k => s[k] || 0;
  let hours = Math.round(g("total_time_played") / 3600);
  try {
    const o = await steam(`${API}/IPlayerService/GetOwnedGames/v1/?key=${KEY}&steamid=${id}&include_played_free_games=1&appids_filter[0]=730`);
    const game = o.response.games && o.response.games[0];
    if (game) hours = Math.round(game.playtime_forever / 60);
  } catch (e) {}
  const matches = g("total_matches_played"), wins = g("total_matches_won");
  const hitsSum = k => g("total_hits_" + k);
  const body = [hitsSum("head"), hitsSum("chest"), hitsSum("stomach"), hitsSum("left_arm") + hitsSum("right_arm"), hitsSum("left_leg") + hitsSum("right_leg")];
  const bt = body.reduce((a, b) => a + b, 0) || 1;
  const weapons = Object.keys(WEAPONS).map(k => [WEAPONS[k], g("total_kills_" + k), 0]).filter(w => w[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const maps = Object.keys(MAPS).filter(k => g("total_rounds_map_" + k) > 0).map(k => [MAPS[k], Math.round(g("total_wins_map_" + k) / g("total_rounds_map_" + k) * 100)]);
  return { stats: {
    name: p.personaname, created: p.timecreated ? new Date(p.timecreated * 1000).toISOString().slice(0, 10) : "",
    hours, matches, wins, losses: Math.max(0, matches - wins), kills: g("total_kills"), deaths: g("total_deaths"),
    headshots: g("total_kills_headshot"), damage: g("total_damage_done"), rounds: g("total_rounds_played"),
    acc: g("total_shots_fired") ? g("total_shots_hit") / g("total_shots_fired") * 100 : 0,
    hit: body.map(x => Math.round(x / bt * 100)), weapons, maps } };
}
function send(res, code, body, type) {
  res.writeHead(code, { "Content-Type": type || "application/json", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
  res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
http.createServer(async (req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname === "/api/profile") {
    const ip = req.headers["x-forwarded-for"] || req.socket.remoteAddress, now = Date.now();
    const h = (hits.get(ip) || []).filter(t => now - t < 60000); h.push(now); hits.set(ip, h);
    if (h.length > 20) return send(res, 429, { error: "server" });
    try {
      const id = await resolveId(u.searchParams.get("q") || "");
      const c = cache.get(id);
      if (c && now - c.t < 300000) return send(res, 200, c.v);
      const v = await profile(id); cache.set(id, { t: now, v }); return send(res, 200, v);
    } catch (e) { return send(res, e.code === "notfound" ? 404 : e.code === "private" ? 403 : 502, { error: e.code || "server" }); }
  }
  if (u.pathname === "/" || u.pathname === "/index.html")
    return fs.readFile(path.join(__dirname, "public", "index.html"), (err, d) => err ? send(res, 500, "error", "text/plain") : send(res, 200, d, "text/html; charset=utf-8"));
  send(res, 404, "Not found", "text/plain");
}).listen(PORT, () => console.log("CS2 Stats running on port " + PORT));