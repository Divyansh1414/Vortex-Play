"use client"

import type { VideoData } from "@/types"

interface VideoLibraryProps {
  videos: VideoData[]
  onVideoSelect: (video: VideoData) => void
  currentVideoId: string
}

export function VideoLibrary({ videos, onVideoSelect, currentVideoId }: VideoLibraryProps) {
  return (
    <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl p-6 shadow-xl">
      <h3 className="text-xl font-semibold mb-4 text-blue-400 flex items-center">
        <span className="mr-2">📚</span>
        Video Library
      </h3>
      <div className="space-y-3 max-h-80 overflow-y-auto">
        {videos.length > 0 ? (
          videos.map((video) => (
            <div
              key={video.id}
              onClick={() => onVideoSelect(video)}
              className={`p-4 rounded-xl cursor-pointer transition-all duration-200 border ${
                video.id === currentVideoId
                  ? "bg-blue-600/20 border-blue-500"
                  : "bg-gray-700/50 border-gray-600 hover:bg-gray-600/50 hover:border-blue-500"
              }`}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="font-semibold text-sm">{video.title}</span>
                <span
                  className={`text-xs px-2 py-1 rounded-full ${
                    video.status === "ready"
                      ? "bg-green-500/20 text-green-400"
                      : video.status === "processing"
                        ? "bg-yellow-500/20 text-yellow-400"
                        : "bg-red-500/20 text-red-400"
                  }`}
                >
                  {video.status}
                </span>
              </div>
              <div className="flex justify-between items-center text-xs text-gray-400">
                <span>{video.engagement.toFixed(1)}% complete</span>
                <span>{video.metadata?.resolution || "HD"}</span>
              </div>
              {video.metadata?.fileSize && (
                <div className="text-xs text-gray-500 mt-1">
                  {(video.metadata.fileSize / 1024 / 1024).toFixed(1)}MB • {video.metadata.codec}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="p-6 text-center text-gray-400 border-2 border-dashed border-gray-600 rounded-xl">
            <div className="text-4xl mb-2">📹</div>
            <p>Your library is empty</p>
            <p className="text-sm">Ingest a video to begin!</p>
          </div>
        )}
      </div>

      <div className="mt-4 text-xs text-gray-500 text-center">
        {videos.length} video{videos.length !== 1 ? "s" : ""} • PostgreSQL storage
      </div>
    </div>
  )
}
