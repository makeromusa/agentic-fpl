# Agentic FPL

A Fantasy Premier League analytics, transfer planning, and squad intelligence web application built with Next.js 15, React 19, TypeScript, Tailwind CSS, Supabase, and Google Gemini.

## Features

- **Interactive Pitch & Deep Player Match-Log Modal**: Displays your active Starting XI and bench on a visual pitch with automatic formation detection, captaincy badges, injury flags, inline next-GW `xP`, and color-coded opponent FDR pills. Clicking any player across the Pitch, Rival Spy, Live Matchday, Horizon Planner, Market Watch, or Copilot replies opens a match-by-match stats modal (`minutes`, `goals`, `assists`, `xGI`, `BPS`, `bonus`, `total_points`, and next 6 fixtures).
- **Responsive Dashboard Layout**: Grouped left sidebar navigation (*Squad*, *Planning*, *Market*, *Competition*) on desktop with a compact scrollable bar on mobile and tablet.
- **Pre-Deadline Squad Sync**: Import unplayed gameweek transfers before the official FPL deadline locks via **Screenshot Import** (Gemini Vision), **FPL Session JSON / Bookmarklet** (`/api/my-team/{id}/`), or **Transfer Sandbox Save**, with `localStorage` persistence and one-click reset.
- **5-GW Expected Points (xP) & Interactive Horizon Stepper**: Projects player points over the next 5 gameweeks using `xG/90`, `xA/90`, `xGC/90`, recent form momentum, penalty duties, fixture difficulty, home/away advantage, Blank/Double GW counts, and minutes reliability. Select any future GW card to preview the projected 15-player squad after planned transfers.
- **Transfer Sandbox & RMT Optimizer**: Supports multi-transfer queues, `1-5` banked Free Transfers, automatic `-4` hit math, 50% selling-price budget checks, 3-players-per-club validation, 5-GW xP net delta, and a dynamic squad rating.
- **Mini-League Rival Spy, Live Scoring & Safety Score**: Computes live mini-league GW points, live totals, live rank order, League Safety Score, and Effective Ownership (EO) across the top 15 rivals (including captain multipliers), with full rival squad inspection.
- **Live Matchday Radar**: Fetches live gameweek points, minutes played, and Bonus Points System (BPS) scores from the official FPL live feed, computes provisional `+3 / +2 / +1` bonus points per fixture, and simulates interactive DNP auto-substitutions.
- **AI Copilot with Function Calling & Web Team News**: Uses Google Gemini (`gemini-3.5-flash-lite` via `@google/genai`) with live tool declarations (`search_players`, `compare_players`, `simulate_transfer`, `inspect_mini_league`, `search_team_news`), squad-aware quick prompts, clickable player links, `localStorage` chat history, and a rule-based fallback engine.
- **Display Name Authentication**: Quick registration and sign-in with Display Name and Password using `scrypt` hashing and signed `httpOnly` session cookies.

## Architecture

To prevent hallucinated player prices, ownership percentages, or injury news, the AI Copilot uses structured function calling (`@google/genai`) backed by live FPL REST endpoints, Google News RSS feeds, and the 5-GW xP solver:

```text
User Question
  -> Gemini (gemini-3.5-flash-lite)
  -> Function Calls (search_players / compare_players / simulate_transfer / inspect_mini_league / search_team_news)
  -> Live FPL API + Web News + 5-GW xP & Pricing Engine
  -> Grounded Tactical Response
```

## API Endpoints

- `GET /api/fpl/manager?id={teamId}`: Loads manager profile, banked Free Transfers, 50% selling prices, 5-GW xP projections, and 4-GW transfer roadmap.
- `GET /api/fpl/player?id={playerId}`: Fetches live `element-summary` match-by-match history and 6-GW projections for any player.
- `POST /api/fpl/sync-squad`: Syncs pre-deadline squads from Pick Team screenshots (Gemini Vision) or FPL `my-team` session JSON and recalculates 5-GW projections.
- `GET /api/fpl/bootstrap`: Returns the full Premier League player pool with 5-GW xP projections, price-change velocity predictions, and minutes-based rotation risks.
- `GET /api/fpl/league?id={leagueId}`: Returns mini-league standings, live GW scores, League Safety Score, and Effective Ownership (EO) breakdown.
- `GET /api/fpl/rival-team?id={rivalId}&user_id={teamId}`: Compares a rival's squad and captaincy against yours.
- `GET /api/fpl/live?event={gw}`: Fetches live gameweek points, minutes, BPS, and provisional `+3 / +2 / +1` bonus points.
- `GET /api/fpl/fixtures`: Returns upcoming 5-GW fixtures and FDR ratings across all 20 clubs.
- `POST /api/copilot`: Runs Gemini function calling with fallback to the 7-factor tactical engine.
- `POST / GET / DELETE /api/auth`: Handles Display Name + Password sign-up, sign-in, session check, and sign-out.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS, Lucide Icons
- **Database & Session**: Supabase (PostgreSQL) + `scrypt` / HMAC `httpOnly` cookies
- **AI**: Google Gemini (`@google/genai`)
- **Deployment**: Vercel

## Environment Variables

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
GEMINI_API_KEY=your_gemini_api_key
```

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```

2. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

3. Run type-checking and production build:
   ```bash
   npx tsc --noEmit
   npm run build
   ```
