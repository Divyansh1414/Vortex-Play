import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json(); // { url }
    const url = body?.url?.toString() ?? "";
    if (!/^https?:\/\//i.test(url)) {
      return NextResponse.json({ error: "Missing or invalid url" }, { status: 400 });
    }

    const base = process.env.BACKEND_URL || "http://127.0.0.1:8080";
    const auth = req.headers.get("authorization") || ""; // <-- forward this

    const res = await fetch(`${base}/api/videos/ingest`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(auth ? { authorization: auth } : {}), // <-- pass it through
      },
      body: JSON.stringify({ url }),
      cache: "no-store",
    });

    if (!res.ok) {
      const msg = await res.text().catch(() => "");
      return NextResponse.json({ error: msg || "Ingest failed" }, { status: res.status });
    }

    const raw = (await res.json()) as any;

    // normalize for the UI
    const id = String(raw.id ?? raw.ID ?? raw.videoId ?? Date.now());

    let meta: any = {};
    try {
      meta = typeof raw.metadata === "string" ? JSON.parse(raw.metadata) : (raw.metadata ?? {});
    } catch {
      meta = {};
    }

    const normalized = {
      id,
      title: raw.title ?? `Video ${id}`,
      url: raw.url ?? url,
      engagement: Number(raw.engagement ?? 0),
      createdAt: raw.createdAt ? new Date(raw.createdAt) : new Date(),
      chartData: [{ name: "Start", value: 0, timestamp: Date.now() }],
      metadata: {
        resolution: meta.resolution ?? "1920x1080",
        codec: meta.codec ?? "H.264",
        bitrate: Number(meta.bitrate ?? 5000),
        fileSize: Number(meta.fileSize ?? 0),
        thumbnailUrl: meta.thumbnailUrl ?? "/placeholder.svg?height=180&width=320",
      },
      status: (raw.status as "ready" | "processing" | "failed") ?? "ready",
      s3Key: raw.s3Key ?? raw.s3_key ?? undefined,
      duration: Number(raw.duration ?? 0),
    } as const;

    return NextResponse.json(normalized);
  } catch (err: any) {
    console.error("[ingest proxy] error:", err?.message || err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
