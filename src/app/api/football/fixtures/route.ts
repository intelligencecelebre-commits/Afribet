import { NextResponse } from "next/server";

export const revalidate = 3600;
export const runtime = "nodejs";

type Match = {
  id: string;
  league: string;
  country: string;
  kickoff: string;
  status: string;
  statusLong: string;
  elapsed: number | null;
  home: string;
  away: string;
  homeLogo: string | null;
  awayLogo: string | null;
  homeScore: number | null;
  awayScore: number | null;
  odds?: { home: number; draw: number; away: number } | null;
  oddsBookmaker?: string | null;
};

function dateInLome(offsetDays = 0) {
  const now = new Date();
  const local = new Date(now.toLocaleString("en-US", { timeZone: "Africa/Lome" }));
  local.setDate(local.getDate() + offsetDays);
  const y = local.getFullYear();
  const m = String(local.getMonth() + 1).padStart(2, "0");
  const d = String(local.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

const API_FOOTBALL_OPEN_STATUSES = new Set(["NS", "TBD", "1H", "HT", "2H", "ET", "BT", "P", "LIVE"]);
const FOOTBALL_DATA_OPEN_STATUSES = new Set(["SCHEDULED", "TIMED", "IN_PLAY", "PAUSED"]);

function fromApiFootball(rows: any[]): Match[] {
  // Ne jamais présenter un match terminé comme une possibilité de pari.
  return rows
    .filter((row) => API_FOOTBALL_OPEN_STATUSES.has(String(row.fixture?.status?.short ?? "")))
    .map((row) => ({
    id: `apisports-${row.fixture?.id}`,
    league: row.league?.name ?? "Compétition",
    country: row.league?.country ?? "",
    kickoff: row.fixture?.date ?? new Date().toISOString(),
    status: row.fixture?.status?.short ?? "NS",
    statusLong: row.fixture?.status?.long ?? "Programmé",
    elapsed: row.fixture?.status?.elapsed ?? null,
    home: row.teams?.home?.name ?? "Équipe domicile",
    away: row.teams?.away?.name ?? "Équipe extérieur",
    homeLogo: row.teams?.home?.logo ?? null,
    awayLogo: row.teams?.away?.logo ?? null,
    homeScore: row.goals?.home ?? null,
    awayScore: row.goals?.away ?? null,
  }));
}

function fromFootballData(rows: any[]): Match[] {
  return rows
    .filter((row) => FOOTBALL_DATA_OPEN_STATUSES.has(String(row.status ?? "")))
    .map((row) => ({
    id: `football-data-${row.id}`,
    league: row.competition?.name ?? "Compétition",
    country: row.area?.name ?? "",
    kickoff: row.utcDate ?? new Date().toISOString(),
    status: row.status ?? "SCHEDULED",
    statusLong: row.status ?? "Programmé",
    elapsed: null,
    home: row.homeTeam?.name ?? "Équipe domicile",
    away: row.awayTeam?.name ?? "Équipe extérieur",
    homeLogo: row.homeTeam?.crest ?? null,
    awayLogo: row.awayTeam?.crest ?? null,
    homeScore: row.score?.fullTime?.home ?? row.score?.halfTime?.home ?? null,
    awayScore: row.score?.fullTime?.away ?? row.score?.halfTime?.away ?? null,
  }));
}


function normalizeOddsLabel(value: string) {
  return value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
}

function extractOneXTwo(row: any): { home: number; draw: number; away: number; bookmaker: string } | null {
  const bookmakers = Array.isArray(row.bookmakers) ? row.bookmakers : [];
  for (const bookmaker of bookmakers) {
    const bets = Array.isArray(bookmaker.bets) ? bookmaker.bets : [];
    for (const bet of bets) {
      const market = normalizeOddsLabel(String(bet.name ?? ""));
      if (!(market.includes("match winner") || market.includes("fulltime result") || market === "1x2" || market.includes("winner"))) continue;
      const values = Array.isArray(bet.values) ? bet.values : [];
      const result: Record<string, number> = {};
      for (const item of values) {
        const label = normalizeOddsLabel(String(item.value ?? ""));
        const odd = Number(item.odd);
        if (!Number.isFinite(odd) || odd <= 1) continue;
        if (["home", "1", "team 1"].includes(label)) result.home = odd;
        if (["draw", "x", "tie"].includes(label)) result.draw = odd;
        if (["away", "2", "team 2"].includes(label)) result.away = odd;
      }
      if (result.home && result.draw && result.away) return { home: result.home, draw: result.draw, away: result.away, bookmaker: String(bookmaker.name ?? "Bookmaker") };
    }
  }
  return null;
}

async function attachRealOdds(matches: Match[]): Promise<Match[]> {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key || !matches.length) return matches;
  // Une requête quotidienne datée, mise en cache trois heures pour préserver le quota gratuit.
  try {
    // Quatre dates couvertes, chaque réponse étant mise en cache trois heures.
    const dayResults = await Promise.all([0, 1, 2, 3].map(async (offset) => {
      const url = new URL("https://v3.football.api-sports.io/odds");
      url.searchParams.set("date", dateInLome(offset));
      url.searchParams.set("timezone", "Africa/Lome");
      const response = await fetch(url, { headers: { "x-apisports-key": key }, next: { revalidate: 10800 } });
      if (!response.ok) return [];
      const data = await response.json();
      if (data.errors && Object.keys(data.errors).length) return [];
      return Array.isArray(data.response) ? data.response : [];
    }));
    const oddsByFixture = new Map<string, ReturnType<typeof extractOneXTwo>>();
    for (const row of dayResults.flat()) {
      const id = String(row.fixture?.id ?? "");
      const odds = extractOneXTwo(row);
      if (id && odds) oddsByFixture.set(id, odds);
    }
    return matches.map((match) => {
      const rawId = match.id.replace(/^apisports-/, "");
      const odds = oddsByFixture.get(rawId);
      return odds ? { ...match, odds: { home: odds.home, draw: odds.draw, away: odds.away }, oddsBookmaker: odds.bookmaker } : match;
    });
  } catch {
    return matches;
  }
}

async function apiFootball(): Promise<{ matches: Match[]; remaining: string | null } | null> {
  const key = process.env.API_FOOTBALL_KEY;
  if (!key) return null;
  const url = new URL("https://v3.football.api-sports.io/fixtures");
  url.searchParams.set("from", dateInLome(0));
  url.searchParams.set("to", dateInLome(3));
  url.searchParams.set("timezone", "Africa/Lome");
  const response = await fetch(url, {
    headers: { "x-apisports-key": key },
    next: { revalidate: 3600 },
  });
  if (!response.ok) throw new Error(`API-Football HTTP ${response.status}`);
  const data = await response.json();
  if (data.errors && Object.keys(data.errors).length) throw new Error("API-Football a retourné une erreur");
  return {
    matches: fromApiFootball(Array.isArray(data.response) ? data.response : []),
    remaining: response.headers.get("x-ratelimit-requests-remaining"),
  };
}

async function footballData(): Promise<Match[] | null> {
  const token = process.env.FOOTBALL_DATA_TOKEN;
  if (!token) return null;
  const url = new URL("https://api.football-data.org/v4/matches");
  url.searchParams.set("dateFrom", dateInLome(0));
  url.searchParams.set("dateTo", dateInLome(3));
  const response = await fetch(url, {
    headers: { "X-Auth-Token": token },
    next: { revalidate: 21600 },
  });
  if (!response.ok) throw new Error(`Football-Data HTTP ${response.status}`);
  const data = await response.json();
  return fromFootballData(Array.isArray(data.matches) ? data.matches : []);
}

export async function GET() {
  const errors: string[] = [];
  try {
    const primary = await apiFootball();
    if (primary?.matches.length) {
      return NextResponse.json({
        source: "API-Football",
        mode: "live-data",
        updatedAt: new Date().toISOString(),
        quotaRemaining: primary.remaining,
        matches: (await attachRealOdds(primary.matches)).sort((a, b) => {
          const aLive = ["1H", "HT", "2H", "ET", "BT", "P", "LIVE"].includes(a.status);
          const bLive = ["1H", "HT", "2H", "ET", "BT", "P", "LIVE"].includes(b.status);
          if (aLive !== bLive) return aLive ? -1 : 1;
          return new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime();
        }),
      });
    }
    if (process.env.API_FOOTBALL_KEY) errors.push("API-Football : aucune rencontre trouvée pour cette période.");
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Erreur API-Football");
  }

  try {
    const secondary = await footballData();
    if (secondary?.length) {
      return NextResponse.json({
        source: "Football-Data.org",
        mode: "live-data",
        updatedAt: new Date().toISOString(),
        quotaRemaining: null,
        matches: secondary.sort((a, b) => new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime()),
      });
    }
    if (process.env.FOOTBALL_DATA_TOKEN) errors.push("Football-Data.org : aucune rencontre disponible dans la couverture gratuite.");
  } catch (error) {
    errors.push(error instanceof Error ? error.message : "Erreur Football-Data.org");
  }

  return NextResponse.json({
    source: "Sources indisponibles",
    mode: "unavailable",
    updatedAt: new Date().toISOString(),
    quotaRemaining: null,
    message: errors.length ? errors.join(" · ") : "Configure les clés des API gratuites côté serveur pour charger les rencontres réelles. Aucune donnée fictive n'est utilisée.",
    matches: [],
  });
}
