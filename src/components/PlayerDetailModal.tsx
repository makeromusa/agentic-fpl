"use client";

import React, { useEffect, useState } from "react";
import { Loader2, TrendingUp, X } from "lucide-react";
import { EnrichedPlayer } from "@/lib/types";
import { formatCost, getPositionLabel } from "@/lib/fpl-utils";

interface PlayerDetailModalProps {
  player: EnrichedPlayer;
  onClose: () => void;
  onOpenInSandbox?: (player: EnrichedPlayer) => void;
}

interface MatchHistoryRow {
  round: number;
  opponent_short: string;
  was_home: boolean;
  total_points: number;
  minutes: number;
  goals_scored: number;
  assists: number;
  clean_sheets: number;
  bonus: number;
  bps: number;
  expected_goals: number;
  expected_assists: number;
  expected_goal_involvements: number;
}

function getFdrBadgeClass(fdr: number): string {
  if (fdr <= 2) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (fdr === 3) return "bg-slate-100 text-slate-700 border-slate-200";
  if (fdr === 4) return "bg-amber-50 text-amber-800 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

export default function PlayerDetailModal({
  player,
  onClose,
  onOpenInSandbox,
}: PlayerDetailModalProps) {
  const [loading, setLoading] = useState(true);
  const [detailPlayer, setDetailPlayer] = useState<EnrichedPlayer>(player);
  const [history, setHistory] = useState<MatchHistoryRow[]>([]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/fpl/player?id=${player.id}`)
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.success) {
          setDetailPlayer({ ...player, ...d.player });
          setHistory(d.history || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [player]);

  const setPieces: string[] = [];
  if (detailPlayer.penalties_order === 1) setPieces.push("Penalties");
  if (detailPlayer.corners_and_indirect_freekicks_order === 1) setPieces.push("Corners");
  if (detailPlayer.direct_freekicks_order === 1) setPieces.push("Free Kicks");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="w-full max-w-3xl max-h-[90vh] bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-xl shadow-2xl overflow-y-auto flex flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {detailPlayer.first_name} {detailPlayer.second_name}
              </h3>
              <span className="px-2 py-0.5 rounded text-xs font-mono font-semibold bg-[#37003c] text-white">
                {detailPlayer.team_short} · {getPositionLabel(detailPlayer.element_type)}
              </span>
              {setPieces.map((sp) => (
                <span
                  key={sp}
                  className="px-2 py-0.5 rounded text-[11px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                >
                  {sp}
                </span>
              ))}
            </div>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              {detailPlayer.news ? detailPlayer.news : "Available for selection"} · Ownership{" "}
              {detailPlayer.selected_by_percent}%
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]"
            aria-label="Close player detail"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Price</div>
              <div className="text-base font-bold font-mono text-[var(--text-primary)] mt-0.5">
                {formatCost(detailPlayer.now_cost)}
              </div>
            </div>
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">5-GW xP</div>
              <div className="text-base font-bold font-mono text-emerald-700 mt-0.5">
                {(detailPlayer.xp_5gw ?? 0).toFixed(1)}
              </div>
            </div>
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">xGI / 90</div>
              <div className="text-base font-bold font-mono text-[var(--text-primary)] mt-0.5">
                {(detailPlayer.expected_goal_involvements_per_90 ?? 0).toFixed(2)}
              </div>
            </div>
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Minutes</div>
              <div className="text-base font-bold font-mono text-[var(--text-primary)] mt-0.5">
                {detailPlayer.minutes ?? 0}&apos;
              </div>
            </div>
            <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-lg p-3">
              <div className="text-[11px] font-semibold uppercase text-[var(--text-muted)]">Total Pts</div>
              <div className="text-base font-bold font-mono text-[#37003c] mt-0.5">
                {detailPlayer.total_points}
              </div>
            </div>
          </div>

          {detailPlayer.upcoming_fixtures && detailPlayer.upcoming_fixtures.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                Upcoming Fixture Schedule
              </h4>
              <div className="flex flex-wrap gap-2">
                {detailPlayer.upcoming_fixtures.slice(0, 6).map((f, i) => (
                  <div
                    key={`${f.event}-${i}`}
                    className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-semibold ${getFdrBadgeClass(
                      f.difficulty
                    )}`}
                  >
                    GW{f.event}: {f.opponent_short} ({f.is_home ? "H" : "A"}) · FDR {f.difficulty}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)] flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
              Recent Match Log (Live FPL Element Summary)
            </h4>

            {loading ? (
              <div className="py-8 flex items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-4 h-4 animate-spin text-[#37003c]" />
                Loading match-by-match stats...
              </div>
            ) : history.length === 0 ? (
              <div className="py-6 text-center text-xs text-[var(--text-muted)] border border-[var(--border-subtle)] rounded-lg">
                No match history recorded yet this season.
              </div>
            ) : (
              <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-lg">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase font-semibold border-b border-[var(--border-subtle)]">
                    <tr>
                      <th className="py-2 px-3">GW</th>
                      <th className="py-2 px-3">Opp</th>
                      <th className="py-2 px-3 text-right">Mins</th>
                      <th className="py-2 px-3 text-right">G</th>
                      <th className="py-2 px-3 text-right">A</th>
                      <th className="py-2 px-3 text-right">xGI</th>
                      <th className="py-2 px-3 text-right">BPS</th>
                      <th className="py-2 px-3 text-right">Bon</th>
                      <th className="py-2 px-3 text-right">Pts</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {history.map((h) => (
                      <tr key={h.round} className="hover:bg-[var(--bg-elevated)]">
                        <td className="py-2 px-3 font-mono font-semibold">GW{h.round}</td>
                        <td className="py-2 px-3 font-mono">
                          {h.opponent_short} ({h.was_home ? "H" : "A"})
                        </td>
                        <td className="py-2 px-3 font-mono text-right">{h.minutes}&apos;</td>
                        <td className="py-2 px-3 font-mono text-right">{h.goals_scored}</td>
                        <td className="py-2 px-3 font-mono text-right">{h.assists}</td>
                        <td className="py-2 px-3 font-mono text-right">
                          {h.expected_goal_involvements.toFixed(2)}
                        </td>
                        <td className="py-2 px-3 font-mono text-right">{h.bps}</td>
                        <td className="py-2 px-3 font-mono text-right">{h.bonus}</td>
                        <td className="py-2 px-3 font-mono text-right font-bold text-emerald-700">
                          {h.total_points}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {onOpenInSandbox && (
            <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  onOpenInSandbox(detailPlayer);
                  onClose();
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#37003c] hover:bg-[#4c0653] text-white transition-colors"
              >
                Open in Transfer Sandbox
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
