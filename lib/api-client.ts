class VortexAPIClient {
  private baseUrl: string
  private token: string | null = null

  constructor(baseUrl = "/api") {
    this.baseUrl = baseUrl
  }

  setAuthToken(token: string) {
    this.token = token
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<{ data?: T; error?: { code: string; msg: string } }> {
    const headers = {
      "Content-Type": "application/json",
      ...(this.token && { Authorization: `Bearer ${this.token}` }),
      ...options.headers,
    }

    try {
      const response = await fetch(`${this.baseUrl}${endpoint}`, {
        ...options,
        headers,
      })

      const data = await response.json()

      if (!response.ok) {
        return { error: { code: response.status.toString(), msg: data.message || "Request failed" } }
      }

      return { data }
    } catch (error) {
      return { error: { code: "NETWORK_ERROR", msg: "Network request failed" } }
    }
  }

  // Video ingestion with S3 upload simulation
  async ingestVideo(
    url: string,
    onProgress?: (progress: { loaded: number; total: number; percentage: number }) => void,
  ): Promise<{ data?: any; error?: { code: string; msg: string } }> {
    // Simulate S3 upload progress
    if (onProgress) {
      const progressInterval = setInterval(() => {
        const progress = Math.min(Math.random() * 100, 100)
        onProgress({
          loaded: progress,
          total: 100,
          percentage: progress,
        })
        if (progress >= 100) clearInterval(progressInterval)
      }, 200)
    }

    return this.request("/videos/ingest", {
      method: "POST",
      body: JSON.stringify({ url }),
    })
  }

  async getVideos(): Promise<{ data?: any[]; error?: { code: string; msg: string } }> {
    return this.request("/videos")
  }

  async updateEngagement(
    videoId: string,
    engagement: number,
  ): Promise<{ data?: void; error?: { code: string; msg: string } }> {
    return this.request<void>(`/videos/${videoId}/engagement`, {
      method: "PUT",
      body: JSON.stringify({ engagement }),
    })
  }

  async getAnalytics(): Promise<{ data?: any; error?: { code: string; msg: string } }> {
    return this.request("/analytics")
  }

  async authenticate(
    email: string,
    password: string,
  ): Promise<{ data?: { token: string; user: any }; error?: { code: string; msg: string } }> {
    return this.request("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    })
  }
}

export const apiClient = new VortexAPIClient()
