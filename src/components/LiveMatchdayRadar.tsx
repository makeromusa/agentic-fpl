"use client";

import React, { useEffect, useState } from "react";
import { Activity, ArrowRight, Loader2, ShieldCheck, UserCheck, Zap } from "lucide-react";
import { EnrichedPlayer } from "@/lib/types";
import { formatCost } from "@/lib/fpl-utils";

interface LiveMatchdayProps {
  squad: EnrichedPlayer[];
  manager?: any;
  onInspectPlayer?: (player: EnrichedPlayer) => void;
}

interface LiveElementStats {
  total_points: number;
  minutes: number;
  bps: number;
  bonus: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
}

export default function LiveMatchdayRadar({ squad, manager, onInspectPlayer }: LiveMatchdayProps) {
  const starters = squad.filter((p) => p.is_starting);
  const bench = squad.filter((p) => !p.is_starting);

  const captain = squad.find((p) => p.is_captain) || starters[0];
  const viceCaptain = squad.find((p) => p.is_vice_captain) || starters[1];

  const [dnpPlayerIds, setDnpPlayerIds] = useState<number[]>([]);
  const [liveStats, setLiveStats] = useState<Record<number, LiveElementStats>>({});
  const [liveEvent, setLiveEvent] = useState<number | null>(null);
  const [loadingLive, setLoadingLive] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadLive() {
      setLoadingLive(true);
      try {
        const gwParam = manager?.current_event ? `?event=${manager.current_event}` : "";
        const res = await fetch(`/api/fpl/live${gwParam}`);
        const data = await res.json();
        if (active && data.success) {
          setLiveStats(data.elements || {});
          setLiveEvent(data.event ?? null);
        }
      } catch (e) {
        console.error("Failed loading live GW stats:", e);
      } finally {
        if (active) setLoadingLive(false);
      }
    }
    loadLive();
    return () => {
      active = false;
    };
  }, [manager?.current_event]);

  const toggleDnp = (id: number) => {
    setDnpPlayerIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const getPlayerPts = (p: EnrichedPlayer): number => {
    if (dnpPlayerIds.includes(p.id)) return 0;
    return liveStats[p.id]?.total_points ?? 0;
  };

  const dnpStarters = starters.filter((p) => dnpPlayerIds.includes(p.id));
  const availableBench = bench.filter((p) => !dnpPlayerIds.includes(p.id));

  const autoSubstitutions: Array<{ out: EnrichedPlayer; in: EnrichedPlayer; pointsGained: number }> =
    [];

  dnpStarters.forEach((outPlayer) => {
    const subCandidate =
      outPlayer.element_type === 1
        ? availableBench.find((b) => b.element_type === 1)
        : availableBench.find((b) => b.element_type !== 1);

    if (subCandidate && !autoSubstitutions.some((s) => s.in.id === subCandidate.id)) {
      autoSubstitutions.push({
        out: outPlayer,
        in: subCandidate,
        pointsGained: getPlayerPts(subCandidate),
      });
    }
  });

  const captainDnp = dnpPlayerIds.includes(captain?.id ?? -1);
  const effectiveCaptain = captainDnp ? viceCaptain : captain;

  const basePoints = starters.reduce((acc, p) => {
    if (dnpPlayerIds.includes(p.id)) return acc;
    const isCap = p.id === effectiveCaptain?.id;
    const pts = getPlayerPts(p);
    return acc + (isCap ? pts * 2 : pts);
  }, 0);

  const subPoints = autoSubstitutions.reduce((acc, s) => acc + s.pointsGained, 0);
  const totalLivePoints = basePoints + subPoints;

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-500/20 flex items-center justify-center text-emerald-700">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
              Live Matchday Radar {liveEvent ? `(GW${liveEvent})` : ""}
              <span className="flex items-center gap-1 text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-500/25 px-2 py-0.5 rounded-full font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                LIVE FEED
              </span>
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              Official gameweek points, BPS, minutes played, and auto-sub simulation
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 bg-[var(--bg-elevated)] border border-[var(--border-default)] rounded-xl px-4 py-2">
          <div className="text-right">
            <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
              Live GW Points
            </div>
            <div className="text-xl font-bold font-mono text-emerald-700">
              {loadingLive ? "..." : `${totalLivePoints} pts`}
            </div>
          </div>
          {manager?.summary_overall_rank && (
            <div className="border-l border-[var(--border-subtle)] pl-3 text-right">
              <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
                Overall Rank
              </div>
              <div className="text-sm font-bold font-mono text-amber-700">
                #{manager.summary_overall_rank.toLocaleString()}
              </div>
            </div>
          )}
        </div>
      </div>

      {captainDnp && effectiveCaptain && (
        <div className="bg-amber-50 border border-amber-500/25 rounded-xl p-3.5 flex items-center gap-3">
          <Zap className="w-5 h-5 text-amber-700 shrink-0" />
          <div className="text-xs space-y-0.5">
            <div className="font-bold text-amber-700">Captaincy Failover Activated</div>
            <div className="text-[var(--text-secondary)]">
              {captain?.web_name} marked DNP. Armband fails over to Vice-Captain{" "}
              <strong className="text-[var(--text-primary)]">{effectiveCaptain.web_name}</strong> (2x points active).
            </div>
          </div>
        </div>
      )}

      <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
            <UserCheck className="w-4 h-4 text-emerald-700" />
            Auto-Sub Simulator
          </div>
          <span className="text-[11px] text-[var(--text-muted)]">
            Toggle any starter to DNP to test bench promotions
          </span>
        </div>

        {autoSubstitutions.length === 0 ? (
          <div className="text-xs text-[var(--text-muted)] py-2 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-700" />
            All 11 starters active. No auto-subs triggered.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            {autoSubstitutions.map((sub, i) => (
              <div
                key={i}
                className="bg-[var(--bg-surface)] border border-emerald-600/30 rounded-xl p-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-rose-700 font-bold line-through">
                    {sub.out.web_name} (DNP)
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="text-emerald-700 font-bold">{sub.in.web_name}</span>
                </div>
                <div className="font-mono text-xs font-bold text-emerald-700">
                  +{sub.pointsGained} pts
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {loadingLive ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
          Loading live gameweek stats...
        </div>
      ) : (
        <div className="space-y-2">
          <div className="flex justify-between items-center text-xs text-[var(--text-muted)] px-1 font-semibold uppercase">
            <span>Starting XI (Live Feed)</span>
            <span>GW Points &amp; BPS</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {starters.map((p) => {
              const isDnp = dnpPlayerIds.includes(p.id);
              const isCap = p.id === effectiveCaptain?.id;
              const stats = liveStats[p.id];
              const pts = isDnp ? 0 : stats?.total_points ?? 0;
              const finalPts = isCap ? pts * 2 : pts;

              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-xl border transition-all flex items-center justify-between ${
                    isDnp
                      ? "bg-rose-500/5 border-rose-500/20 opacity-60"
                      : "bg-[var(--bg-elevated)] border-[var(--border-subtle)] hover:border-[var(--border-default)]"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <button
                      onClick={() => toggleDnp(p.id)}
                      title={isDnp ? "Mark as Playing" : "Simulate DNP (Did Not Play)"}
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border transition-colors ${
                        isDnp
                          ? "bg-rose-500/20 text-rose-700 border-rose-500/30"
                          : "bg-[var(--bg-surface)] text-[var(--text-muted)] border-[var(--border-subtle)] hover:text-[var(--text-primary)]"
                      }`}
                    >
                      {isDnp ? "DNP" : `${stats?.minutes ?? 0}'`}
                    </button>

                    <div>
                      <button
                        type="button"
                        onClick={() => onInspectPlayer?.(p)}
                        className="text-xs font-bold text-[var(--text-primary)] hover:underline flex items-center gap-1.5 text-left"
                      >
                        <span>{p.web_name}</span>
                        {isCap && (
                          <span className="bg-amber-400 text-black text-[9px] font-black px-1.5 py-0.2 rounded-full">
                            C (2x)
                          </span>
                        )}
                        {p.is_vice_captain && !captainDnp && (
                          <span className="bg-gray-300 text-black text-[9px] font-black px-1.5 py-0.2 rounded-full">
                            V
                          </span>
                        )}
                      </button>
                      <div className="text-[10px] text-[var(--text-muted)] font-mono">
                        {p.team_short} · {p.now_cost ? formatCost(p.now_cost) : ""}
                      </div>
                    </div>
                  </div>

                  <div className="text-right">
                    <div
                      className={`text-sm font-bold font-mono ${
                        isDnp ? "text-rose-700 line-through" : "text-emerald-700"
                      }`}
                    >
                      {finalPts} pts
                    </div>
                    <div className="text-[9px] text-[var(--text-muted)] font-mono">
                      BPS: {stats?.bps ?? 0}
                      {stats?.bonus ? ` (+${stats.bonus}B)` : ""}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
