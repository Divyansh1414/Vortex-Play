"use client";

import { useState } from "react";
import type { VideoData, S3UploadProgress } from "@/types";

interface VideoIngestionProps {
  onVideoIngested: (video: VideoData) => void;
  disabled?: boolean;
  /** pass the JWT you generate in page.tsx */
  jwtToken?: string | null;
}

export function VideoIngestion({ onVideoIngested, disabled, jwtToken }: VideoIngestionProps) {
  const [url, setUrl] = useState("");
  const [isIngesting, setIsIngesting] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<S3UploadProgress | null>(null);
  const [message, setMessage] = useState("");

  // simple fake progress so the bar moves while the server works
  const startFakeProgress = () => {
    let pct = 0;
    setUploadProgress({ loaded: 0, total: 100, percentage: 0 });
    const id = setInterval(() => {
      pct = Math.min(95, pct + 5);
      setUploadProgress({ loaded: pct, total: 100, percentage: pct });
    }, 120);
    return () => {
      clearInterval(id);
      setUploadProgress({ loaded: 100, total: 100, percentage: 100 });
      setTimeout(() => setUploadProgress(null), 400);
    };
  };

  const handleIngest = async () => {
    if (!jwtToken) {
      setMessage("Auth not ready yet. Please try again in a moment.");
      return; // 👈 prevents a 401
    }
    
    if (!/^https?:\/\//i.test(url)) {
      setMessage("Please enter a valid video URL.");
      return;
    }
    

    setIsIngesting(true);
    setMessage("Processing video…");
    const stopProgress = startFakeProgress();

    try {
      const res = await fetch("/api/videos/ingest", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(jwtToken ? { Authorization: `Bearer ${jwtToken}` } : {}),
        },
        body: JSON.stringify({ url }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(errText || "Ingest failed");
      }

      const raw = await res.json();

      // normalize defensively (proxy already normalizes)
      const video: VideoData = {
        id: String(raw.id ?? raw.ID ?? raw.videoId ?? `video_${Date.now()}`),
        title: raw.title ?? "Untitled",
        url: raw.url ?? url,
        engagement: 0,
        createdAt: new Date(),
        chartData: raw.chartData ?? [{ name: "Start", value: 0, timestamp: Date.now() }],
        metadata:
          raw.metadata ?? {
            resolution: "1920x1080",
            codec: "H.264",
            bitrate: 5000,
            fileSize: 0,
            thumbnailUrl: "/ocean-waves.png",
          },
        status: (raw.status as VideoData["status"]) ?? "ready",
        s3Key: raw.s3Key ?? raw.s3_key,
        duration: Number(raw.duration ?? 0),
      };

      onVideoIngested(video); // switches player to this video ID
      setMessage("Video ingested. Press Play to record a view.");
      setUrl("");
    } catch (err: any) {
      console.error("[ingest] error:", err);
      setMessage(err?.message || "Ingestion failed. Please try again.");
    } finally {
      stopProgress();
      setIsIngesting(false);
    }
  };

  return (
    <div className="bg-gray-700 p-6 rounded-lg">
      <h3 className="text-xl font-semibold mb-4 text-gray-300">Video Ingestion Pipeline</h3>
      <div className="space-y-4">
        <div className="flex gap-4">
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="Enter video URL for processing…"
            className="flex-1 p-3 rounded-lg bg-gray-600 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
            disabled={isIngesting || disabled}
            required
          />
          <button
            onClick={handleIngest}
            className="px-6 py-3 rounded-lg bg-blue-600 text-white font-bold transition-all hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-500 disabled:cursor-not-allowed"
            disabled={isIngesting || disabled}
            type="button"
          >
            {isIngesting ? "Processing..." : "Ingest via Twirp"}
          </button>
        </div>

        {uploadProgress && (
          <div className="w-full bg-gray-600 rounded-full h-2">
            <div
              className="bg-blue-500 h-2 rounded-full transition-all duration-300"
              style={{ width: `${uploadProgress.percentage}%` }}
            />
          </div>
        )}

        {message && <p className="text-sm text-gray-300 bg-gray-800 p-2 rounded">{message}</p>}

        <div className="text-xs text-gray-400 space-y-1">
          <p>• Calls <code>/api/videos/ingest</code> (REST proxy to Go)</p>
          <p>• After ingest, the player switches to this video</p>
          <p>• Views increase when you press <strong>Play</strong> (not on ingest)</p>
        </div>
      </div>
    </div>
  );
}
