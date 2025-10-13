import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const base = process.env.BACKEND_URL || "http://127.0.0.1:8080";

  try {
    const body = await req.json();
    const res = await fetch(`${base}/events`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });

    const data = await res.json().catch(() => ({}));
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    console.error("[events] proxy error:", err);
    // keep the UI flowing even if backend is down
    return NextResponse.json({ ok: false }, { status: 200 });
  }
}
