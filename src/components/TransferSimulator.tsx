"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
import { EnrichedPlayer, FPLPlayer } from "@/lib/types";
import { formatCost, getPositionLabel } from "@/lib/fpl-utils";

interface TransferSimulatorProps {
  squad: EnrichedPlayer[];
  manager?: any;
  onApplySquad?: (newSquad: EnrichedPlayer[], newBankTenths: number, remainingFt: number) => void;
}

interface QueuedMove {
  sell: EnrichedPlayer;
  buy: EnrichedPlayer;
}

function computeSquadRmt(squad: EnrichedPlayer[]): number {
  if (!squad.length) return 0;
  const starters = squad.filter((p) => p.is_starting);
  const activeXi = starters.length === 11 ? starters : squad.slice(0, 11);
  const avg5GwXp =
    activeXi.reduce((sum, p) => sum + (p.xp_5gw ?? parseFloat(p.form || "3") * 4.5), 0) /
    Math.max(1, activeXi.length);
  const injuredCount = activeXi.filter(
    (p) => p.status !== "a" || (p.chance_of_playing_next_round ?? 100) < 75
  ).length;
  const raw = 45 + avg5GwXp * 1.9 - injuredCount * 5;
  return Math.max(30, Math.min(99, Math.round(raw)));
}

export default function TransferSimulator({ squad, manager, onApplySquad }: TransferSimulatorProps) {
  const [allPlayers, setAllPlayers] = useState<EnrichedPlayer[]>([]);
  const [loadingPool, setLoadingPool] = useState(true);

  const [freeTransfers, setFreeTransfers] = useState<number>(manager?.free_transfers || 1);
  const [queuedMoves, setQueuedMoves] = useState<QueuedMove[]>([]);
  const [sellPlayerId, setSellPlayerId] = useState<number>(squad[0]?.id || 0);
  const [buyPlayerId, setBuyPlayerId] = useState<number>(0);
  const [searchBuy, setSearchBuy] = useState("");

  useEffect(() => {
    if (manager?.free_transfers) {
      setFreeTransfers(Math.max(1, Math.min(5, manager.free_transfers)));
    }
  }, [manager?.free_transfers]);

  useEffect(() => {
    async function loadBootstrap() {
      try {
        const res = await fetch("/api/fpl/bootstrap");
        const data = await res.json();
        if (data.success) {
          setAllPlayers(data.players || []);
        }
      } catch (e) {
        console.error("Failed to load bootstrap players:", e);
      } finally {
        setLoadingPool(false);
      }
    }
    loadBootstrap();
  }, []);

  // Apply queued moves to derive current simulated squad and bank
  const { simulatedSquad, currentBankTenths } = useMemo(() => {
    let workingSquad = [...squad];
    let bank = manager?.last_deadline_bank ?? 0;

    for (const move of queuedMoves) {
      const sellVal = move.sell.selling_price ?? move.sell.now_cost;
      bank = bank + sellVal - move.buy.now_cost;
      workingSquad = workingSquad.map((p) =>
        p.id === move.sell.id
          ? {
              ...move.buy,
              is_starting: move.sell.is_starting,
              is_captain: move.sell.is_captain,
              is_vice_captain: move.sell.is_vice_captain,
              position_index: move.sell.position_index,
              selling_price: move.buy.now_cost,
              purchase_price: move.buy.now_cost,
            }
          : p
      );
    }

    return { simulatedSquad: workingSquad, currentBankTenths: bank };
  }, [squad, manager?.last_deadline_bank, queuedMoves]);

  const sellPlayer = simulatedSquad.find((p) => p.id === sellPlayerId) || simulatedSquad[0];
  const buyPlayer = allPlayers.find((p) => p.id === buyPlayerId);

  const sellValue = sellPlayer ? sellPlayer.selling_price ?? sellPlayer.now_cost : 0;
  const buyCost = buyPlayer ? buyPlayer.now_cost : 0;
  const previewBankTenths = buyPlayer ? currentBankTenths + sellValue - buyCost : currentBankTenths;
  const isAffordable = previewBankTenths >= 0;

  // Club limit (max 3 per Premier League club)
  const clubLimitError = useMemo(() => {
    if (!buyPlayer || !sellPlayer) return null;
    const clubCount = simulatedSquad.filter(
      (p) => p.team === buyPlayer.team && p.id !== sellPlayer.id
    ).length;
    if (clubCount >= 3) {
      return `Max 3 players from ${buyPlayer.team_short} exceeded.`;
    }
    return null;
  }, [buyPlayer, sellPlayer, simulatedSquad]);

  const totalTransfers = queuedMoves.length + (buyPlayer ? 1 : 0);
  const pointHit = Math.max(0, (totalTransfers - freeTransfers) * 4);

  const queuedXpDelta = queuedMoves.reduce((sum, m) => {
    const buyXp = m.buy.xp_5gw ?? parseFloat(m.buy.form || "4") * 5;
    const sellXp = m.sell.xp_5gw ?? parseFloat(m.sell.form || "3") * 5;
    return sum + (buyXp - sellXp);
  }, 0);

  const previewMoveDelta = buyPlayer
    ? (buyPlayer.xp_5gw ?? parseFloat(buyPlayer.form || "4") * 5) -
      (sellPlayer?.xp_5gw ?? parseFloat(sellPlayer?.form || "3") * 5)
    : 0;

  const net5GwXpDelta = Math.round((queuedXpDelta + previewMoveDelta - pointHit) * 10) / 10;

  const previewSquad = useMemo(() => {
    if (!buyPlayer || !sellPlayer) return simulatedSquad;
    return simulatedSquad.map((p) =>
      p.id === sellPlayer.id ? { ...buyPlayer, is_starting: sellPlayer.is_starting } : p
    );
  }, [simulatedSquad, buyPlayer, sellPlayer]);

  const baseRmt = useMemo(() => computeSquadRmt(squad), [squad]);
  const finalRmt = useMemo(
    () => Math.max(30, Math.min(99, computeSquadRmt(previewSquad) - (pointHit > 0 ? 2 : 0))),
    [previewSquad, pointHit]
  );

  const filteredBuyPool = useMemo(() => {
    return allPlayers
      .filter((p) => {
        const matchPos = sellPlayer ? p.element_type === sellPlayer.element_type : true;
        const notInSquad = !simulatedSquad.some((sp) => sp.id === p.id);
        const matchSearch =
          p.web_name.toLowerCase().includes(searchBuy.toLowerCase()) ||
          p.team_short?.toLowerCase().includes(searchBuy.toLowerCase());
        return matchPos && notInSquad && matchSearch;
      })
      .sort((a, b) => (b.xp_5gw ?? 0) - (a.xp_5gw ?? 0))
      .slice(0, 25);
  }, [allPlayers, sellPlayer, simulatedSquad, searchBuy]);

  const handleQueueMove = () => {
    if (!sellPlayer || !buyPlayer || !isAffordable || clubLimitError) return;
    setQueuedMoves((prev) => [...prev, { sell: sellPlayer, buy: buyPlayer }]);
    setBuyPlayerId(0);
    setSearchBuy("");
  };

  const handleRemoveMove = (index: number) => {
    setQueuedMoves((prev) => prev.filter((_, i) => i !== index));
  };

  const handleReset = () => {
    setQueuedMoves([]);
    setBuyPlayerId(0);
    setSearchBuy("");
  };

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl p-5 sm:p-6 shadow-xl flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-[var(--border-subtle)]">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-500/20 flex items-center justify-center text-[#37003c]">
            <Calculator className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              Transfer Sandbox &amp; RMT Optimizer
            </h3>
            <p className="text-xs text-[var(--text-muted)]">
              50% selling-price rules, 3-per-club validation, and 5-GW xP projections
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl px-3 py-1.5 text-xs">
          <span className="text-[var(--text-muted)] mr-1">FTs:</span>
          {[1, 2, 3, 4, 5].map((ft) => (
            <button
              key={ft}
              onClick={() => setFreeTransfers(ft)}
              className={`px-2 py-0.5 rounded font-mono font-bold transition-colors ${
                freeTransfers === ft ? "bg-[#37003c] text-white" : "text-gray-300 hover:text-[var(--text-primary)]"
              }`}
            >
              {ft}
            </button>
          ))}
        </div>
      </div>

      {queuedMoves.length > 0 && (
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3 space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
              Queued Transfers ({queuedMoves.length})
            </span>
            <div className="flex items-center gap-3">
              {onApplySquad && (
                <button
                  type="button"
                  onClick={() => {
                    const remainingFt = Math.max(0, freeTransfers - queuedMoves.length);
                    onApplySquad(simulatedSquad, currentBankTenths, remainingFt);
                    setQueuedMoves([]);
                    setBuyPlayerId(0);
                  }}
                  disabled={currentBankTenths < 0}
                  className="px-2.5 py-1 rounded-lg bg-[#37003c] hover:bg-[#4e0454] text-white text-[11px] font-semibold disabled:opacity-40"
                >
                  Save as Active Pre-Deadline Squad
                </button>
              )}
              <button
                onClick={handleReset}
                className="flex items-center gap-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {queuedMoves.map((m, idx) => (
              <div
                key={`${m.sell.id}-${m.buy.id}-${idx}`}
                className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
              >
                <span className="text-rose-700 font-medium">{m.sell.web_name}</span>
                <ArrowRight className="w-3 h-3 text-[var(--text-muted)]" />
                <span className="text-emerald-700 font-semibold">{m.buy.web_name}</span>
                <button
                  onClick={() => handleRemoveMove(idx)}
                  className="text-[var(--text-muted)] hover:text-rose-700 ml-1"
                  aria-label="Remove transfer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-[var(--bg-elevated)] border border-rose-500/20 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-rose-700 uppercase tracking-wider">
              1. Player to Sell (OUT)
            </div>
            <span className="text-[10px] text-[var(--text-muted)]">Real selling price</span>
          </div>

          <select
            value={sellPlayer?.id || 0}
            onChange={(e) => {
              setSellPlayerId(Number(e.target.value));
              setBuyPlayerId(0);
            }}
            className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] focus:border-rose-400 rounded-xl px-3 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            {simulatedSquad.map((p) => (
              <option key={p.id} value={p.id}>
                {p.web_name} ({p.team_short}) - Sell {formatCost(p.selling_price ?? p.now_cost)} | 5GW xP:{" "}
                {(p.xp_5gw ?? 0).toFixed(1)}
              </option>
            ))}
          </select>

          {sellPlayer && (
            <div className="p-3 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)]">{sellPlayer.web_name}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {sellPlayer.team_short} · {getPositionLabel(sellPlayer.element_type)}
                </div>
              </div>
              <div className="text-right font-mono">
                <div className="text-xs font-bold text-rose-700">
                  Sell: {formatCost(sellValue)}
                </div>
                <div className="text-[10px] text-[var(--text-muted)]">
                  5-GW xP {(sellPlayer.xp_5gw ?? 0).toFixed(1)}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="bg-[var(--bg-elevated)] border border-emerald-600/20 rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
              2. Target to Buy (IN)
            </div>
            <span className="text-[10px] text-[var(--text-muted)]">
              {loadingPool ? "Loading pool..." : "Sorted by 5-GW xP"}
            </span>
          </div>

          <div className="relative">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={searchBuy}
              onChange={(e) => setSearchBuy(e.target.value)}
              placeholder="Search replacement..."
              className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] focus:border-emerald-600 rounded-xl pl-8 pr-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none"
            />
          </div>

          <select
            value={buyPlayerId}
            onChange={(e) => setBuyPlayerId(Number(e.target.value))}
            className="w-full bg-[var(--bg-surface)] border border-[var(--border-default)] focus:border-emerald-600 rounded-xl px-3 py-2.5 text-xs text-[var(--text-primary)] focus:outline-none"
          >
            <option value={0}>-- Select a Transfer Target --</option>
            {filteredBuyPool.map((p) => (
              <option key={p.id} value={p.id}>
                {p.web_name} ({p.team_short}) - {formatCost(p.now_cost)} | 5GW xP:{" "}
                {(p.xp_5gw ?? 0).toFixed(1)} | xGI/90: {p.expected_goal_involvements_per_90.toFixed(2)}
              </option>
            ))}
          </select>

          {buyPlayer && (
            <div className="p-3 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[var(--text-primary)]">{buyPlayer.web_name}</div>
                <div className="text-xs text-[var(--text-muted)]">
                  {buyPlayer.team_short} · {getPositionLabel(buyPlayer.element_type)}
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="text-right font-mono">
                  <div className="text-xs font-bold text-emerald-700">
                    Buy: {formatCost(buyPlayer.now_cost)}
                  </div>
                  <div className="text-[10px] text-[var(--text-muted)]">
                    5-GW xP {(buyPlayer.xp_5gw ?? 0).toFixed(1)}
                  </div>
                </div>
                <button
                  onClick={handleQueueMove}
                  disabled={!isAffordable || Boolean(clubLimitError)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-600/30 text-emerald-700 text-xs font-semibold hover:bg-[#00ff87]/25 disabled:opacity-40 flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
          <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
            Remaining Bank
          </div>
          <div
            className={`text-base font-bold font-mono mt-1 ${
              isAffordable ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {formatCost(previewBankTenths)}
          </div>
          <div className="text-[9px] text-[var(--text-muted)]">
            {isAffordable ? "Transfer budget valid" : "Insufficient funds"}
          </div>
        </div>

        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
          <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
            Transfer Hit Cost
          </div>
          <div
            className={`text-base font-bold font-mono mt-1 ${
              pointHit > 0 ? "text-amber-700" : "text-emerald-700"
            }`}
          >
            {pointHit > 0 ? `-${pointHit} pts` : "0 pts (Free)"}
          </div>
          <div className="text-[9px] text-[var(--text-muted)]">
            {totalTransfers} move(s) vs {freeTransfers} FT
          </div>
        </div>

        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
          <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
            5-GW xP Delta
          </div>
          <div
            className={`text-base font-bold font-mono mt-1 ${
              net5GwXpDelta >= 0 ? "text-emerald-700" : "text-rose-700"
            }`}
          >
            {totalTransfers > 0
              ? net5GwXpDelta >= 0
                ? `+${net5GwXpDelta} xP`
                : `${net5GwXpDelta} xP`
              : "-"}
          </div>
          <div className="text-[9px] text-[var(--text-muted)]">Net after hits</div>
        </div>

        <div className="bg-[var(--bg-elevated)] border border-[var(--border-subtle)] rounded-xl p-3">
          <div className="text-[10px] text-[var(--text-muted)] uppercase tracking-wider font-semibold">
            RMT Squad Rating
          </div>
          <div className="text-base font-bold font-mono text-[#37003c] mt-1">
            {finalRmt}/100
          </div>
          <div className="text-[9px] text-[var(--text-muted)]">
            {totalTransfers > 0 ? `Base ${baseRmt} -> ${finalRmt}` : "Live 5-GW squad strength"}
          </div>
        </div>
      </div>

      {(buyPlayer || queuedMoves.length > 0) && (
        <div
          className={`p-4 rounded-xl border flex items-start gap-3 ${
            isAffordable && !clubLimitError && net5GwXpDelta >= 0
              ? "bg-emerald-50 border-emerald-500/25"
              : "bg-rose-50 border-rose-500/25"
          }`}
        >
          {isAffordable && !clubLimitError && net5GwXpDelta >= 0 ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-700 shrink-0 mt-0.5" />
          )}

          <div className="text-xs space-y-1">
            <div className="font-bold text-[var(--text-primary)]">
              {buyPlayer
                ? `Evaluation: ${sellPlayer?.web_name} to ${buyPlayer.web_name}`
                : `Evaluation: ${queuedMoves.length} Queued Transfer(s)`}
            </div>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              {clubLimitError
                ? clubLimitError
                : !isAffordable
                ? `This move is unaffordable by ${formatCost(Math.abs(previewBankTenths))}. Downgrade another position first or select a cheaper replacement.`
                : net5GwXpDelta > 0
                ? `Positive expected value (+${net5GwXpDelta} xP over 5 GWs after ${pointHit > 0 ? `a -${pointHit} hit` : "0 hits"}) factoring in fixture difficulty, expected minutes, and per-90 xGI.`
                : `Marginal move (${net5GwXpDelta} xP over 5 GWs). Rolling your free transfer or targeting a stronger fixture swing may yield higher returns.`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
