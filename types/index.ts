export interface VideoData {
  id: string
  title: string
  url: string
  engagement: number
  createdAt: Date
  chartData: EngagementPoint[]
  metadata: VideoMetadata
  status: "processing" | "ready" | "failed"
  s3Key?: string
  duration?: number
}

export interface VideoMetadata {
  resolution: string
  bitrate: number
  codec: string
  fileSize: number
  thumbnailUrl?: string
}

export interface EngagementPoint {
  name: string
  value: number
  timestamp: number
}

export interface AnalyticsData {
  totalViews: number
  avgCompletionRate: number
  peakConcurrentUsers: number
  bandwidthUsage: number
  errorRate: number
  cacheHitRate: number
}

export interface UserSession {
  userId: string
  sessionId: string
  startTime: Date
  lastActivity: Date
  videosWatched: string[]
}

export interface TwirpResponse<T> {
  data?: T
  error?: {
    code: string
    msg: string
  }
}

export interface S3UploadProgress {
  loaded: number
  total: number
  percentage: number
}

export interface JWTPayload {
  userId: string
  email: string
  role: "user" | "admin"
  exp: number
}
