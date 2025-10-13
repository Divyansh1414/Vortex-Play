"use client";

import type { VideoData } from "@/types";

interface VideoLibraryProps {
  videos: VideoData[];
  onVideoSelect: (video: VideoData) => void;
  currentVideoId: string;
}

function fmtDuration(sec?: number) {
  const s = Number.isFinite(sec as number) ? Math.max(0, Math.floor(sec as number)) : 0;
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, "0")}`;
}

export function VideoLibrary({ videos, onVideoSelect, currentVideoId }: VideoLibraryProps) {
  const empty = !videos || videos.length === 0;

  return (
    <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl p-6 shadow-xl">
      <h3 className="text-xl font-semibold mb-4 text-blue-400 flex items-center">
        <span className="mr-2">📚</span>
        Video Library
      </h3>

      <div className="space-y-3 max-h-80 overflow-y-auto">
        {empty ? (
          <div className="p-6 text-center text-gray-400 border-2 border-dashed border-gray-600 rounded-xl">
            <div className="text-4xl mb-2">📹</div>
            <p>Your library is empty</p>
            <p className="text-sm">Ingest a video to begin!</p>
          </div>
        ) : (
          videos.map((v) => {
            const id = String(v.id ?? "");
            const active = id === String(currentVideoId);
            const thumb =
              v.metadata?.thumbnailUrl ||
              "/placeholder.svg?height=80&width=120&text=preview";

            const engagement =
              typeof v.engagement === "number" && Number.isFinite(v.engagement)
                ? Math.max(0, Math.min(100, v.engagement))
                : 0;

            const statusClass =
              v.status === "ready"
                ? "bg-green-500/20 text-green-400"
                : v.status === "processing"
                ? "bg-yellow-500/20 text-yellow-400"
                : "bg-red-500/20 text-red-400";

            return (
              <div
                key={id}
                role="button"
                tabIndex={0}
                onClick={() => onVideoSelect(v)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onVideoSelect(v);
                  }
                }}
                className={[
                  "p-3 rounded-xl cursor-pointer transition-all duration-200 border flex items-center gap-3",
                  active
                    ? "bg-blue-600/20 border-blue-500"
                    : "bg-gray-700/50 border-gray-600 hover:bg-gray-600/50 hover:border-blue-500",
                ].join(" ")}
                aria-current={active ? "true" : undefined}
                aria-label={`Select ${v.title ?? "video"}`}
              >
                <img
                  src={thumb}
                  alt={v.title ? `${v.title} thumbnail` : "Video thumbnail"}
                  className="w-20 h-12 object-cover rounded-md bg-gray-700 flex-shrink-0"
                  loading="lazy"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="truncate font-semibold text-sm pr-2">
                      {v.title ?? `Video ${id}`}
                      {active && (
                        <span className="ml-2 text-xs text-blue-300 align-middle">• Now playing</span>
                      )}
                    </div>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${statusClass}`}>
                      {v.status ?? "unknown"}
                    </span>
                  </div>

                  <div className="mt-1 flex items-center justify-between text-xs text-gray-400">
                    <span>{engagement.toFixed(1)}% complete</span>
                    <span className="truncate">
                      {v.metadata?.resolution || "HD"} • {fmtDuration(v.duration)}
                    </span>
                  </div>

                  {v.metadata?.fileSize ? (
                    <div className="text-[11px] text-gray-500 mt-1">
                      {(v.metadata.fileSize / 1024 / 1024).toFixed(1)}MB
                      {v.metadata.codec ? ` • ${v.metadata.codec}` : ""}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className="mt-4 text-xs text-gray-500 text-center">
        {videos.length} video{videos.length !== 1 ? "s" : ""} • PostgreSQL storage
      </div>
    </div>
  );
}
