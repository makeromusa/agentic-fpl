import {
  FPLPlayer,
  FPLTeam,
  EnrichedPlayer,
  PricePrediction,
  RotationRisk,
  TransferPlan,
} from "./types";
import {
  buildTeamFixturesMap,
  estimateMinutesFactor,
  fetchRawFixtures,
  solveHorizonTransfers,
} from "./solver";

let cachedBootstrap: {
  players: FPLPlayer[];
  teams: FPLTeam[];
  currentEvent: number;
  lastFetched: number;
} | null = null;

const CACHE_TTL_MS = 1000 * 60 * 30;

export async function getFPLBootstrapData() {
  const now = Date.now();
  if (cachedBootstrap && now - cachedBootstrap.lastFetched < CACHE_TTL_MS) {
    return cachedBootstrap;
  }

  try {
    const res = await fetch("https://fantasy.premierleague.com/api/bootstrap-static/", {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
      next: { revalidate: 1800 },
    });

    if (!res.ok) {
      throw new Error(`FPL API status: ${res.status}`);
    }

    const data = await res.json();
    const currentEvent =
      data.events.find((e: any) => e.is_current)?.id ||
      data.events.find((e: any) => e.is_next)?.id ||
      10;

    const teamMap = new Map<number, FPLTeam>();
    data.teams.forEach((t: any) => teamMap.set(t.id, t));

    const players: FPLPlayer[] = data.elements.map((el: any) => {
      const team = teamMap.get(el.team);
      return {
        id: el.id,
        web_name: el.web_name,
        first_name: el.first_name,
        second_name: el.second_name,
        team: el.team,
        team_short: team?.short_name || "PL",
        element_type: el.element_type,
        now_cost: el.now_cost,
        total_points: el.total_points,
        form: el.form,
        selected_by_percent: el.selected_by_percent,
        status: el.status,
        news: el.news || "",
        chance_of_playing_next_round: el.chance_of_playing_next_round,
        ict_index: el.ict_index,
        ep_next: el.ep_next || "0.0",
        ep_this: el.ep_this || "0.0",
        transfers_in_event: el.transfers_in_event,
        transfers_out_event: el.transfers_out_event,
        minutes: el.minutes || 0,
        starts: el.starts || 0,
        expected_goals_per_90: Number(el.expected_goals_per_90) || 0,
        expected_assists_per_90: Number(el.expected_assists_per_90) || 0,
        expected_goal_involvements_per_90: Number(el.expected_goal_involvements_per_90) || 0,
        expected_goals_conceded_per_90: Number(el.expected_goals_conceded_per_90) || 0,
        penalties_order: el.penalties_order ?? null,
        corners_and_indirect_freekicks_order: el.corners_and_indirect_freekicks_order ?? null,
        direct_freekicks_order: el.direct_freekicks_order ?? null,
      };
    });

    cachedBootstrap = {
      players,
      teams: data.teams,
      currentEvent,
      lastFetched: now,
    };

    return cachedBootstrap;
  } catch (err) {
    console.warn("Failed fetching live FPL bootstrap, using fallback data:", err);
    return getFallbackBootstrapData();
  }
}

export function getFallbackBootstrapData() {
  const teams: FPLTeam[] = [
    { id: 1, name: "Arsenal", short_name: "ARS", strength: 5, strength_overall_home: 1350, strength_overall_away: 1360, strength_attack_home: 1350, strength_attack_away: 1360, strength_defence_home: 1350, strength_defence_away: 1360 },
    { id: 2, name: "Aston Villa", short_name: "AVL", strength: 4, strength_overall_home: 1220, strength_overall_away: 1230, strength_attack_home: 1220, strength_attack_away: 1230, strength_defence_home: 1220, strength_defence_away: 1230 },
    { id: 3, name: "Chelsea", short_name: "CHE", strength: 4, strength_overall_home: 1280, strength_overall_away: 1290, strength_attack_home: 1280, strength_attack_away: 1290, strength_defence_home: 1280, strength_defence_away: 1290 },
    { id: 4, name: "Liverpool", short_name: "LIV", strength: 5, strength_overall_home: 1370, strength_overall_away: 1380, strength_attack_home: 1370, strength_attack_away: 1380, strength_defence_home: 1370, strength_defence_away: 1380 },
    { id: 5, name: "Manchester City", short_name: "MCI", strength: 5, strength_overall_home: 1390, strength_overall_away: 1400, strength_attack_home: 1390, strength_attack_away: 1400, strength_defence_home: 1390, strength_defence_away: 1400 },
  ];

  const baseExtra = {
    minutes: 810,
    starts: 9,
    expected_goals_per_90: 0.35,
    expected_assists_per_90: 0.25,
    expected_goal_involvements_per_90: 0.6,
    expected_goals_conceded_per_90: 1.0,
    penalties_order: null,
    corners_and_indirect_freekicks_order: null,
    direct_freekicks_order: null,
  };

  const players: FPLPlayer[] = [
    { ...baseExtra, id: 101, web_name: "Raya", first_name: "David", second_name: "Raya", team: 1, team_short: "ARS", element_type: 1, now_cost: 56, total_points: 58, form: "5.2", selected_by_percent: "32.4", status: "a", news: "", chance_of_playing_next_round: 100, ict_index: "24.5", ep_next: "4.8", transfers_in_event: 42100, transfers_out_event: 3200, expected_goals_per_90: 0, expected_assists_per_90: 0, expected_goal_involvements_per_90: 0 },
    { ...baseExtra, id: 201, web_name: "Gabriel", first_name: "Gabriel", second_name: "Magalhaes", team: 1, team_short: "ARS", element_type: 2, now_cost: 62, total_points: 52, form: "6.0", selected_by_percent: "28.5", status: "a", news: "", chance_of_playing_next_round: 100, ict_index: "45.2", ep_next: "5.5", transfers_in_event: 65000, transfers_out_event: 4000, expected_goals_per_90: 0.18, expected_assists_per_90: 0.05, expected_goal_involvements_per_90: 0.23 },
    { ...baseExtra, id: 301, web_name: "Cherki", first_name: "Rayan", second_name: "Cherki", team: 5, team_short: "MCI", element_type: 3, now_cost: 79, total_points: 44, form: "9.0", selected_by_percent: "32.4", status: "a", news: "", chance_of_playing_next_round: 100, ict_index: "72.4", ep_next: "8.0", transfers_in_event: 85000, transfers_out_event: 4200, corners_and_indirect_freekicks_order: 1 },
    { ...baseExtra, id: 302, web_name: "Palmer", first_name: "Cole", second_name: "Palmer", team: 3, team_short: "CHE", element_type: 3, now_cost: 97, total_points: 36, form: "5.0", selected_by_percent: "25.4", status: "a", news: "", chance_of_playing_next_round: 100, ict_index: "69.0", ep_next: "5.2", transfers_in_event: 28000, transfers_out_event: 9300, penalties_order: 1 },
    { ...baseExtra, id: 401, web_name: "Haaland", first_name: "Erling", second_name: "Haaland", team: 5, team_short: "MCI", element_type: 4, now_cost: 156, total_points: 45, form: "6.0", selected_by_percent: "75.4", status: "a", news: "", chance_of_playing_next_round: 100, ict_index: "85.0", ep_next: "6.5", transfers_in_event: 31000, transfers_out_event: 18000, penalties_order: 1, expected_goals_per_90: 0.85, expected_goal_involvements_per_90: 0.95 },
  ];

  return { players, teams, currentEvent: 10, lastFetched: Date.now() };
}

export function calculatePricePredictions(players: FPLPlayer[]): PricePrediction[] {
  return players
    .map((player) => {
      const netTransfers = player.transfers_in_event - player.transfers_out_event;
      const ownershipFraction = parseFloat(player.selected_by_percent) || 5.0;
      const velocity = Math.min(
        100,
        Math.round((Math.abs(netTransfers) / (ownershipFraction * 1200)) * 100)
      );
      const direction: "rise" | "fall" = netTransfers >= 0 ? "rise" : "fall";

      return {
        player,
        direction,
        velocity_percent: velocity,
        threshold_reached: velocity >= 90,
        projected_change: direction === "rise" ? "+£0.1m" : "-£0.1m",
      };
    })
    .sort((a, b) => b.velocity_percent - a.velocity_percent)
    .slice(0, 10);
}

/**
 * Computes rotation and minutes-security risk across high-ownership players
 * using actual season minutes, start rate, and FPL availability flags.
 */
export function calculateRotationRisks(players: FPLPlayer[], currentEvent = 10): RotationRisk[] {
  return players
    .filter((p) => parseFloat(p.selected_by_percent) >= 8.0 || p.status !== "a")
    .map((player) => {
      const factors: string[] = [];
      const minsFactor = estimateMinutesFactor(player, currentEvent);
      let riskScore = Math.round((1 - minsFactor) * 100);

      if (player.status !== "a" || (player.chance_of_playing_next_round !== null && player.chance_of_playing_next_round < 100)) {
        factors.push(player.news || `Availability flagged (${player.chance_of_playing_next_round ?? 0}%)`);
      }

      const avgMins = currentEvent > 0 ? Math.round((player.minutes || 0) / currentEvent) : 0;
      const startRate = currentEvent > 0 ? Math.round(((player.starts || 0) / currentEvent) * 100) : 0;

      if (startRate < 75) {
        factors.push(`Started ${player.starts}/${currentEvent} GWs (${startRate}% start rate)`);
      }
      if (avgMins < 65 && avgMins > 0) {
        factors.push(`Averaging ${avgMins} mins/GW (early sub or cameo risk)`);
      }
      if (factors.length === 0) {
        factors.push(`Nailed starter: ${avgMins} mins/GW (${startRate}% starts)`);
      }

      riskScore = Math.max(5, Math.min(98, riskScore));
      const risk_level: "Low" | "Moderate" | "High" =
        riskScore >= 55 ? "High" : riskScore >= 30 ? "Moderate" : "Low";

      return {
        player,
        risk_level,
        risk_percentage: riskScore,
        factors,
      };
    })
    .filter((r) => r.risk_percentage >= 25)
    .sort((a, b) => b.risk_percentage - a.risk_percentage)
    .slice(0, 10);
}

/**
 * Computes a real 4-GW transfer & chip roadmap for the active squad.
 */
export async function calculateHorizonStrategy(params: {
  currentGW: number;
  squad: EnrichedPlayer[];
  allPlayers: FPLPlayer[];
  teams: FPLTeam[];
  bank: number;
  freeTransfers: number;
  chipsUsed: string[];
}): Promise<TransferPlan[]> {
  const rawFixtures = await fetchRawFixtures();
  const teamFixtures = buildTeamFixturesMap(rawFixtures, params.teams);

  return solveHorizonTransfers({
    squad: params.squad,
    allPlayers: params.allPlayers,
    teamFixtures,
    currentEvent: params.currentGW,
    bank: params.bank,
    freeTransfers: params.freeTransfers,
    chipsUsed: params.chipsUsed,
  });
}
