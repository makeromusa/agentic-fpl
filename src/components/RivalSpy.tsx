"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, Crosshair, Crown, Eye, Loader2, RefreshCw, Trophy, Zap } from "lucide-react";
import RivalDetailModal, { RivalDetailData } from "@/components/RivalDetailModal";

import { EnrichedPlayer } from "@/lib/types";

interface RivalSpyProps {
  manager?: any;
  squad?: EnrichedPlayer[];
  onInspectPlayer?: (player: EnrichedPlayer) => void;
}

interface EffectiveOwnershipEntry {
  player_id: number;
  web_name: string;
  team_short: string;
  eo_percent: number;
  owned_percent: number;
  captain_count: number;
}

interface LeagueEntry {
  rank: number;
  last_rank: number;
  rank_sort: number;
  total: number;
  entry: number;
  player_name: string;
  entry_name: string;
  event_total: number;
  captain_name?: string | null;
  active_chip?: string | null;
  transfers_made?: number | null;
  transfers_cost?: number;
  live_gw_points?: number;
  live_total?: number;
  live_rank?: number;
}

export default function RivalSpy({ manager, squad = [], onInspectPlayer }: RivalSpyProps) {
  const rawLeagues = manager?.leagues || [];

  const privateLeagues = rawLeagues.filter(
    (l: any) =>
      l.admin_entry !== null ||
      l.league_type === "x" ||
      (!l.short_name?.startsWith("s") && l.short_name !== "overall")
  );
  const displayLeagues = privateLeagues.length > 0 ? privateLeagues : rawLeagues;

  const [selectedLeagueId, setSelectedLeagueId] = useState<string>("");
  const [standings, setStandings] = useState<LeagueEntry[]>([]);
  const [effectiveOwnership, setEffectiveOwnership] = useState<EffectiveOwnershipEntry[]>([]);
  const [sampledManagers, setSampledManagers] = useState<number>(0);
  const [leagueSafetyScore, setLeagueSafetyScore] = useState<number | null>(null);
  const [standingsLoading, setStandingsLoading] = useState(false);
  const [standingsError, setStandingsError] = useState<string | null>(null);

  const [inspectingRivalId, setInspectingRivalId] = useState<number | null>(null);
  const [rivalDetail, setRivalDetail] = useState<RivalDetailData | null>(null);
  const [rivalDetailLoading, setRivalDetailLoading] = useState(false);

  useEffect(() => {
    if (
      displayLeagues.length > 0 &&
      (!selectedLeagueId || !displayLeagues.some((l: any) => String(l.id) === selectedLeagueId))
    ) {
      setSelectedLeagueId(String(displayLeagues[0].id));
    }
  }, [displayLeagues, selectedLeagueId]);

  useEffect(() => {
    if (!selectedLeagueId) return;
    fetchStandings(selectedLeagueId);
  }, [selectedLeagueId]);

  const fetchStandings = async (leagueId: string) => {
    setStandingsLoading(true);
    setStandingsError(null);
    try {
      const res = await fetch(`/api/fpl/league?id=${leagueId}`);
      const data = await res.json();
      if (data.success) {
        setStandings(data.standings || []);
        setEffectiveOwnership(data.effective_ownership || []);
        setSampledManagers(data.sampled_managers || 0);
        setLeagueSafetyScore(data.league_safety_score ?? null);
      } else {
        setStandingsError(data.error || "Failed to load live standings");
      }
    } catch {
      setStandingsError("Network error loading mini-league standings");
    } finally {
      setStandingsLoading(false);
    }
  };

  const handleInspectRival = async (rivalEntryId: number) => {
    setInspectingRivalId(rivalEntryId);
    setRivalDetailLoading(true);
    setRivalDetail(null);
    try {
      const userParam = manager?.id ? `&user_id=${manager.id}` : "";
      const res = await fetch(`/api/fpl/rival-team?id=${rivalEntryId}${userParam}`);
      const data = await res.json();
      if (data.success) {
        setRivalDetail(data);
      }
    } catch (e) {
      console.error("Failed to inspect rival:", e);
    } finally {
      setRivalDetailLoading(false);
    }
  };

  const activeLeague = displayLeagues.find((l: any) => String(l.id) === selectedLeagueId);
  const userEntry = standings.find((s) => s.entry === manager?.id);
  const leaderEntry = standings[0];
  const userRank = userEntry?.rank || activeLeague?.entry_rank || "-";
  const userPoints = userEntry?.total || manager?.summary_overall_points || 0;
  const leaderPoints = leaderEntry?.total || userPoints;
  const pointGap = leaderPoints - userPoints;

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-600/20 flex items-center justify-center text-emerald-700">
            <Crosshair className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Mini-League Rival Intelligence
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Live squad inspection, captaincy clashes &amp; threat matrix
            </p>
          </div>
        </div>

        {displayLeagues.length > 0 ? (
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <Trophy className="w-4 h-4 text-amber-700 shrink-0" />
            <select
              value={selectedLeagueId}
              onChange={(e) => setSelectedLeagueId(e.target.value)}
              className="flex-1 sm:flex-initial bg-[var(--bg-elevated)] border border-[var(--border-default)] focus:border-emerald-600 rounded-xl px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none transition-colors"
            >
              {displayLeagues.map((l: any) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.entry_rank ? `(#${l.entry_rank})` : ""}
                </option>
              ))}
            </select>
            <button
              onClick={() => selectedLeagueId && fetchStandings(selectedLeagueId)}
              disabled={standingsLoading}
              title="Refresh standings"
              className="p-2 rounded-xl bg-[var(--bg-elevated)] border border-[var(--border-subtle)] hover:border-emerald-600/40 text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors disabled:opacity-50"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${standingsLoading ? "animate-spin text-emerald-700" : ""}`}
              />
            </button>
          </div>
        ) : (
          <div className="text-xs text-[var(--text-muted)] bg-[var(--bg-elevated)] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)]">
            Sync your team ID to view your mini-leagues
          </div>
        )}
      </div>

      {activeLeague && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
              Your Rank
            </div>
            <div className="text-lg font-bold font-mono text-amber-700 mt-1">#{userRank}</div>
          </div>
          <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
              Leader Points
            </div>
            <div className="text-lg font-bold font-mono text-[var(--text-primary)] mt-1">
              {leaderPoints} pts
            </div>
          </div>
          <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
              Gap to Leader
            </div>
            <div
              className={`text-lg font-bold font-mono mt-1 ${
                pointGap > 0 ? "text-rose-700" : "text-emerald-700"
              }`}
            >
              {pointGap > 0 ? `-${pointGap} pts` : "Leading"}
            </div>
          </div>
          <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
            <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
              League Safety Score
            </div>
            <div className="text-lg font-bold font-mono text-sky-700 mt-1">
              {leagueSafetyScore !== null ? `${leagueSafetyScore} pts` : `${standings.length || "-"}`}
            </div>
          </div>
        </div>
      )}

      {activeLeague && leaderEntry && (
        <div className="bg-gradient-to-r from-purple-50 to-[var(--bg-elevated)] border border-purple-200 rounded-xl p-3.5 flex items-start gap-3">
          <Zap className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div className="text-xs space-y-1">
            <div className="font-semibold text-[var(--text-primary)] flex items-center gap-2">
              <span>Game-Theory Catch-Up Analysis</span>
              <span className="text-[10px] text-[var(--text-muted)] font-normal">
                Click any rival below to inspect their full 15-player team
              </span>
            </div>
            <p className="text-[var(--text-muted)] leading-relaxed">
              {pointGap === 0
                ? "You are leading this league. Shield your rank by matching the most popular template captains and minimizing unnecessary points hits."
                : `You trail ${leaderEntry.player_name} (${leaderEntry.entry_name}) by ${pointGap} pts. Click 'Inspect' to see which differentials they own and where your captaincy can swing the deficit.`}
            </p>
          </div>
        </div>
      )}

      {effectiveOwnership.length > 0 && (
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-primary)]">
              Mini-League Effective Ownership (Top {sampledManagers} Managers)
            </h4>
            <span className="text-[10px] text-[var(--text-muted)]">
              Includes starting XI + captain multipliers
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {effectiveOwnership.map((eo) => {
              const userOwns = squad.some((p) => p.id === eo.player_id);
              const isHighThreat = !userOwns && eo.eo_percent >= 40;
              return (
                <div
                  key={eo.player_id}
                  className={`rounded-lg p-2.5 border text-xs flex items-center justify-between ${
                    isHighThreat
                      ? "bg-rose-50 border-rose-500/25"
                      : userOwns
                      ? "bg-emerald-50/60 border-emerald-600/20"
                      : "bg-[var(--bg-surface)] border-[var(--border-subtle)]"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[var(--text-primary)] truncate">
                      {eo.web_name}
                    </div>
                    <div className="text-[10px] text-[var(--text-muted)] font-mono">
                      {eo.team_short} · {userOwns ? "Owned" : isHighThreat ? "Threat" : "Not owned"}
                    </div>
                  </div>
                  <div className="text-right font-mono shrink-0 ml-2">
                    <div
                      className={`text-xs font-bold ${
                        eo.eo_percent >= 100
                          ? "text-amber-700"
                          : isHighThreat
                          ? "text-rose-700"
                          : "text-emerald-700"
                      }`}
                    >
                      {eo.eo_percent}%
                    </div>
                    <div className="text-[9px] text-[var(--text-muted)]">
                      {eo.captain_count > 0 ? `${eo.captain_count}C` : `${eo.owned_percent}% own`}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="overflow-hidden border border-[var(--border-subtle)] rounded-xl">
        {standingsLoading ? (
          <div className="p-8 text-center flex flex-col items-center justify-center gap-2">
            <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
            <span className="text-xs text-[var(--text-muted)]">
              Analyzing live mini-league squads &amp; captaincy picks...
            </span>
          </div>
        ) : standingsError ? (
          <div className="p-6 text-center flex flex-col items-center justify-center gap-2">
            <AlertCircle className="w-6 h-6 text-rose-700" />
            <span className="text-xs text-[var(--text-secondary)]">{standingsError}</span>
            <button
              onClick={() => selectedLeagueId && fetchStandings(selectedLeagueId)}
              className="mt-2 text-xs bg-[var(--bg-elevated)] px-3 py-1.5 rounded-lg border border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
            >
              Try Again
            </button>
          </div>
        ) : standings.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--text-muted)]">
            No standings found for this league.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)] border-b border-[var(--border-subtle)] uppercase text-[10px] tracking-wider font-semibold">
                <tr>
                  <th className="py-2.5 px-3 w-12">Rank</th>
                  <th className="py-2.5 px-3">Manager &amp; Team</th>
                  <th className="py-2.5 px-3">Live Captain</th>
                  <th className="py-2.5 px-3 text-center">Chip</th>
                  <th className="py-2.5 px-3 text-right">GW Pts</th>
                  <th className="py-2.5 px-3 text-right">Total</th>
                  <th className="py-2.5 px-3 text-center">Spy</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {standings.slice(0, 30).map((r) => {
                  const isYou = manager?.id && r.entry === manager.id;
                  const chipLabel = r.active_chip ? (
                    <span className="text-[9px] uppercase font-mono px-1.5 py-0.5 rounded bg-purple-50 text-[#37003c] border border-purple-500/30">
                      {r.active_chip === "3xc"
                        ? "TC"
                        : r.active_chip === "bboost"
                        ? "BB"
                        : r.active_chip}
                    </span>
                  ) : (
                    <span className="text-[var(--text-muted)]">-</span>
                  );

                  const displayRank = r.live_rank ?? r.rank;
                  const displayGwPts = r.live_gw_points ?? r.event_total;
                  const displayTotal = r.live_total ?? r.total;

                  return (
                    <tr
                      key={r.entry}
                      className={`transition-colors hover:bg-[var(--bg-hover)] ${
                        isYou ? "bg-emerald-50/60 font-semibold" : ""
                      }`}
                    >
                      <td className="py-3 px-3 font-mono">
                        {displayRank === 1 ? (
                          <span className="text-amber-700 font-bold">#1</span>
                        ) : displayRank === 2 ? (
                          <span className="text-slate-600 font-bold">#2</span>
                        ) : displayRank === 3 ? (
                          <span className="text-amber-700 font-bold">#3</span>
                        ) : (
                          <span className="text-[var(--text-muted)]">#{displayRank}</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[var(--text-primary)]">{r.entry_name}</span>
                          {isYou && (
                            <span className="bg-[#37003c] text-white text-[9px] font-black px-1.5 py-0.2 rounded-full">
                              YOU
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">{r.player_name}</div>
                      </td>
                      <td className="py-3 px-3">
                        {r.captain_name ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-amber-700">
                            <Crown className="w-3 h-3 shrink-0" />
                            <span>{r.captain_name}</span>
                          </span>
                        ) : (
                          <span className="text-[var(--text-muted)] text-[11px]">-</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center">{chipLabel}</td>
                      <td className="py-3 px-3 font-mono text-right text-[var(--text-secondary)]">
                        {displayGwPts ?? "-"}
                      </td>
                      <td className="py-3 px-3 font-mono text-right font-bold text-emerald-700">
                        {displayTotal}
                      </td>
                      <td className="py-3 px-3 text-center">
                        <button
                          onClick={() => handleInspectRival(r.entry)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium bg-[var(--bg-elevated)] hover:bg-emerald-50 hover:text-emerald-700 border border-[var(--border-subtle)] hover:border-emerald-600/30 text-[var(--text-secondary)] transition-all"
                        >
                          <Eye className="w-3 h-3" />
                          <span>Inspect</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {inspectingRivalId && (
        <RivalDetailModal
          loading={rivalDetailLoading}
          rivalDetail={rivalDetail}
          onClose={() => setInspectingRivalId(null)}
          onInspectPlayer={onInspectPlayer}
        />
      )}
    </div>
  );
}
