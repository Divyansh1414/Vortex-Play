import { type NextRequest, NextResponse } from "next/server"
import type { VideoData } from "@/types"

// Simulate PostgreSQL data
const mockVideos: VideoData[] = [
  {
    id: "video_1",
    title: "Ocean Documentary",
    url: "https://vjs.zencdn.net/v/oceans.mp4",
    engagement: 75.5,
    createdAt: new Date("2025-02-15"),
    chartData: [
      { name: "Start", value: 0, timestamp: Date.now() - 3600000 },
      { name: "25%", value: 25, timestamp: Date.now() - 2700000 },
      { name: "50%", value: 50, timestamp: Date.now() - 1800000 },
      { name: "75%", value: 75.5, timestamp: Date.now() - 900000 },
    ],
    metadata: {
      resolution: "1920x1080",
      bitrate: 5000,
      codec: "H.264",
      fileSize: 45000000,
      thumbnailUrl: "/ocean-waves.png",
    },
    status: "ready",
    s3Key: "videos/ocean_doc.mp4",
    duration: 3600,
  },
]

export async function GET(request: NextRequest) {
  try {
    // Simulate JWT validation
    const authHeader = request.headers.get("authorization")
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    // Simulate Redis cache check
    console.log("[v0] Checking Redis cache for video list")

    // Simulate PostgreSQL query
    console.log("[v0] Fetching videos from PostgreSQL")

    return NextResponse.json(mockVideos)
  } catch (error) {
    console.error("[v0] Error fetching videos:", error)
    return NextResponse.json({ error: "Internal server error" }, { status: 500 })
  }
}
