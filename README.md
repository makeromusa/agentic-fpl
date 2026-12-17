# Agentic FPL

A Fantasy Premier League analytics and squad planning web application built with Next.js 15, TypeScript, Tailwind CSS, Supabase, and Google Gemini.

## Features

- **Interactive Pitch View**: Displays your active Starting XI and bench with automatic formation detection, captaincy badges, injury flags, and a per-player stats inspector.
- **Mini-League Rival Spy**: Loads live mini-league standings, tracks rival captain picks and active chips, and opens a squad comparison modal highlighting threat differentials.
- **Live Matchday Radar**: Tracks live gameweek points, Bonus Points System (BPS) leaders, and projected auto-substitutions.
- **Transfer Sandbox & RMT**: Simulates transfers with live budget checks, points-hit calculations, 3-GW projected point deltas, and squad balance ratings.
- **5-Gameweek Fixture Heatmap**: Visualizes Fixture Difficulty Ratings (FDR) across all 20 Premier League clubs for upcoming gameweeks.
- **Horizon Planner & Market Watch**: Outlines multi-week transfer plans alongside price-change velocity predictions and rotation risk estimates.
- **AI Copilot**: Answers squad, captaincy, comparison, and chip-timing questions using Google Gemini with a built-in 7-factor tactical fallback engine.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript
- **Styling**: Tailwind CSS, Lucide Icons
- **Database & Auth**: Supabase (PostgreSQL)
- **AI**: Google Gemini (`@google/genai`)
- **Deployment**: Vercel

## Environment Variables

Create a `.env.local` file in the project root with:

```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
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

---

## 🧠 Architecture: How Hallucinations Are Prevented

FPL decisions depend on exact numbers — player prices, ownership percentages, transfer budgets. Gemini 1.5 Pro cannot reliably produce these from its training weights.

The fix: strict JSON schema tool-calling. The AI is never allowed to guess statistics. When it needs data, it issues a structured query that runs against a verified PostgreSQL database and gets back exact figures before forming any tactical recommendation.

`
User question
     ↓
Gemini 1.5 Pro (intent classifier)
     ↓  [structured tool call — no free-form stat generation]
PostgreSQL / Supabase (official FPL data)
     ↓  [exact decimal values returned]
Gemini 1.5 Pro (tactical synthesis)
     ↓
Answer grounded in verified data
`

The trade-off: ~800ms of synchronous database validation per query. The benefit: zero hallucinated prices, ownership figures, or point totals.

---

## 🔮 What I Would Improve Next

- Stream intermediate reasoning steps to the UI to cut perceived response time.
- Cache static fixture difficulty tables to reduce repeated database reads.
