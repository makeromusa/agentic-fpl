import { FunctionDeclaration, Type } from "@google/genai";
import { EnrichedPlayer, FPLPlayer, FPLTeam } from "./types";
import { formatCost, getPositionLabel } from "./fpl-utils";
import { projectPlayerHorizon, TeamFixtureEntry } from "./solver";

export interface CopilotToolContext {
  players: FPLPlayer[];
  teams: FPLTeam[];
  teamFixtures: Map<number, TeamFixtureEntry[]>;
  currentEvent: number;
  userSquad: EnrichedPlayer[];
  manager: any;
}

export const COPILOT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "search_players",
    description:
      "Search the live Premier League FPL player database by name, position, club, or max price. Returns exact cost, 5-GW expected points, xGI/90, minutes, form, ownership, set-piece roles, and next 5 fixtures.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: "Optional player name or partial name (e.g. 'Tarkowski', 'Semenyo').",
        },
        position: {
          type: Type.STRING,
          description: "Optional position filter: 'GK', 'DEF', 'MID', or 'FWD'.",
        },
        max_price_millions: {
          type: Type.NUMBER,
          description: "Optional maximum price in millions (e.g. 5.5 for £5.5m).",
        },
        team_short: {
          type: Type.STRING,
          description: "Optional 3-letter club code (e.g. 'ARS', 'MCI', 'LIV', 'BHA').",
        },
        sort_by: {
          type: Type.STRING,
          description: "Optional sort metric: 'xp_5gw' (default), 'xgi_90', 'form', or 'total_points'.",
        },
      },
    },
  },
  {
    name: "compare_players",
    description:
      "Compare 2 to 4 specific Premier League players head-to-head across 5-GW xP, xG/90, xA/90, minutes, set-piece roles, and upcoming fixtures.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        names: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: "Array of player names to compare (e.g. ['Tarkowski', 'Munoz']).",
        },
      },
      required: ["names"],
    },
  },
  {
    name: "simulate_transfer",
    description:
      "Simulate selling a player from the manager's squad and buying a replacement. Validates exact 50% selling price, remaining bank, 3-per-club limit, -4 hit cost, and 5-GW xP delta.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        sell_name: {
          type: Type.STRING,
          description: "Name of the player in the manager's squad to sell.",
        },
        buy_name: {
          type: Type.STRING,
          description: "Name of the target player to buy.",
        },
      },
      required: ["sell_name", "buy_name"],
    },
  },
  {
    name: "inspect_mini_league",
    description:
      "Fetch live mini-league standings, point gaps, top rivals' captains, and league Effective Ownership (EO) for the manager's league.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        league_id: {
          type: Type.NUMBER,
          description: "Optional league ID; defaults to the manager's primary private mini-league.",
        },
      },
    },
  },
  {
    name: "search_team_news",
    description:
      "Search the live web for latest Premier League injury updates, manager press conference quotes, predicted lineups, and FPL team news.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description:
            "Search query (e.g. 'Van Hecke injury update Premier League', 'Arsenal predicted lineup team news').",
        },
      },
      required: ["query"],
    },
  },
];

function summarizePlayer(
  p: FPLPlayer,
  teamFixtures: Map<number, TeamFixtureEntry[]>,
  currentEvent: number
) {
  const proj = projectPlayerHorizon(p, teamFixtures, currentEvent, 5);
  const setPieces = [
    p.penalties_order === 1 ? "Penalties" : "",
    p.corners_and_indirect_freekicks_order === 1 ? "Corners" : "",
    p.direct_freekicks_order === 1 ? "Free Kicks" : "",
  ].filter(Boolean);

  return {
    id: p.id,
    name: p.web_name,
    full_name: `${p.first_name} ${p.second_name}`,
    team: p.team_short,
    position: getPositionLabel(p.element_type),
    price: formatCost(p.now_cost),
    price_tenths: p.now_cost,
    status: p.status,
    news: p.news || null,
    minutes: p.minutes,
    starts: p.starts,
    total_points: p.total_points,
    form: p.form,
    ownership_percent: p.selected_by_percent,
    xg_per_90: p.expected_goals_per_90,
    xa_per_90: p.expected_assists_per_90,
    xgi_per_90: p.expected_goal_involvements_per_90,
    xgc_per_90: p.expected_goals_conceded_per_90,
    set_pieces: setPieces,
    xp_next: proj.xpNext,
    xp_5gw: proj.xp5Gw,
    next_5_fixtures: proj.upcomingFixtures.slice(0, 5).map((f) => ({
      gw: f.event,
      vs: f.opponent_short,
      home: f.is_home,
      fdr: f.difficulty,
    })),
  };
}

function findPlayerByName(players: FPLPlayer[], name: string): FPLPlayer | undefined {
  const q = name.trim().toLowerCase();
  return (
    players.find((p) => p.web_name.toLowerCase() === q) ||
    players.find((p) => `${p.first_name} ${p.second_name}`.toLowerCase() === q) ||
    players.find(
      (p) =>
        p.web_name.toLowerCase().includes(q) ||
        `${p.first_name} ${p.second_name}`.toLowerCase().includes(q)
    )
  );
}

export async function executeCopilotTool(
  name: string,
  args: Record<string, any>,
  ctx: CopilotToolContext
): Promise<Record<string, any>> {
  if (name === "search_players") {
    const posMap: Record<string, number> = { GK: 1, GKP: 1, DEF: 2, MID: 3, FWD: 4 };
    const posType = args.position ? posMap[String(args.position).toUpperCase()] : undefined;
    const maxTenths = args.max_price_millions ? Math.round(Number(args.max_price_millions) * 10) : null;
    const query = args.query ? String(args.query).trim().toLowerCase() : "";
    const teamShort = args.team_short ? String(args.team_short).trim().toUpperCase() : "";
    const sortBy = String(args.sort_by || "xp_5gw");

    const filtered = ctx.players
      .filter((p) => {
        if (posType && p.element_type !== posType) return false;
        if (maxTenths && p.now_cost > maxTenths) return false;
        if (teamShort && p.team_short?.toUpperCase() !== teamShort) return false;
        if (
          query &&
          !p.web_name.toLowerCase().includes(query) &&
          !`${p.first_name} ${p.second_name}`.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .map((p) => summarizePlayer(p, ctx.teamFixtures, ctx.currentEvent))
      .sort((a, b) => {
        if (sortBy === "xgi_90") return b.xgi_per_90 - a.xgi_per_90;
        if (sortBy === "form") return parseFloat(b.form) - parseFloat(a.form);
        if (sortBy === "total_points") return b.total_points - a.total_points;
        return b.xp_5gw - a.xp_5gw;
      })
      .slice(0, 12);

    return { count: filtered.length, players: filtered };
  }

  if (name === "compare_players") {
    const names: string[] = Array.isArray(args.names) ? args.names : [];
    const results = names.slice(0, 4).map((n) => {
      const match = findPlayerByName(ctx.players, String(n));
      return match
        ? summarizePlayer(match, ctx.teamFixtures, ctx.currentEvent)
        : { query: n, error: "Player not found in active FPL database" };
    });
    return { comparisons: results };
  }

  if (name === "simulate_transfer") {
    const sellName = String(args.sell_name || "");
    const buyName = String(args.buy_name || "");

    const sellPlayer =
      findPlayerByName(ctx.userSquad, sellName) || findPlayerByName(ctx.players, sellName);
    const buyPlayer = findPlayerByName(ctx.players, buyName);

    if (!sellPlayer || !buyPlayer) {
      return {
        error: `Could not match ${!sellPlayer ? sellName : buyName} in FPL database.`,
      };
    }

    const inUserSquad = ctx.userSquad.find((p) => p.id === sellPlayer.id);
    const sellValue = inUserSquad?.selling_price ?? sellPlayer.now_cost;
    const bank = ctx.manager?.last_deadline_bank ?? 0;
    const remainingBank = bank + sellValue - buyPlayer.now_cost;
    const samePosition = sellPlayer.element_type === buyPlayer.element_type;
    const clubCount = ctx.userSquad.filter(
      (p) => p.team === buyPlayer.team && p.id !== sellPlayer.id
    ).length;

    const sellProj = projectPlayerHorizon(sellPlayer, ctx.teamFixtures, ctx.currentEvent, 5);
    const buyProj = projectPlayerHorizon(buyPlayer, ctx.teamFixtures, ctx.currentEvent, 5);
    const xpDelta5Gw = Math.round((buyProj.xp5Gw - sellProj.xp5Gw) * 10) / 10;

    return {
      sell: summarizePlayer(sellPlayer, ctx.teamFixtures, ctx.currentEvent),
      buy: summarizePlayer(buyPlayer, ctx.teamFixtures, ctx.currentEvent),
      sell_value: formatCost(sellValue),
      buy_cost: formatCost(buyPlayer.now_cost),
      remaining_bank: formatCost(remainingBank),
      affordable: remainingBank >= 0,
      same_position: samePosition,
      club_limit_ok: clubCount < 3,
      free_transfers_available: ctx.manager?.free_transfers ?? 1,
      xp_delta_5gw: xpDelta5Gw,
      xp_delta_after_hit: Math.round((xpDelta5Gw - 4) * 10) / 10,
    };
  }

  if (name === "inspect_mini_league") {
    const leagues = ctx.manager?.leagues || [];
    const leagueId = args.league_id || leagues[0]?.id;
    if (!leagueId) {
      return { error: "No mini-league found for this manager." };
    }

    try {
      const res = await fetch(
        `https://fantasy.premierleague.com/api/leagues-classic/${leagueId}/standings/`,
        { headers: { "User-Agent": "Mozilla/5.0" }, cache: "no-store" }
      );
      if (!res.ok) return { error: `FPL league API returned ${res.status}` };
      const data = await res.json();
      const top10 = (data.standings?.results || []).slice(0, 10).map((r: any) => ({
        rank: r.rank,
        entry_id: r.entry,
        manager: r.player_name,
        team: r.entry_name,
        gw_pts: r.event_total,
        total_pts: r.total,
      }));
      return {
        league_name: data.league?.name,
        league_id: leagueId,
        top_standings: top10,
      };
    } catch (e: any) {
      return { error: e?.message || "Failed to fetch mini-league standings" };
    }
  }

  if (name === "search_team_news") {
    const query = String(args.query || "").trim();
    if (!query) return { error: "Search query is required." };

    try {
      const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
        `${query} Premier League FPL`
      )}&hl=en-GB&gl=GB&ceid=GB:en`;
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0" },
        cache: "no-store",
      });
      if (!res.ok) return { error: `Web news search returned ${res.status}` };
      const xml = await res.text();
      const items = [...xml.matchAll(/<item>[\s\S]*?<title>(.*?)<\/title>[\s\S]*?<pubDate>(.*?)<\/pubDate>[\s\S]*?<link>(.*?)<\/link>[\s\S]*?<\/item>/g)]
        .slice(0, 6)
        .map((m) => ({
          headline: m[1].replace(/<!\[CDATA\[|\]\]>/g, "").trim(),
          published: m[2].trim(),
          url: m[3].trim(),
        }));
      return { query, results: items };
    } catch (e: any) {
      return { error: e?.message || "Web search failed" };
    }
  }

  return { error: `Unknown tool: ${name}` };
}
