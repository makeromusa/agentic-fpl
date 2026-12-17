export interface UpcomingFixtureSlot {
  event: number;
  opponent_short: string;
  is_home: boolean;
  difficulty: number;
}

export interface FPLPlayer {
  id: number;
  web_name: string;
  first_name: string;
  second_name: string;
  team: number;
  team_short?: string;
  element_type: number; // 1: GKP, 2: DEF, 3: MID, 4: FWD
  now_cost: number;     // In tenths (e.g. 152 = £15.2m)
  total_points: number;
  form: string;
  selected_by_percent: string;
  status: string;       // 'a': available, 'd': doubtful, 'i': injured, 's': suspended
  news: string;
  chance_of_playing_next_round: number | null;
  ict_index: string;
  ep_next?: string;
  ep_this?: string;
  transfers_in_event: number;
  transfers_out_event: number;
  minutes: number;
  starts: number;
  expected_goals_per_90: number;
  expected_assists_per_90: number;
  expected_goal_involvements_per_90: number;
  expected_goals_conceded_per_90: number;
  penalties_order: number | null;
  corners_and_indirect_freekicks_order: number | null;
  direct_freekicks_order: number | null;
  upcoming_fixtures?: UpcomingFixtureSlot[];
}

export interface FPLTeam {
  id: number;
  name: string;
  short_name: string;
  strength: number;
  strength_overall_home: number;
  strength_overall_away: number;
  strength_attack_home: number;
  strength_attack_away: number;
  strength_defence_home: number;
  strength_defence_away: number;
}

export interface FPLPick {
  element: number;
  position: number;
  is_captain: boolean;
  is_vice_captain: boolean;
  multiplier: number;
}

export interface FPLManagerSummary {
  id: number;
  name: string;
  player_first_name: string;
  player_last_name: string;
  summary_overall_points: number;
  summary_overall_rank: number | null;
  last_deadline_bank: number;
  last_deadline_value: number;
  current_event: number;
  free_transfers?: number;
  chips_used?: string[];
  leagues?: any[];
}

export interface EnrichedPlayer extends FPLPlayer {
  is_captain?: boolean;
  is_vice_captain?: boolean;
  is_starting?: boolean;
  position_index?: number;
  purchase_price?: number;
  selling_price?: number;
  xp_next?: number;
  xp_5gw?: number;
}

export interface PricePrediction {
  player: FPLPlayer;
  direction: "rise" | "fall";
  velocity_percent: number;
  threshold_reached: boolean;
  projected_change: string;
}

export interface RotationRisk {
  player: FPLPlayer;
  risk_level: "Low" | "Moderate" | "High";
  risk_percentage: number;
  factors: string[];
}

export interface TransferPlan {
  gameweek: number;
  transfers: {
    sell: FPLPlayer;
    buy: FPLPlayer;
    reason: string;
    xp_gain?: number;
  }[];
  chip_suggested?: "Wildcard" | "Free Hit" | "Bench Boost" | "Triple Captain" | null;
  projected_points: number;
}
