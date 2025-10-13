import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

type Summary = {
  id: string;
  title: string;
  progressPct: number | null;
  currentViewers: number | null;
  totalViews: number | null;
  avgCompletion: number | null;
  peakConcurrent: number | null;
  jwtAuthenticated: boolean | null;
};

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const base = process.env.BACKEND_URL || "http://127.0.0.1:8080";

  const fallback: Summary = {
    id,
    title: id === "default" ? "Sample Ocean Video" : `Video ${id}`,
    progressPct: null,
    currentViewers: null,
    totalViews: null,
    avgCompletion: null,
    peakConcurrent: null,
    jwtAuthenticated: null,
  };

  try {
    const res = await fetch(`${base}/videos/${encodeURIComponent(id)}/summary`, {
      cache: "no-store",
    });

    if (!res.ok) {
      console.error("[summary] backend returned", res.status);
      // IMPORTANT: still return 200 so your UI shows last known values
      return NextResponse.json(fallback, { status: 200 });
    }

    const s = await res.json();
    return NextResponse.json<Summary>({
      ...fallback,
      currentViewers: s.currentViewers ?? null,
      totalViews: s.totalViews ?? null,
      avgCompletion: s.avgCompletion ?? null,
      peakConcurrent: s.peakConcurrent ?? null,
    });
  } catch (err) {
    console.error("[summary] proxy error:", err);
    return NextResponse.json(fallback, { status: 200 });
  }
}
