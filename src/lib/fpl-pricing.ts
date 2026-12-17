import { FPLPick, FPLPlayer } from "./types";

export interface FPLTransferRecord {
  element_in: number;
  element_in_cost: number;
  element_out: number;
  element_out_cost: number;
  event: number;
  time: string;
}

export interface FPLHistoryEvent {
  event: number;
  event_transfers: number;
  event_transfers_cost: number;
}

export interface FPLChipRecord {
  name: string;
  event: number;
}

/**
 * Applies the official FPL 50% sell-on profit rule (rounded down to £0.1m).
 */
export function computeSellingPrice(nowCost: number, purchasePrice: number): number {
  if (nowCost <= purchasePrice) return nowCost;
  const profit = nowCost - purchasePrice;
  return purchasePrice + Math.floor(profit / 2);
}

/**
 * Maps each picked player to their most recent purchase price and actual selling price.
 * Players held since GW1 (no transfer-in record) default to now_cost as a conservative fallback.
 */
export function computeSquadPricing(
  picks: FPLPick[],
  transfers: FPLTransferRecord[],
  playerMap: Map<number, FPLPlayer>
): Map<number, { purchase_price: number; selling_price: number }> {
  const latestPurchase = new Map<number, number>();
  // Transfers API returns newest first; only record the most recent transfer-in per player
  for (const t of transfers) {
    if (!latestPurchase.has(t.element_in)) {
      latestPurchase.set(t.element_in, t.element_in_cost);
    }
  }

  const result = new Map<number, { purchase_price: number; selling_price: number }>();
  for (const pick of picks) {
    const player = playerMap.get(pick.element);
    const nowCost = player?.now_cost ?? 50;
    const purchasePrice = latestPurchase.get(pick.element) ?? nowCost;
    result.set(pick.element, {
      purchase_price: purchasePrice,
      selling_price: computeSellingPrice(nowCost, purchasePrice),
    });
  }

  return result;
}

/**
 * Calculates banked Free Transfers for the upcoming gameweek (max 5 under current FPL rules).
 * Wildcard and Free Hit preserve banked FTs without consuming or adding one in that GW.
 */
export function computeAvailableFreeTransfers(
  historyCurrent: FPLHistoryEvent[],
  chips: FPLChipRecord[]
): number {
  if (!historyCurrent || historyCurrent.length === 0) return 1;

  const chipByEvent = new Map<number, string>();
  for (const c of chips || []) {
    chipByEvent.set(c.event, c.name);
  }

  let ft = 1;
  const sorted = [...historyCurrent].sort((a, b) => a.event - b.event);

  for (let i = 0; i < sorted.length; i++) {
    const gw = sorted[i];
    const chip = chipByEvent.get(gw.event);

    if (chip === "wildcard" || chip === "freehit") {
      // Wildcard and Free Hit preserve existing saved FTs in 2024/25+ rules
      continue;
    }

    const usedFree = Math.min(ft, gw.event_transfers);
    ft = Math.min(5, Math.max(1, ft - usedFree + 1));
  }

  return ft;
}
