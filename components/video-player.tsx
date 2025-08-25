"use client"

import type React from "react"

import { useRef, useCallback } from "react"
import type { VideoData, EngagementPoint } from "@/types"

interface VideoPlayerProps {
  video: VideoData
  onEngagementUpdate: (engagement: number, point: EngagementPoint) => void
}

export function VideoPlayer({ video, onEngagementUpdate }: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null)

  const handleTimeUpdate = useCallback(
    (e: React.SyntheticEvent<HTMLVideoElement>) => {
      const videoElement = e.currentTarget
      const currentEngagement = (videoElement.currentTime / videoElement.duration) * 100

      const engagementPoint: EngagementPoint = {
        name: `${currentEngagement.toFixed(0)}%`,
        value: currentEngagement,
        timestamp: Date.now(),
      }

      onEngagementUpdate(currentEngagement, engagementPoint)
    },
    [onEngagementUpdate],
  )

  return (
    <div className="relative aspect-video bg-black rounded-lg overflow-hidden">
      <video
        ref={videoRef}
        src={video.url}
        controls
        onTimeUpdate={handleTimeUpdate}
        className="w-full h-full object-contain"
        poster={video.metadata.thumbnailUrl}
      >
        Your browser does not support the video tag.
      </video>

      {/* Video metadata overlay */}
      <div className="absolute bottom-2 left-2 bg-black bg-opacity-70 text-white text-xs px-2 py-1 rounded">
        {video.metadata.resolution} • {video.metadata.codec} • {(video.metadata.fileSize / 1024 / 1024).toFixed(1)}MB
      </div>
    </div>
  )
}
