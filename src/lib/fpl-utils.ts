import { EnrichedPlayer, FPLPlayer } from "./types";

export const POSITION_LABELS = ["GK", "DEF", "MID", "FWD"] as const;

export function getPositionLabel(elementType: number): string {
  return POSITION_LABELS[elementType - 1] ?? "PL";
}

export function formatCost(costInTenths: number): string {
  return `£${(costInTenths / 10).toFixed(1)}m`;
}

/**
 * Extracts a numeric FPL Team ID from raw digits, a prefixed string,
 * or a full fantasy.premierleague.com entry URL.
 */
export function extractTeamId(input: string): string | null {
  if (!input) return null;
  const trimmed = input.trim();

  // Reject league URLs so a mini-league ID is never mistaken for a manager ID
  if (/leagues?\//i.test(trimmed)) {
    return null;
  }

  const urlMatch = trimmed.match(/entry\/(\d+)/i);
  if (urlMatch?.[1] && urlMatch[1].length >= 1 && urlMatch[1].length <= 10) {
    return urlMatch[1];
  }

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length >= 1 && digits.length <= 10) {
    return digits;
  }

  return null;
}

/**
 * Builds a balanced 15-player template squad ordered by ownership
 * for newly registered managers whose picks are hidden before deadline.
 */
export function buildTemplateSquad(players: FPLPlayer[]): EnrichedPlayer[] {
  const byOwnership = [...players].sort(
    (a, b) => parseFloat(b.selected_by_percent) - parseFloat(a.selected_by_percent)
  );

  const gkp = byOwnership.filter((p) => p.element_type === 1).slice(0, 2);
  const def = byOwnership.filter((p) => p.element_type === 2).slice(0, 5);
  const mid = byOwnership.filter((p) => p.element_type === 3).slice(0, 5);
  const fwd = byOwnership.filter((p) => p.element_type === 4).slice(0, 3);

  return [...gkp, ...def, ...mid, ...fwd].map((player, index) => ({
    ...player,
    is_captain: index === 12,
    is_vice_captain: index === 7,
    is_starting: index < 11,
    position_index: index + 1,
  }));
}
