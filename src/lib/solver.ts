import { EnrichedPlayer, FPLPlayer, FPLTeam, TransferPlan, UpcomingFixtureSlot } from "./types";

export interface TeamFixtureEntry {
  event: number;
  opponentId: number;
  opponentShort: string;
  isHome: boolean;
  difficulty: number;
}

let cachedFixtures: { data: any[]; lastFetched: number } | null = null;
const FIXTURES_TTL_MS = 1000 * 60 * 15;

export async function fetchRawFixtures(): Promise<any[]> {
  const now = Date.now();
  if (cachedFixtures && now - cachedFixtures.lastFetched < FIXTURES_TTL_MS) {
    return cachedFixtures.data;
  }

  try {
    const res = await fetch("https://fantasy.premierleague.com/api/fixtures/", {
      headers: { "User-Agent": "Mozilla/5.0" },
      next: { revalidate: 900 },
    });
    if (!res.ok) return cachedFixtures?.data ?? [];
    const data = await res.json();
    cachedFixtures = { data, lastFetched: now };
    return data;
  } catch (err) {
    console.warn("Failed to fetch FPL fixtures for solver:", err);
    return cachedFixtures?.data ?? [];
  }
}

export function buildTeamFixturesMap(
  rawFixtures: any[],
  teams: FPLTeam[]
): Map<number, TeamFixtureEntry[]> {
  const teamShortById = new Map<number, string>();
  teams.forEach((t) => teamShortById.set(t.id, t.short_name));

  const map = new Map<number, TeamFixtureEntry[]>();
  for (const f of rawFixtures) {
    if (!f.event) continue;

    const homeList = map.get(f.team_h) ?? [];
    homeList.push({
      event: f.event,
      opponentId: f.team_a,
      opponentShort: teamShortById.get(f.team_a) ?? "OPP",
      isHome: true,
      difficulty: f.team_h_difficulty ?? 3,
    });
    map.set(f.team_h, homeList);

    const awayList = map.get(f.team_a) ?? [];
    awayList.push({
      event: f.event,
      opponentId: f.team_h,
      opponentShort: teamShortById.get(f.team_h) ?? "OPP",
      isHome: false,
      difficulty: f.team_a_difficulty ?? 3,
    });
    map.set(f.team_a, awayList);
  }

  return map;
}

/**
 * Estimates expected minutes factor (0.0 to 1.0) from availability flags and season minutes.
 */
export function estimateMinutesFactor(player: FPLPlayer, currentEvent: number): number {
  if (player.status === "i" || player.status === "s" || player.status === "u") {
    return 0;
  }

  const chance =
    player.chance_of_playing_next_round !== null && player.chance_of_playing_next_round !== undefined
      ? player.chance_of_playing_next_round / 100
      : 1.0;

  const maxMinutes = Math.max(90, currentEvent * 90);
  const minuteShare = Math.min(1, (player.minutes || 0) / maxMinutes);
  const startShare = Math.min(1, (player.starts || 0) / Math.max(1, currentEvent));
  const reliability = 0.65 * minuteShare + 0.35 * startShare;

  // Blend historical reliability with active availability
  return Math.max(0, Math.min(1, chance * (0.35 + 0.65 * reliability)));
}

/**
 * Computes expected points for a player in a single fixture.
 */
function scoreSingleFixture(
  player: FPLPlayer,
  fixture: TeamFixtureEntry,
  currentEvent: number,
  isImmediateNextGw: boolean
): number {
  const minsFactor = estimateMinutesFactor(player, currentEvent);
  if (minsFactor <= 0.05) return 0;

  const goalWeight = player.element_type <= 2 ? 6 : player.element_type === 3 ? 5 : 4;
  const xgPts = (player.expected_goals_per_90 || 0) * goalWeight;
  const xaPts = (player.expected_assists_per_90 || 0) * 3;

  // Blend recent form momentum with per-90 underlying xGI
  const formVal = parseFloat(player.form || "0") || 0;
  const formMomentum = Math.min(1.5, Math.max(-0.5, (formVal - 4.0) * 0.18));

  const csBase = player.element_type <= 2 ? 4 : player.element_type === 3 ? 1 : 0;
  const xgc = player.expected_goals_conceded_per_90 || 1.3;
  const csProb = Math.exp(-xgc * (fixture.difficulty / 3));
  const csPts = csBase * csProb;

  const ictBonus = Math.min(1.4, parseFloat(player.ict_index || "0") / Math.max(1, currentEvent * 14));
  const penBonus = player.penalties_order === 1 ? 0.45 : 0;
  const appearancePts = 2.0;

  const raw90 = appearancePts + xgPts + xaPts + csPts + ictBonus + penBonus + formMomentum;
  const fdrMultiplier = 1 + (3 - fixture.difficulty) * 0.14;
  const venueMultiplier = fixture.isHome ? 1.07 : 0.94;

  let modelXp = raw90 * fdrMultiplier * venueMultiplier * minsFactor;

  if (isImmediateNextGw && player.ep_next) {
    const epNext = parseFloat(player.ep_next);
    if (!Number.isNaN(epNext) && epNext > 0) {
      modelXp = 0.65 * modelXp + 0.35 * epNext;
    }
  }

  return Math.max(0, Math.round(modelXp * 10) / 10);
}

export interface PlayerProjection {
  xpNext: number;
  xp5Gw: number;
  perGw: { event: number; xp: number; fixtureCount: number }[];
  upcomingFixtures: UpcomingFixtureSlot[];
}

/**
 * Projects a player's expected points over the next 5 gameweeks (handling Blanks & Doubles).
 */
export function projectPlayerHorizon(
  player: FPLPlayer,
  teamFixtures: Map<number, TeamFixtureEntry[]>,
  currentEvent: number,
  horizon = 5
): PlayerProjection {
  const allTeamFix = teamFixtures.get(player.team) ?? [];
  const perGw: { event: number; xp: number; fixtureCount: number }[] = [];
  const upcomingFixtures: UpcomingFixtureSlot[] = [];

  for (let offset = 1; offset <= horizon; offset++) {
    const gw = currentEvent + offset;
    const gwFixtures = allTeamFix.filter((f) => f.event === gw);

    gwFixtures.forEach((f) => {
      upcomingFixtures.push({
        event: f.event,
        opponent_short: f.opponentShort,
        is_home: f.isHome,
        difficulty: f.difficulty,
      });
    });

    const gwXp = gwFixtures.reduce(
      (sum, f) => sum + scoreSingleFixture(player, f, currentEvent, offset === 1),
      0
    );

    perGw.push({
      event: gw,
      xp: Math.round(gwXp * 10) / 10,
      fixtureCount: gwFixtures.length,
    });
  }

  const xpNext = perGw[0]?.xp ?? 0;
  const xp5Gw = Math.round(perGw.reduce((s, g) => s + g.xp, 0) * 10) / 10;

  return { xpNext, xp5Gw, perGw, upcomingFixtures };
}

function countClubPlayers(squad: EnrichedPlayer[], teamId: number): number {
  return squad.filter((p) => p.team === teamId).length;
}

/**
 * Generates a real, squad-specific 4-GW transfer & chip trajectory using 5-GW xP projections,
 * actual selling prices, club limits (max 3), and banked Free Transfers.
 */
export function solveHorizonTransfers(params: {
  squad: EnrichedPlayer[];
  allPlayers: FPLPlayer[];
  teamFixtures: Map<number, TeamFixtureEntry[]>;
  currentEvent: number;
  bank: number;
  freeTransfers: number;
  chipsUsed: string[];
}): TransferPlan[] {
  const { squad, allPlayers, teamFixtures, currentEvent, bank, freeTransfers, chipsUsed } = params;
  if (!squad || squad.length === 0) return [];

  let simSquad = squad.map((p) => ({ ...p }));
  let simBank = bank;
  let simFT = Math.max(1, Math.min(5, freeTransfers));

  const playerHorizonCache = new Map<number, PlayerProjection>();
  const getProj = (p: FPLPlayer) => {
    if (!playerHorizonCache.has(p.id)) {
      playerHorizonCache.set(p.id, projectPlayerHorizon(p, teamFixtures, currentEvent, 5));
    }
    return playerHorizonCache.get(p.id)!;
  };

  const plans: TransferPlan[] = [];

  for (let step = 1; step <= 4; step++) {
    const gw = currentEvent + step;
    const gwIndex = step - 1;
    const remainingWeeks = 5 - gwIndex;

    const getRemainingXp = (p: FPLPlayer) => {
      const proj = getProj(p);
      return proj.perGw.slice(gwIndex).reduce((sum, g) => sum + g.xp, 0);
    };

    const getGwXp = (p: FPLPlayer) => getProj(p).perGw[gwIndex]?.xp ?? 0;

    // Identify candidates to upgrade (prioritize flagged/zero-minute players or lowest remaining xP)
    const sortedWeakest = [...simSquad].sort((a, b) => {
      const aFlag = a.status !== "a" || (a.chance_of_playing_next_round ?? 100) < 75 ? -10 : 0;
      const bFlag = b.status !== "a" || (b.chance_of_playing_next_round ?? 100) < 75 ? -10 : 0;
      return getRemainingXp(a) + aFlag - (getRemainingXp(b) + bFlag);
    });

    let bestMove: { sell: EnrichedPlayer; buy: FPLPlayer; gain: number; reason: string } | null =
      null;

    for (const sellCandidate of sortedWeakest.slice(0, 5)) {
      const sellValue = sellCandidate.selling_price ?? sellCandidate.now_cost;
      const maxBudget = sellValue + simBank;
      const sellRemaining = getRemainingXp(sellCandidate);

      const candidates = allPlayers.filter((p) => {
        if (p.element_type !== sellCandidate.element_type) return false;
        if (p.now_cost > maxBudget) return false;
        if (simSquad.some((sp) => sp.id === p.id)) return false;
        if (p.status !== "a") return false;
        const clubCount = countClubPlayers(simSquad, p.team);
        const sameClubAsSold = p.team === sellCandidate.team;
        if (!sameClubAsSold && clubCount >= 3) return false;
        return true;
      });

      for (const buyCandidate of candidates) {
        const gain = Math.round((getRemainingXp(buyCandidate) - sellRemaining) * 10) / 10;
        if (gain > (bestMove?.gain ?? 0)) {
          const nextFix = getProj(buyCandidate).upcomingFixtures.find((f) => f.event === gw);
          const fixLabel = nextFix
            ? `vs ${nextFix.opponent_short} (${nextFix.is_home ? "H" : "A"}, FDR ${nextFix.difficulty})`
            : "upcoming fixtures";
          const reason =
            sellCandidate.status !== "a" || (sellCandidate.chance_of_playing_next_round ?? 100) < 75
              ? `Replaces flagged ${sellCandidate.web_name} (+${gain.toFixed(1)} xP over ${remainingWeeks} GWs, ${fixLabel}).`
              : `Upgrades ${sellCandidate.web_name} for +${gain.toFixed(1)} projected pts over ${remainingWeeks} GWs (${fixLabel}).`;

          bestMove = { sell: sellCandidate, buy: buyCandidate, gain, reason };
        }
      }
    }

    // Only execute transfer if meaningful xP gain (or forced injury fix)
    const minGainThreshold = simFT >= 2 ? 2.5 : 3.8;
    const isUrgentFix =
      bestMove &&
      (bestMove.sell.status !== "a" || (bestMove.sell.chance_of_playing_next_round ?? 100) < 50);

    const weekTransfers: TransferPlan["transfers"] = [];
    if (bestMove && (bestMove.gain >= minGainThreshold || (isUrgentFix && bestMove.gain > 1.0))) {
      const sellValue = bestMove.sell.selling_price ?? bestMove.sell.now_cost;
      simBank = simBank + sellValue - bestMove.buy.now_cost;
      simSquad = simSquad.map((p) =>
        p.id === bestMove!.sell.id
          ? {
              ...bestMove!.buy,
              is_starting: bestMove!.sell.is_starting,
              is_captain: bestMove!.sell.is_captain,
              is_vice_captain: bestMove!.sell.is_vice_captain,
              position_index: bestMove!.sell.position_index,
              selling_price: bestMove!.buy.now_cost,
              purchase_price: bestMove!.buy.now_cost,
            }
          : p
      );
      weekTransfers.push({
        sell: bestMove.sell,
        buy: bestMove.buy,
        reason: bestMove.reason,
        xp_gain: bestMove.gain,
      });
      simFT = Math.min(5, Math.max(1, simFT - 1 + 1));
    } else {
      simFT = Math.min(5, simFT + 1);
    }

    // Project starting XI points + best captain double for this GW
    const sortedStarters = [...simSquad]
      .sort((a, b) => getGwXp(b) - getGwXp(a))
      .slice(0, 11);
    const captainXp = sortedStarters[0] ? getGwXp(sortedStarters[0]) : 0;
    const basePts = sortedStarters.reduce((sum, p) => sum + getGwXp(p), 0);

    // Real chip suggestion checks (only if chip not already used)
    let chipSuggested: TransferPlan["chip_suggested"] = null;
    const flaggedCount = simSquad.filter(
      (p) => p.status !== "a" || (p.chance_of_playing_next_round ?? 100) < 75
    ).length;
    const dgwCount = sortedStarters.filter(
      (p) => (getProj(p).perGw[gwIndex]?.fixtureCount ?? 1) >= 2
    ).length;
    const blankCount = sortedStarters.filter(
      (p) => (getProj(p).perGw[gwIndex]?.fixtureCount ?? 1) === 0
    ).length;

    if (!chipsUsed.includes("wildcard") && flaggedCount >= 3) {
      chipSuggested = "Wildcard";
    } else if (!chipsUsed.includes("freehit") && blankCount >= 4) {
      chipSuggested = "Free Hit";
    } else if (!chipsUsed.includes("3xc") && dgwCount >= 1 && captainXp >= 11) {
      chipSuggested = "Triple Captain";
    } else if (!chipsUsed.includes("bboost") && dgwCount >= 6) {
      chipSuggested = "Bench Boost";
    }

    const projectedPoints = Math.round(basePts + captainXp + (chipSuggested === "Triple Captain" ? captainXp : 0));

    plans.push({
      gameweek: gw,
      transfers: weekTransfers,
      chip_suggested: chipSuggested,
      projected_points: projectedPoints,
    });
  }

  return plans;
}
