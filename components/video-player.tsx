"use client";

import type React from "react";
import { useRef, useCallback, useEffect, useState } from "react";
import type { VideoData, EngagementPoint } from "@/types";

interface VideoPlayerProps {
  video: VideoData;
  onEngagementUpdate: (engagement: number, point: EngagementPoint) => void;
}

/* ---------------------------
 * Per-browser session helpers
 * --------------------------*/
function uuid(): string {
  try {
    // @ts-expect-error: crypto is available in browsers
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  } catch {}
  const s4 = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `${s4()}${s4()}-${s4()}-${s4()}-${s4()}-${s4()}${s4()}${s4()}`;
}

function getSessionId(): string {
  try {
    const KEY = "vortex_session_id";
    const existing = localStorage.getItem(KEY);
    if (existing) return existing;
    const id = uuid();
    localStorage.setItem(KEY, id);
    return id;
  } catch {
    return uuid();
  }
}

export function VideoPlayer({ video, onEngagementUpdate }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  // Stable per-browser session id (used by backend to de-dupe plays)
  const sessionIdRef = useRef<string>(getSessionId());

  // Track duration to avoid div-by-zero until metadata is ready
  const [duration, setDuration] = useState<number>(0);

  // Throttles
  const lastUIEmitRef = useRef<number>(0);    // local chart updates
  const lastEventEmitRef = useRef<number>(0); // backend progress

  // Reset throttles & duration whenever a new video is selected
  useEffect(() => {
    setDuration(0);
    lastUIEmitRef.current = 0;
    lastEventEmitRef.current = 0;
    // Also pause any currently playing element when switching
    const el = videoRef.current;
    if (el) {
      try { el.pause(); } catch {}
      el.currentTime = 0;
    }
  }, [video.id]);

  /* ---------------------------
   * Backend event sender
   * --------------------------*/
  const sendEvent = useCallback(
    async (type: "play" | "pause" | "progress" | "ended", completion?: number) => {
      try {
        await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            videoId: String(video.id),
            sessionId: sessionIdRef.current,
            type,
            completion, // 0..100 for progress/ended
          }),
        });
      } catch {
        // swallow network errors in dev
      }
    },
    [video.id]
  );

  /* ---------------------------
   * Video event handlers
   * --------------------------*/
  const handleLoadedMetadata = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const el = e.currentTarget;
    const d = Number.isFinite(el.duration) ? el.duration : 0;
    setDuration(d > 0 ? d : 0);
  }, []);

  const handleTimeUpdate = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const el = e.currentTarget;

      const now = performance.now();
      if (now - lastUIEmitRef.current < 250) return; // throttle UI updates to ~4/s
      lastUIEmitRef.current = now;

      const d = duration || (Number.isFinite(el.duration) ? el.duration : 0);
      if (!d || !Number.isFinite(d)) return;

      const t = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const pct = Math.min(100, Math.max(0, (t / d) * 100));

      // update local chart
      const point: EngagementPoint = {
        name: `${pct.toFixed(0)}%`,
        value: pct,
        timestamp: Date.now(),
      };
      onEngagementUpdate(pct, point);

      // throttle backend progress events (~1 per 2s)
      const nowMs = Date.now();
      if (nowMs - lastEventEmitRef.current > 2000) {
        lastEventEmitRef.current = nowMs;
        void sendEvent("progress", Number(pct.toFixed(1)));
      }
    },
    [duration, onEngagementUpdate, sendEvent]
  );

  // Wire native media events → backend
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    const onPlay = () => void sendEvent("play");
    const onPause = () => void sendEvent("pause");
    const onEnded = () => {
      const d = duration || (Number.isFinite(el.duration) ? el.duration : 0);
      const t = Number.isFinite(el.currentTime) ? el.currentTime : 0;
      const pct = d > 0 ? Number(Math.min(100, Math.max(0, (t / d) * 100)).toFixed(1)) : 0;
      void sendEvent("ended", pct);
    };

    el.addEventListener("play", onPlay);
    el.addEventListener("pause", onPause);
    el.addEventListener("ended", onEnded);
    return () => {
      el.removeEventListener("play", onPlay);
      el.removeEventListener("pause", onPause);
      el.removeEventListener("ended", onEnded);
    };
  }, [sendEvent, duration, video.id]);

  const fileSizeMB =
    video?.metadata?.fileSize ? (video.metadata.fileSize / 1024 / 1024).toFixed(1) : undefined;

  return (
    <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
      {/* key={video.id} forces a full re-mount so the poster/first frame updates */}
      <video
        key={video.id}
        ref={videoRef}
        src={video.url}
        controls
        playsInline
        preload="metadata"
        poster={video?.metadata?.thumbnailUrl}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        className="w-full h-full object-contain"
        aria-label={video.title}
      >
        Your browser does not support the video tag.
      </video>

      {/* Overlay: quick metadata glance */}
      <div className="absolute bottom-2 left-2 bg-black/70 text-white text-xs px-2 py-1 rounded">
        {video?.metadata?.resolution ?? "—"} • {video?.metadata?.codec ?? "—"}
        {fileSizeMB ? <> • {fileSizeMB}MB</> : null}
      </div>
    </div>
  );
}
