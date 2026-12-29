"use client";
import { useCallback, useEffect, useMemo, useState } from "react";

type Fixture = {
  id: string; league: string; country?: string; kickoff: string; status?: string; statusLong?: string;
  elapsed?: number | null; home: string; away: string; homeLogo?: string | null; awayLogo?: string | null;
  homeScore?: number | null; awayScore?: number | null;
  odds?: { home: number; draw: number; away: number } | null; oddsBookmaker?: string | null;
};
type ApiResult = { source: string; mode: "live-data" | "unavailable"; message?: string; quotaRemaining: string | null; updatedAt?: string; matches: Fixture[] };

function isLive(status?: string) { return ["1H", "HT", "2H", "ET", "BT", "P", "LIVE", "IN_PLAY", "PAUSED"].includes(status ?? ""); }
function dateLabel(value: string) {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Lome" }).format(new Date(value));
}

export default function Matches({ liveOnly = false }: { liveOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [api, setApi] = useState<ApiResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<any[]>([]);
  const [stake, setStake] = useState("1000");
  const [refreshing, setRefreshing] = useState(false);

  const loadMatches = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setRefreshing(true);
    try {
      const response = await fetch("/api/football/fixtures", { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json() as ApiResult;
      setApi(data);
    } catch {
      setApi({ source: "Sources indisponibles", mode: "unavailable", message: "Impossible de joindre les fournisseurs. Aucune donnée fictive n'est affichée.", quotaRemaining: null, matches: [] });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadMatches();
    // L'actualisation de l'interface reste espacée pour respecter les quotas gratuits.
    const timer = window.setInterval(() => { void loadMatches(true); }, 60 * 60 * 1000);
    return () => window.clearInterval(timer);
  }, [loadMatches]);

  const matches = useMemo(() => (api?.matches ?? []).filter((f) => (!liveOnly || isLive(f.status)) && (f.home + f.away + f.league + (f.country ?? "")).toLowerCase().includes(q.toLowerCase())), [api, liveOnly, q]);

  const add = (f: Fixture, pick: string, odd: number) => setSelected((a) => [...a.filter((x) => x.id !== f.id), { id: f.id, match: `${f.home} – ${f.away}`, pick, odd }]);
  const total = selected.reduce((a, x) => a * x.odd, Number(stake) || 0);

  return <div className="grid">
    <section>
      <div className="api-status"><span className={api?.mode === "live-data" ? "status-dot live" : "status-dot"} />
        <div><b>{loading ? "Connexion aux données football…" : api?.source ?? "Source non disponible"}</b><small>{loading ? "Chargement" : api?.mode === "live-data" ? "Données fournisseurs · cache serveur activé" : api?.message ?? "Données temporairement indisponibles"}</small></div>
        {api?.quotaRemaining && <small className="quota">Quota restant : {api.quotaRemaining}</small>}
        <button type="button" className="refresh-btn" disabled={refreshing} onClick={() => void loadMatches()}>{refreshing ? "Actualisation…" : "Actualiser"}</button>
      </div>
      <input className="search" placeholder="Rechercher une équipe ou compétition" value={q} onChange={(e) => setQ(e.target.value)} />
      {matches.length ? matches.map((f) => {
        const live = isLive(f.status);
        return <article className="match" key={f.id}>
          <small>{f.league}{f.country ? ` · ${f.country}` : ""} · {dateLabel(f.kickoff)} {live ? ` · ${f.elapsed ?? "LIVE"}′` : ""}</small>
          <h3>{f.home} <i>{live ? `${f.homeScore ?? 0} - ${f.awayScore ?? 0}` : "VS"}</i> {f.away}</h3>
          <div className="fixture-state">{live ? "EN DIRECT" : f.statusLong ?? "Programmé"}</div>
          {f.odds ? <><div className="odds">
            <button onClick={() => add(f, "1", f.odds!.home)}>1<b>{f.odds.home.toFixed(2)}</b></button>
            <button onClick={() => add(f, "N", f.odds!.draw)}>N<b>{f.odds.draw.toFixed(2)}</b></button>
            <button onClick={() => add(f, "2", f.odds!.away)}>2<b>{f.odds.away.toFixed(2)}</b></button>
          </div><small className="odds-note">Cotes réelles fournies par API-Football · {f.oddsBookmaker ?? "Bookmaker non précisé"}</small></> : <div className="odds-unavailable"><small>Cotes indisponibles pour cette rencontre via le fournisseur configuré.</small></div>}
        </article>;
      }) : <div className="feature"><h3>{loading ? "Chargement des rencontres…" : liveOnly ? "Aucun match en direct disponible" : "Aucune rencontre disponible"}</h3><p className="muted">{api?.message ?? "Aucune donnée correspondante n'est actuellement fournie par les API configurées. Réessaie plus tard."}</p></div>}
    </section>
    {!liveOnly && <aside className="ticket"><h2>Ticket · aperçu</h2>{selected.length ? selected.map((x) => <p key={x.id}>{x.match}<br/><small>{x.pick} · cote {x.odd.toFixed(2)}</small><button onClick={() => setSelected((a) => a.filter((y) => y.id !== x.id))}>×</button></p>) : <p className="muted">Choisissez une cote disponible pour composer un aperçu de ticket.</p>}
      <label>Mise indicative (FCFA)</label><input value={stake} onChange={(e) => setStake(e.target.value.replace(/\D/g, ""))} />
      <p>Gain indicatif : <b>{selected.length ? Math.round(total).toLocaleString("fr-FR") + " FCFA" : "—"}</b></p>
      <button className="btn" disabled={!selected.length || +stake <= 0} onClick={() => alert("Aperçu uniquement : aucune mise réelle n'est acceptée par cette version.")}>Aperçu du ticket</button>
      <small>Aucune mise réelle n’est transmise depuis cette interface pour le moment.</small>
    </aside>}
  </div>;
}
