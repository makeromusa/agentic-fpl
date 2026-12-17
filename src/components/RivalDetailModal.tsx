"use client";

import React from "react";
import { CheckCircle2, Crown, Loader2, ShieldAlert, ShieldCheck, Swords, X } from "lucide-react";
import { EnrichedPlayer } from "@/lib/types";
import { formatCost } from "@/lib/fpl-utils";

export interface RivalDetailData {
  rival: {
    id: number;
    name: string;
    player_name: string;
    total_points: number;
    rank: number;
    bank: number;
    value: number;
    transfers_made: number;
    transfers_cost: number;
    active_chip: string | null;
  };
  squad: EnrichedPlayer[];
  captain: EnrichedPlayer | null;
  vice_captain: EnrichedPlayer | null;
  comparison: {
    threat_differentials: EnrichedPlayer[];
    shared_core: EnrichedPlayer[];
    user_captain: EnrichedPlayer | null;
    rival_captain: EnrichedPlayer | null;
    captain_matchup: {
      same: boolean;
      user_pick: string;
      rival_pick: string;
    };
  };
}

interface RivalDetailModalProps {
  loading: boolean;
  rivalDetail: RivalDetailData | null;
  onClose: () => void;
  onInspectPlayer?: (player: EnrichedPlayer) => void;
}

export default function RivalDetailModal({
  loading,
  rivalDetail,
  onClose,
  onInspectPlayer,
}: RivalDetailModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl max-h-[90vh] bg-[var(--bg-surface)] border border-[var(--border-default)] rounded-2xl shadow-2xl overflow-y-auto flex flex-col">
        <div className="sticky top-0 z-10 flex items-center justify-between p-5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-purple-50 border border-purple-500/25 flex items-center justify-center text-[#37003c]">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)] flex items-center gap-2">
                {rivalDetail?.rival.name || "Rival Squad Inspection"}
                {rivalDetail?.rival.active_chip && (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-50 text-[#37003c] border border-purple-500/30">
                    CHIP: {rivalDetail.rival.active_chip.toUpperCase()}
                  </span>
                )}
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                Managed by {rivalDetail?.rival.player_name || "Manager"} · Rank #
                {rivalDetail?.rival.rank?.toLocaleString() || "-"}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-700" />
              <p className="text-xs text-[var(--text-muted)]">
                Loading rival starting XI, captaincy and threat differentials...
              </p>
            </div>
          ) : rivalDetail ? (
            <>
              <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
                    Your Captain
                  </div>
                  <div className="text-sm font-bold text-emerald-700 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span>{rivalDetail.comparison.captain_matchup.user_pick}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] flex items-center gap-1.5">
                    {rivalDetail.comparison.captain_matchup.same ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        <span>Matched captain pick. No rank divergence on this fixture.</span>
                      </>
                    ) : (
                      <>
                        <Swords className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                        <span>Differential captaincy. This match will swing the gap between you.</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="space-y-1 border-t sm:border-t-0 sm:border-l border-[var(--border-subtle)] sm:pl-4 pt-3 sm:pt-0">
                  <div className="text-[11px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
                    Rival&apos;s Captain
                  </div>
                  <div className="text-sm font-bold text-amber-700 flex items-center gap-1.5">
                    <Crown className="w-3.5 h-3.5 shrink-0" />
                    <span>{rivalDetail.comparison.captain_matchup.rival_pick}</span>
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Transfers made:{" "}
                    <strong className="text-[var(--text-primary)]">{rivalDetail.rival.transfers_made}</strong>
                    {rivalDetail.rival.transfers_cost > 0 && (
                      <span className="text-rose-700 font-mono ml-1">
                        (-{rivalDetail.rival.transfers_cost}pts hit)
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-rose-700 uppercase tracking-wider flex items-center gap-1.5">
                    <ShieldAlert className="w-4 h-4" />
                    Threat Differentials ({rivalDetail.comparison.threat_differentials.length})
                  </h4>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    Players they own that you don&apos;t
                  </span>
                </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {rivalDetail.comparison.threat_differentials.map((p) => (
                    <button
                      type="button"
                      key={p.id}
                      onClick={() => onInspectPlayer?.(p)}
                      className="text-left bg-[var(--bg-elevated)] border border-rose-200 hover:border-rose-400 rounded-xl p-2.5 flex items-center justify-between transition-colors"
                    >
                      <div>
                        <div className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1">
                          {p.web_name}
                          {p.is_captain && (
                            <span className="text-[9px] text-amber-700 font-black">(C)</span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] font-mono">
                          {p.team_short} · {formatCost(p.now_cost)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-xs font-bold font-mono text-emerald-700">
                          {p.total_points}pts
                        </div>
                        <div className="text-[10px] text-[var(--text-muted)] font-mono">
                          Form {p.form}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wider flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  Rival&apos;s Full Squad Sheet
                </h4>

                <div className="overflow-x-auto border border-[var(--border-subtle)] rounded-xl">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[var(--bg-elevated)] text-[var(--text-muted)] text-[10px] uppercase font-semibold">
                      <tr>
                        <th className="py-2 px-3">Role</th>
                        <th className="py-2 px-3">Player</th>
                        <th className="py-2 px-3">Team</th>
                        <th className="py-2 px-3 text-right">Cost</th>
                        <th className="py-2 px-3 text-right">Form</th>
                        <th className="py-2 px-3 text-right">Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {rivalDetail.squad.map((p) => (
                        <tr
                          key={p.id}
                          className={`hover:bg-[var(--bg-elevated)] ${
                            !p.is_starting ? "opacity-60 bg-black/10" : ""
                          }`}
                        >
                          <td className="py-2 px-3 font-mono text-[11px]">
                            {p.is_starting ? (
                              <span className="text-emerald-700 font-semibold">XI</span>
                            ) : (
                              <span className="text-[var(--text-muted)]">Sub</span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-medium text-[var(--text-primary)] flex items-center gap-1.5">
                            <span>{p.web_name}</span>
                            {p.is_captain && (
                              <span className="bg-amber-400 text-black text-[9px] font-black px-1.5 py-0.2 rounded-full">
                                C
                              </span>
                            )}
                            {p.is_vice_captain && (
                              <span className="bg-gray-300 text-black text-[9px] font-black px-1.5 py-0.2 rounded-full">
                                V
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-3 font-mono text-[var(--text-muted)]">
                            {p.team_short}
                          </td>
                          <td className="py-2 px-3 font-mono text-right text-[var(--text-secondary)]">
                            {formatCost(p.now_cost)}
                          </td>
                          <td className="py-2 px-3 font-mono text-right text-[var(--text-secondary)]">
                            {p.form}
                          </td>
                          <td className="py-2 px-3 font-mono text-right font-bold text-emerald-700">
                            {p.total_points}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          ) : (
            <div className="py-12 text-center text-xs text-[var(--text-muted)]">
              Could not load rival details. Please try again.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
