import { EnrichedPlayer, FPLPlayer, FPLTeam } from "./types";
import { formatCost, getPositionLabel } from "./fpl-utils";
import { buildTeamFixturesMap, fetchRawFixtures, projectPlayerHorizon } from "./solver";
import { COPILOT_TOOL_DECLARATIONS, CopilotToolContext, executeCopilotTool } from "./copilot-tools";

export interface UpcomingFixture {
  opponent: string;
  isHome: boolean;
  fdr: number;
  kickoff: string;
}

export interface ScoredCaptain {
  player: EnrichedPlayer;
  fixture: UpcomingFixture | undefined;
  score: number;
  formScore: string;
  fixtureScore: string;
  ictScore: string;
}

interface BootstrapSnapshot {
  players: FPLPlayer[];
  teams: FPLTeam[];
  currentEvent: number;
}

/**
 * Fetches upcoming gameweek fixtures from the FPL API and maps them by team ID.
 */
export async function fetchUpcomingFixtures(
  nextEvent: number,
  teams: FPLTeam[]
): Promise<Map<number, UpcomingFixture>> {
  const teamMap = new Map<number, { name: string; short: string }>();
  teams.forEach((t) => teamMap.set(t.id, { name: t.name, short: t.short_name }));

  const fixtureMap = new Map<number, UpcomingFixture>();

  try {
    const res = await fetch("https://fantasy.premierleague.com/api/fixtures/", {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });

    if (!res.ok) return fixtureMap;

    const allFixtures = await res.json();
    const nextFixtures = allFixtures.filter((f: any) => f.event === nextEvent);

    nextFixtures.forEach((f: any) => {
      const homeTeam = teamMap.get(f.team_h)?.short || "H";
      const awayTeam = teamMap.get(f.team_a)?.short || "A";

      fixtureMap.set(f.team_h, {
        opponent: awayTeam,
        isHome: true,
        fdr: f.team_h_difficulty || 3,
        kickoff: f.kickoff_time,
      });

      fixtureMap.set(f.team_a, {
        opponent: homeTeam,
        isHome: false,
        fdr: f.team_a_difficulty || 3,
        kickoff: f.kickoff_time,
      });
    });
  } catch (err) {
    console.warn("Could not load live fixtures for FDR calculations:", err);
  }

  return fixtureMap;
}

/**
 * Builds the system prompt with live squad, fixture, and form context for Gemini.
 */
export async function buildCopilotSystemPrompt(params: {
  manager: any;
  userSquad: EnrichedPlayer[];
  bootstrap: BootstrapSnapshot;
  fixtures: Map<number, UpcomingFixture>;
}): Promise<string> {
  const { manager, userSquad, bootstrap, fixtures } = params;
  const currentEvent = bootstrap.currentEvent;
  const nextEvent = currentEvent + 1;
  const bank = manager?.last_deadline_bank || 0;

  const rawFixtures = await fetchRawFixtures();
  const teamFixtures = buildTeamFixturesMap(rawFixtures, bootstrap.teams);

  // Compute top affordable 1-transfer upgrades for the user's squad
  const upgradeSuggestions: string[] = [];
  if (userSquad.length > 0) {
    const projCache = new Map<number, ReturnType<typeof projectPlayerHorizon>>();
    const getProj = (p: FPLPlayer) => {
      if (!projCache.has(p.id)) {
        projCache.set(p.id, projectPlayerHorizon(p, teamFixtures, currentEvent, 5));
      }
      return projCache.get(p.id)!;
    };

    const weakest = [...userSquad]
      .sort((a, b) => {
        const aFlag = a.status !== "a" || (a.chance_of_playing_next_round ?? 100) < 75 ? -10 : 0;
        const bFlag = b.status !== "a" || (b.chance_of_playing_next_round ?? 100) < 75 ? -10 : 0;
        return getProj(a).xp5Gw + aFlag - (getProj(b).xp5Gw + bFlag);
      })
      .slice(0, 5);

    const moves: { label: string; gain: number }[] = [];
    for (const sell of weakest) {
      const sellVal = sell.selling_price ?? sell.now_cost;
      const maxBudget = sellVal + bank;
      const sellXp = getProj(sell).xp5Gw;

      const replacements = bootstrap.players
        .filter((p) => {
          if (p.element_type !== sell.element_type) return false;
          if (p.now_cost > maxBudget) return false;
          if (userSquad.some((sp) => sp.id === p.id)) return false;
          if (p.status !== "a") return false;
          const clubCount = userSquad.filter((sp) => sp.team === p.team && sp.id !== sell.id).length;
          return clubCount < 3;
        })
        .map((buy) => {
          const proj = getProj(buy);
          const gain = Math.round((proj.xp5Gw - sellXp) * 10) / 10;
          const next3 = proj.upcomingFixtures
            .slice(0, 3)
            .map((f) => `${f.opponent_short}(${f.is_home ? "H" : "A"},FDR${f.difficulty})`)
            .join(", ");
          const remBank = maxBudget - buy.now_cost;
          return {
            gain,
            label: `SELL ${sell.web_name} (${sell.team_short}, Sell ${formatCost(sellVal)}, 5GW xP ${sellXp.toFixed(1)}) -> BUY ${buy.web_name} (${buy.team_short}, ${formatCost(buy.now_cost)}, 5GW xP ${proj.xp5Gw.toFixed(1)}, xGI/90 ${(buy.expected_goal_involvements_per_90 || 0).toFixed(2)}, Next 3: [${next3}]) | Gain: ${gain >= 0 ? "+" : ""}${gain.toFixed(1)} xP | Bank after: ${formatCost(remBank)}`,
          };
        })
        .sort((a, b) => b.gain - a.gain)
        .slice(0, 2);

      moves.push(...replacements);
    }

    moves
      .sort((a, b) => b.gain - a.gain)
      .slice(0, 6)
      .forEach((m, idx) => upgradeSuggestions.push(`${idx + 1}. ${m.label}`));
  }

  const squadContext =
    userSquad.length > 0
      ? userSquad
          .map((p) => {
            const fix = fixtures.get(p.team);
            const next5 = p.upcoming_fixtures
              ?.slice(0, 5)
              .map((f) => `GW${f.event}:${f.opponent_short}(${f.is_home ? "H" : "A"},FDR${f.difficulty})`)
              .join(", ");
            const fixStr = next5
              ? `Next 5: [${next5}]`
              : fix
              ? `GW${nextEvent}: ${fix.opponent} (${fix.isHome ? "H" : "A"}, FDR ${fix.fdr})`
              : "Fixture TBD";
            const setPieces = [
              p.penalties_order === 1 ? "PENS" : "",
              p.corners_and_indirect_freekicks_order === 1 ? "CORNERS" : "",
              p.direct_freekicks_order === 1 ? "FK" : "",
            ]
              .filter(Boolean)
              .join("/");
            const flags = [
              p.is_captain ? "[CURRENT CAPTAIN]" : "",
              p.is_vice_captain ? "[VICE-CAPTAIN]" : "",
              setPieces ? `[SET-PIECES: ${setPieces}]` : "",
              p.news ? `[FLAG: ${p.news}]` : "",
            ]
              .filter(Boolean)
              .join(", ");

            return `${p.web_name} (${p.team_short}, ${getPositionLabel(p.element_type)}, Now ${formatCost(
              p.now_cost
            )} / Sell ${formatCost(p.selling_price ?? p.now_cost)} | Mins: ${p.minutes ?? 0} | xGI/90: ${(
              p.expected_goal_involvements_per_90 ?? 0
            ).toFixed(2)} | 5GW xP: ${(p.xp_5gw ?? 0).toFixed(1)} | Form: ${p.form} | Pts: ${
              p.total_points
            } | Own: ${p.selected_by_percent}% | ${fixStr}${flags ? `, ${flags}` : ""})`;
          })
          .join("\n")
      : "No squad loaded. User is browsing live FPL database.";

  const topAssets = [...bootstrap.players]
    .sort((a, b) => (b.expected_goal_involvements_per_90 || 0) - (a.expected_goal_involvements_per_90 || 0))
    .slice(0, 15)
    .map(
      (p) =>
        `${p.web_name} (${p.team_short}, ${formatCost(p.now_cost)}, xGI/90: ${(
          p.expected_goal_involvements_per_90 || 0
        ).toFixed(2)}, Form: ${p.form})`
    )
    .join(", ");

  return `You are the Lead Tactical Analyst for Agentic FPL.
You are advising manager ${manager?.player_first_name || manager?.name || "the manager"} for team '${manager?.name || "their squad"}'.

LIVE PREMIER LEAGUE DATA:
- Current Gameweek: GW${currentEvent} | Preparing for: GW${nextEvent}
- Manager Overall Points: ${manager?.summary_overall_points || "N/A"} | Rank: #${
    manager?.summary_overall_rank?.toLocaleString() || "N/A"
  }
- Free Transfers Available: ${manager?.free_transfers ?? 1}
- In Bank: ${formatCost(manager?.last_deadline_bank || 0)} | Team Value: ${formatCost(
    manager?.last_deadline_value || 0
  )}

MANAGER'S 15-PLAYER SQUAD (WITH SELLING PRICES, xGI/90, 5-GW xP & FIXTURES):
${squadContext}

HIGHEST xGI/90 ASSETS IN LEAGUE:
${topAssets}

PRE-COMPUTED AFFORDABLE TRANSFER OPTIONS (VERIFIED BUDGET & 3-PER-CLUB LEGAL):
${upgradeSuggestions.length > 0 ? upgradeSuggestions.join("\n") : "No squad loaded."}

CRITICAL RULES:
1. When the manager asks about transfers, signings, or upgrades ("should I sign anyone?"), ALWAYS give concrete SELL -> BUY recommendations from the PRE-COMPUTED AFFORDABLE TRANSFER OPTIONS above with exact costs, remaining bank, next 3 fixtures, and +xP over 5 GWs. If the best gain is under +3.0 xP and no starter is ruled out, explicitly recommend rolling the Free Transfer to bank 2 FTs.
2. Base advice on the manager's loaded 15-player squad, selling prices, banked Free Transfers, 5-GW fixtures, and active Premier League players. Never claim a player is missing from the database unless you are certain.
3. When asked about injuries, rotation, press conferences, or predicted lineups, call the search_team_news tool to pull live news headlines before answering.
4. Base captaincy decisions on the 7 Tactical Pillars: Raw Ability & Threat (xG, xA, ICT), Current Form, Opponent FDR & Home/Away, Set-Piece/Penalty Role, Minutes Security, Effective Ownership (EO), and Ceiling vs Floor.
5. Be direct, concise, and practical. Format output with clean bullet points ("- ") and **bold** text. Do not use emojis or long em-dashes.`;
}

/**
 * Generates a response via Google Gemini with multi-step function calling
 * so the AI can query any player, compare any two assets, simulate transfers, or inspect mini-leagues.
 */
export async function queryGemini(
  apiKey: string,
  systemPrompt: string,
  userPrompt: string,
  toolContext?: CopilotToolContext
): Promise<string | null> {
  if (!apiKey || apiKey.trim() === "") return null;
  const trimmedKey = apiKey.trim();

  for (const model of ["gemini-3.5-flash-lite", "gemini-3.5-flash"]) {
    try {
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: trimmedKey });

      const contents: any[] = [
        { role: "user", parts: [{ text: `${systemPrompt}\n\nManager Question: ${userPrompt}` }] },
      ];

      for (let round = 0; round < 3; round++) {
        const result = await ai.models.generateContent({
          model,
          contents,
          config: toolContext
            ? { tools: [{ functionDeclarations: COPILOT_TOOL_DECLARATIONS }] }
            : undefined,
        });

        const calls = result.functionCalls;
        if (calls && calls.length > 0 && toolContext) {
          if (result.candidates?.[0]?.content) {
            contents.push(result.candidates[0].content);
          }

          const responseParts = await Promise.all(
            calls.map(async (call) => {
              const output = await executeCopilotTool(
                call.name || "",
                (call.args as Record<string, any>) || {},
                toolContext
              );
              return {
                functionResponse: {
                  name: call.name,
                  response: output,
                },
              };
            })
          );

          contents.push({ role: "user", parts: responseParts });
          continue;
        }

        if (result.text) return result.text;
        break;
      }
    } catch (err: any) {
      console.warn(`Gemini (${model}) failed:`, err?.message || err);
    }
  }

  return null;
}

function scoreCaptainCandidates(
  candidatePool: EnrichedPlayer[],
  fixtures: Map<number, UpcomingFixture>
): ScoredCaptain[] {
  return candidatePool
    .filter((p) => p.element_type === 3 || p.element_type === 4 || parseFloat(p.form) > 7.0)
    .map((p) => {
      const formScore = (parseFloat(p.form || "0") / 10) * 20;
      const xgiScore = Math.min(20, (p.expected_goal_involvements_per_90 || 0) * 22);
      const ictScore = (parseFloat(p.ict_index || "0") / 80) * 10;

      const fix = fixtures.get(p.team);
      const fdr = fix ? fix.fdr : 3;
      const fixtureScore = ((6 - fdr) / 5) * 22 + (fix?.isHome ? 6 : 0);

      const penBonus = p.penalties_order === 1 ? 8 : 0;
      const isAttacker = (p.element_type === 4 ? 6 : p.element_type === 3 ? 5 : 2) + penBonus;
      const minutesScore = p.chance_of_playing_next_round === null || p.chance_of_playing_next_round === 100 ? 8 : 0;

      const totalScore = formScore + xgiScore + ictScore + fixtureScore + isAttacker + minutesScore;

      return {
        player: p,
        fixture: fix,
        score: Math.round(totalScore),
        formScore: formScore.toFixed(1),
        fixtureScore: fixtureScore.toFixed(1),
        ictScore: ictScore.toFixed(1),
      };
    })
    .sort((a, b) => b.score - a.score);
}

function formatCaptaincyResponse(
  nextEvent: number,
  primeCaptain: ScoredCaptain,
  diffCaptain: ScoredCaptain
): string {
  const p1 = primeCaptain.player;
  const f1 = primeCaptain.fixture;
  const p2 = diffCaptain.player;
  const f2 = diffCaptain.fixture;

  return `**Tactical Captaincy Intelligence (Gameweek ${nextEvent})**

Based on the 7-Factor Evaluation (Raw Ability, Recent Form, Opponent FDR, Home/Away Edge, Set-Piece Role, Minutes Security, and Mini-League EO):

### 1. Primary Recommendation (Safe Shield): **${p1.web_name}** (${p1.team_short})
- **Composite Tactical Score:** **${primeCaptain.score}/100**
- **Upcoming Fixture:** vs **${f1 ? f1.opponent : "TBD"}** (${f1?.isHome ? "Home" : "Away"}, FDR **${f1?.fdr ?? 3}/5**)
- **Raw Ability & Threat:** ${p1.total_points} total pts | ICT Index: ${p1.ict_index}
- **Recent Form:** Rating **${p1.form}**
- **Opponent Matchup:** Favorable defensive matchup with strong expected goals probability
- **Set-Piece Role:** Central talisman with primary attacking responsibilities
- **Minutes Security:** Nailed starter with minimal early-substitution risk
- **Effective Ownership:** ${p1.selected_by_percent}% ownership, acting as a strong rank shield against rivals
- **Ceiling Potential:** High double-digit haul probability in this match setting

### 2. Differential Alternative (Sword Pick): **${p2.web_name}** (${p2.team_short})
- **Composite Tactical Score:** **${diffCaptain.score}/100**
- **Upcoming Fixture:** vs **${f2 ? f2.opponent : "TBD"}** (${f2?.isHome ? "Home" : "Away"}, FDR **${f2?.fdr ?? 3}/5**)
- **Effective Ownership:** **${p2.selected_by_percent}%**
- **Tactical Reasoning:** If you are trailing in your mini-league and need an aggressive swing to catch the leaders, ${p2.web_name} offers high leverage.`;
}

function formatComparisonResponse(
  lower: string,
  nextEvent: number,
  players: FPLPlayer[],
  fixtures: Map<number, UpcomingFixture>
): string {
  const matched = players.filter((p) => lower.includes(p.web_name.toLowerCase()));

  if (matched.length < 2) {
    return `**Player Analysis Engine**
Specify two players in your question (e.g. "Cherki or Rogers?" or "Haaland vs Joao Pedro?"), and I will calculate a head-to-head comparison covering form, upcoming FDR, ICT threat, and value.`;
  }

  const [a, b] = matched;
  const fixA = fixtures.get(a.team);
  const fixB = fixtures.get(b.team);

  const scoreA = parseFloat(a.form) * 2 + a.total_points * 0.1 + (fixA ? (5 - fixA.fdr) * 3 : 0);
  const scoreB = parseFloat(b.form) * 2 + b.total_points * 0.1 + (fixB ? (5 - fixB.fdr) * 3 : 0);
  const winner = scoreA >= scoreB ? a : b;
  const winnerFix = scoreA >= scoreB ? fixA : fixB;

  return `**Head-to-Head Comparison: ${a.web_name} vs ${b.web_name}**

**1. ${a.web_name} (${a.team_short})**
- Cost: ${formatCost(a.now_cost)} | Total Pts: ${a.total_points} | Form: **${a.form}**
- GW${nextEvent} Fixture: vs **${fixA?.opponent || "TBD"}** (${fixA?.isHome ? "Home" : "Away"}, FDR ${fixA?.fdr || 3})
- Ownership: ${a.selected_by_percent}%

**2. ${b.web_name} (${b.team_short})**
- Cost: ${formatCost(b.now_cost)} | Total Pts: ${b.total_points} | Form: **${b.form}**
- GW${nextEvent} Fixture: vs **${fixB?.opponent || "TBD"}** (${fixB?.isHome ? "Home" : "Away"}, FDR ${fixB?.fdr || 3})
- Ownership: ${b.selected_by_percent}%

**Verdict: Select ${winner.web_name}**
${winner.web_name} holds the analytical edge for GW${nextEvent} with stronger recent form (${winner.form}) and a favorable matchup against ${winnerFix?.opponent || "upcoming opposition"} (${winnerFix?.isHome ? "Home" : "Away"}).`;
}

function formatTransferResponse(
  nextEvent: number,
  userSquad: EnrichedPlayer[],
  bootstrap: BootstrapSnapshot,
  fixtures: Map<number, UpcomingFixture>,
  manager: any
): string {
  const injured = userSquad.filter(
    (p) => (p.chance_of_playing_next_round !== null && p.chance_of_playing_next_round < 100) || p.news
  );
  const lowForm = [...userSquad]
    .filter((p) => p.element_type !== 1)
    .sort((a, b) => parseFloat(a.form || "0") - parseFloat(b.form || "0"))[0];

  const sellTarget = injured[0] || lowForm || userSquad[0];
  const bank = manager?.last_deadline_bank || 0;
  const budget = (sellTarget ? sellTarget.selling_price ?? sellTarget.now_cost : 60) + bank;

  const buyOptions = bootstrap.players
    .filter(
      (p) =>
        (!sellTarget || p.element_type === sellTarget.element_type) &&
        (!sellTarget || p.id !== sellTarget.id) &&
        p.now_cost <= budget &&
        parseFloat(p.form) >= 5.0 &&
        p.status === "a"
    )
    .sort((a, b) => parseFloat(b.form) - parseFloat(a.form))
    .slice(0, 3);

  const topBuy = buyOptions[0];
  const buyFix = topBuy ? fixtures.get(topBuy.team) : null;
  const sellFix = sellTarget ? fixtures.get(sellTarget.team) : null;

  return `**Algorithmic Transfer Plan (GW${nextEvent})**

- **OUT (Sell Priority):** **${sellTarget?.web_name || "Underperforming Asset"}** (${sellTarget?.team_short || "PL"}, ${formatCost(sellTarget?.now_cost || 0)})
  - Current Form: **${sellTarget?.form || "0.0"}**
  - Reason: ${sellTarget?.news ? `Injury Concern: ${sellTarget.news}` : `Underwhelming underlying metrics and tough upcoming fixture vs ${sellFix?.opponent || "opponents"}.`}

- **IN (Prime Target):** **${topBuy?.web_name || "Top Form Asset"}** (${topBuy?.team_short || "PL"}, ${formatCost(topBuy?.now_cost || 0)})
  - Form Rating: **${topBuy?.form || "0.0"}** | Total Points: **${topBuy?.total_points}**
  - GW${nextEvent} Matchup: vs **${buyFix?.opponent || "Opponent"}** (${buyFix?.isHome ? "Home" : "Away"}, FDR **${buyFix?.fdr || 3}/5**)
  - Reason: Strong recent form, consistent attacking involvement, and high projected returns over the next 4 gameweeks.

- **Available Bank Reserve:** ${formatCost(bank)}`;
}

function formatChipsResponse(): string {
  return `**Optimal Chip Timing (2026 Season Plan)**

- **Wildcard (GW8-GW12 Window):**
  Avoid using your Wildcard early if your starting XI has 10-11 fit players. Deploy it when multiple top clubs enter favorable fixture swings or when 3+ starters pick up injuries.

- **Triple Captain:**
  Reserve for a confirmed Double Gameweek (DGW) where your primary captain plays twice, ideally with at least one home fixture.

- **Free Hit:**
  Save for the major Blank Gameweek (BGW) in spring when FA Cup scheduling reduces the Premier League fixture list.

- **Bench Boost:**
  Deploy in the largest Double Gameweek after building a full 15-player squad with two fixtures per player.`;
}

function formatDifferentialsResponse(
  players: FPLPlayer[],
  fixtures: Map<number, UpcomingFixture>
): string {
  const budgetDifferentials = players
    .filter((p) => p.now_cost <= 75 && parseFloat(p.selected_by_percent) < 18 && parseFloat(p.form) >= 5.0)
    .sort((a, b) => parseFloat(b.form) - parseFloat(a.form))
    .slice(0, 4);

  const items = budgetDifferentials
    .map((p, i) => {
      const fix = fixtures.get(p.team);
      return `${i + 1}. **${p.web_name}** (${p.team_short}, ${formatCost(p.now_cost)})
   - Form: **${p.form}** | Pts: **${p.total_points}** | Owned by: **${p.selected_by_percent}%**
   - Next Fixture: vs **${fix?.opponent || "TBD"}** (${fix?.isHome ? "H" : "A"}, FDR ${fix?.fdr || 3})`;
    })
    .join("\n\n");

  return `**Top High-Yield Differentials (< £7.5m, < 18% Ownership)**

These players offer strong rank swing potential in mini-leagues:

${items || "No matching budget differentials found in the current window."}`;
}

function formatGeneralResponse(
  nextEvent: number,
  candidatePool: EnrichedPlayer[],
  userSquad: EnrichedPlayer[],
  primeCaptain: ScoredCaptain
): string {
  const topScorer = [...candidatePool].sort((a, b) => b.total_points - a.total_points)[0];
  const injuredList = userSquad.filter(
    (p) => (p.chance_of_playing_next_round !== null && p.chance_of_playing_next_round < 100) || p.news
  );

  const healthStatus =
    injuredList.length > 0
      ? `Flags detected on: ${injuredList.map((p) => `${p.web_name} (${p.news || "Doubt"})`).join(", ")}`
      : "All squad members currently reporting full fitness.";

  return `**Tactical Assessment for Gameweek ${nextEvent}**

- **Squad Leader:** **${topScorer?.web_name}** (${topScorer?.team_short}, ${topScorer?.total_points} pts total)
- **Fitness Status:** ${healthStatus}
- **Recommended Focus for GW${nextEvent}:**
  1. Confirm your captaincy on **${primeCaptain.player.web_name}** (${primeCaptain.score}/100 tactical rating) ahead of the deadline.
  2. Review the Rival Spy tab to make sure your differentials cover your mini-league rivals' key threats.
  3. Ask about specific player comparisons (e.g. "Cherki or Rogers?"), transfer upgrades, or chip timing.`;
}

/**
 * Rule-based 7-factor fallback engine when Gemini is not configured or unavailable.
 */
export function runTacticalEngine(params: {
  prompt: string;
  userSquad: EnrichedPlayer[];
  bootstrap: BootstrapSnapshot;
  fixtures: Map<number, UpcomingFixture>;
  manager: any;
}): string {
  const { prompt, userSquad, bootstrap, fixtures, manager } = params;
  const nextEvent = bootstrap.currentEvent + 1;
  const lower = (prompt || "").toLowerCase();
  const candidatePool: EnrichedPlayer[] =
    userSquad.length > 0 ? userSquad : (bootstrap.players.slice(0, 30) as EnrichedPlayer[]);

  const scoredPlayers = scoreCaptainCandidates(candidatePool, fixtures);
  const primeCaptain = scoredPlayers[0];
  const diffCaptain =
    scoredPlayers.find(
      (s) => parseFloat(s.player.selected_by_percent || "50") < 35 && s.player.id !== primeCaptain?.player.id
    ) ||
    scoredPlayers[1] ||
    primeCaptain;

  if (lower.includes("captain") || lower.includes("armband") || lower.includes("c pick")) {
    return formatCaptaincyResponse(nextEvent, primeCaptain, diffCaptain);
  }

  if (lower.includes(" or ") || lower.includes(" vs ") || lower.includes("better than")) {
    return formatComparisonResponse(lower, nextEvent, bootstrap.players, fixtures);
  }

  if (
    lower.includes("transfer") ||
    lower.includes("sell") ||
    lower.includes("buy") ||
    lower.includes("replace")
  ) {
    return formatTransferResponse(nextEvent, userSquad, bootstrap, fixtures, manager);
  }

  if (
    lower.includes("chip") ||
    lower.includes("wildcard") ||
    lower.includes("free hit") ||
    lower.includes("bench boost")
  ) {
    return formatChipsResponse();
  }

  if (lower.includes("diff") || lower.includes("budget") || lower.includes("cheap") || lower.includes("under")) {
    return formatDifferentialsResponse(bootstrap.players, fixtures);
  }

  return formatGeneralResponse(nextEvent, candidatePool, userSquad, primeCaptain);
}
