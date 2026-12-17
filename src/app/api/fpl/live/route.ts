import { NextRequest, NextResponse } from "next/server";
import { getFPLBootstrapData } from "@/lib/fpl";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const eventParam = searchParams.get("event");

  try {
    const bootstrap = await getFPLBootstrapData();
    const gw = eventParam ? Number(eventParam) : bootstrap.currentEvent;

    const liveRes = await fetch(`https://fantasy.premierleague.com/api/event/${gw}/live/`, {
      headers: { "User-Agent": "Mozilla/5.0" },
      cache: "no-store",
    });

    if (!liveRes.ok) {
      return NextResponse.json(
        { success: false, error: `FPL live feed returned ${liveRes.status}` },
        { status: liveRes.status }
      );
    }

    const liveData = await liveRes.json();
    const elements: Record<
      number,
      {
        total_points: number;
        minutes: number;
        bps: number;
        bonus: number;
        goals_scored: number;
        assists: number;
        clean_sheets: number;
      }
    > = {};

    for (const el of liveData.elements || []) {
      const s = el.stats || {};
      elements[el.id] = {
        total_points: s.total_points ?? 0,
        minutes: s.minutes ?? 0,
        bps: s.bps ?? 0,
        bonus: s.bonus ?? 0,
        goals_scored: s.goals_scored ?? 0,
        assists: s.assists ?? 0,
        clean_sheets: s.clean_sheets ?? 0,
      };
    }

    return NextResponse.json({
      success: true,
      event: gw,
      elements,
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, error: err.message }, { status: 500 });
  }
}
