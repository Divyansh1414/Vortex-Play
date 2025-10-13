"use client";

import type React from "react";
import { useState, useEffect, useCallback } from "react";
import { VideoPlayer } from "@/components/video-player";
import { AnalyticsDashboard } from "@/components/analytics-dashboard";
import { VideoIngestion } from "@/components/video-ingestion";
import { VideoLibrary } from "@/components/video-library";
import { ContentManagement } from "@/components/content-management";
import { SystemStatus } from "@/components/system-status";
import { apiClient } from "@/lib/api-client";
import type { VideoData, AnalyticsData, EngagementMetrics } from "@/types";
import { initializeApp } from "firebase/app";
import { getAuth, signInWithCustomToken, signInAnonymously, type User } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const App: React.FC = () => {
  const [db, setDb] = useState<Firestore | null>(null);
  const [auth, setAuth] = useState<any>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [jwtToken, setJwtToken] = useState<string | null>(null);

  // current player video
  const [currentVideo, setCurrentVideo] = useState<VideoData>({
    id: "default",
    title: "Sample Ocean Video",
    url: "https://vjs.zencdn.net/v/oceans.mp4",
    engagement: 0,
    createdAt: new Date(),
    chartData: [],
    metadata: {
      resolution: "1920x1080",
      codec: "H.264",
      bitrate: 5000,
      fileSize: 45_000_000,
      thumbnailUrl: "/ocean-waves.png",
    },
    status: "ready",
  });

  // library + charts
  const [videoList, setVideoList] = useState<VideoData[]>([]);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData[]>([]);

  // top KPIs
  const [engagementMetrics, setEngagementMetrics] = useState<EngagementMetrics>({
    totalViews: 0,
    averageCompletion: 0,
    peakConcurrent: 0,
    dropoffPoints: [],
    heatmapData: [],
  });

  const [currentViewers, setCurrentViewers] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<"player" | "analytics" | "content">("player");
  const [message, setMessage] = useState<string>("");

  // 1) Mint a real HS256 JWT from our Next API and set it on apiClient
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/token");
        const { token } = await res.json();
        setJwtToken(token);
        apiClient.setAuthToken(token);
      } catch (e) {
        console.error("Failed to mint token", e);
      }
    })();
  }, []);

  // 2) (optional) Keep your existing Firebase block as-is; mark ready in dev
  useEffect(() => {
    const firebaseConfig =
      typeof (globalThis as any).__firebase_config !== "undefined"
        ? JSON.parse((globalThis as any).__firebase_config)
        : null;
    const initialAuthToken =
      typeof (globalThis as any).__initial_auth_token !== "undefined"
        ? (globalThis as any).__initial_auth_token
        : null;

    if (firebaseConfig) {
      try {
        const app = initializeApp(firebaseConfig);
        const firestore = getFirestore(app);
        const authInstance = getAuth(app);

        setDb(firestore);
        setAuth(authInstance);
        (async () => {
          try {
            if (initialAuthToken) {
              await signInWithCustomToken(authInstance, initialAuthToken);
            } else {
              await signInAnonymously(authInstance);
            }
          } catch (error) {
            console.error("Firebase authentication failed:", error);
            setMessage("Authentication failed. Retrying with fallback...");
          } finally {
            const unsubscribe = authInstance.onAuthStateChanged((user: User | null) => {
              if (user) {
                setUserId(user.uid);
                setIsAuthReady(true);
                setMessage("Connected to VortexPlay cloud infrastructure");
              } else {
                setUserId(null);
                setIsAuthReady(false);
              }
            });
            return () => unsubscribe();
          }
        })();
      } catch (error) {
        console.error("Firebase initialization failed:", error);
        setMessage("Cloud connection failed. Running in offline mode.");
        setIsAuthReady(true);
        setUserId("dev_user_" + Math.random().toString(36).substr(2, 9));
      }
    } else {
      console.log("Running in development mode with simulated backend");
      setIsAuthReady(true);
      setUserId("dev_user_" + Math.random().toString(36).substr(2, 9));
    }
  }, []);

  // 3) Pull snapshot metrics (views, avg completion, peak concurrent) w/ safe merges
  useEffect(() => {
    if (!isAuthReady || !currentVideo?.id) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

    async function pullOnce() {
      try {
        const res = await fetch(`/api/videos/${currentVideo.id}/summary`, { cache: "no-store" });
        if (!res.ok) throw new Error("summary fetch failed");
        const s = await res.json();
        if (cancelled) return;

        if (isNum(s.currentViewers)) setCurrentViewers(s.currentViewers);

        setEngagementMetrics((prev) => ({
          ...prev,
          totalViews: isNum(s.totalViews) ? s.totalViews : prev.totalViews,
          averageCompletion: isNum(s.avgCompletion) ? s.avgCompletion : prev.averageCompletion,
          peakConcurrent: isNum(s.peakConcurrent) ? s.peakConcurrent : prev.peakConcurrent,
        }));
      } catch {
        // keep previous values
      }
    }

    pullOnce();
    const poll = async () => {
      await pullOnce();
      if (!cancelled) timer = setTimeout(poll, 10_000);
    };
    poll();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isAuthReady, currentVideo?.id]);

  // When a video is ingested via the UI, append to library and auto-play it
  const handleVideoIngested = useCallback((video: VideoData) => {
    setVideoList((prev) => [video, ...prev]);
    setCurrentVideo(video);
    setMessage(`✅ Video "${video.title}" ingested successfully!`);
    setCurrentViewers(0); // reset live badge until backend updates
  }, []);

  const handleVideoSelected = useCallback((video: VideoData) => {
    setCurrentVideo(video);
    setMessage(`📺 Now playing: ${video.title}`);
  }, []);

  const handleEngagementUpdate = useCallback((engagement: number, point: any) => {
    setCurrentVideo((prev) => ({ ...prev, engagement }));
    setAnalyticsData((prev) => [...prev, point].slice(-50));
    setEngagementMetrics((prev) => ({
      ...prev,
      averageCompletion: (prev.averageCompletion + engagement) / 2,
      heatmapData: [
        ...prev.heatmapData,
        { time: Date.now(), intensity: Math.random() * 100 },
      ].slice(-50),
    }));
  }, []);

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-900 via-blue-900 to-gray-900 text-gray-100 font-sans">
      <div className="bg-gray-800/50 backdrop-blur-sm border-b border-gray-700">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-4xl font-extrabold bg-gradient-to-r from-blue-400 to-cyan-400 bg-clip-text text-transparent">
                VortexPlay
              </h1>
              <p className="text-gray-400 text-sm mt-1">Scalable Video-On-Demand Platform</p>
            </div>
            <div className="flex items-center space-x-6 text-sm">
              <div className="text-center">
                <div className="text-2xl font-bold text-green-400">{engagementMetrics.totalViews}</div>
                <div className="text-gray-400">Total Views</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-400">
                  {engagementMetrics.averageCompletion.toFixed(1)}%
                </div>
                <div className="text-gray-400">Avg Completion</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-400">{engagementMetrics.peakConcurrent}</div>
                <div className="text-gray-400">Peak Concurrent</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 py-8">
        <div className="flex space-x-1 mb-8 bg-gray-800/50 p-1 rounded-xl backdrop-blur-sm">
          {[
            { id: "player", label: "🎬 Video Player", desc: "Stream & Ingest" },
            { id: "analytics", label: "📊 Analytics", desc: "Real-time Metrics" },
            { id: "content", label: "🛠️ Content Tools", desc: "Management Suite" },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex-1 px-6 py-4 rounded-lg transition-all duration-200 ${
                activeTab === tab.id
                  ? "bg-blue-600 text-white shadow-lg"
                  : "text-gray-400 hover:text-gray-200 hover:bg-gray-700/50"
              }`}
            >
              <div className="font-semibold">{tab.label}</div>
              <div className="text-xs opacity-75">{tab.desc}</div>
            </button>
          ))}
        </div>

        {activeTab === "player" && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
              <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl overflow-hidden shadow-2xl">
                <VideoPlayer video={currentVideo} onEngagementUpdate={handleEngagementUpdate} />
                <div className="p-6">
                  <h2 className="text-2xl font-bold text-blue-300 mb-2">{currentVideo.title}</h2>
                  <div className="flex items-center space-x-4 text-sm text-gray-400">
                    <span>🎯 {currentVideo.engagement.toFixed(1)}% Complete</span>
                    <span>👥 {currentViewers} Viewers</span>
                    <span>⚡ {jwtToken ? "JWT Authenticated" : "Guest"}</span>
                  </div>
                </div>
              </div>

              {/* Keep ingestion under the player */}
              <VideoIngestion
                onVideoIngested={handleVideoIngested}
                disabled={!isAuthReady}
                jwtToken={jwtToken}
              />
            </div>

            <div className="space-y-6">
              <AnalyticsDashboard
                analytics={{
                  totalViews: engagementMetrics.totalViews,
                  avgCompletionRate: engagementMetrics.averageCompletion,
                  peakConcurrentUsers: engagementMetrics.peakConcurrent,
                  bandwidthUsage: 0,
                  errorRate: 0,
                  cacheHitRate: 0,
                }}
                engagementData={analyticsData}
                currentEngagement={currentVideo.engagement}
              />

              <VideoLibrary
                videos={videoList}
                onVideoSelect={handleVideoSelected}
                currentVideoId={currentVideo.id}
              />
            </div>
          </div>
        )}

        {activeTab === "analytics" && (
          <AnalyticsDashboard
            analytics={{
              totalViews: engagementMetrics.totalViews,
              avgCompletionRate: engagementMetrics.averageCompletion,
              peakConcurrentUsers: engagementMetrics.peakConcurrent,
              bandwidthUsage: 0,
              errorRate: 0,
              cacheHitRate: 0,
            }}
            engagementData={analyticsData}
            currentEngagement={currentVideo.engagement}
            fullView={true}
          />
        )}

        {activeTab === "content" && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            <ContentManagement />
            <SystemStatus jwtToken={jwtToken} />
          </div>
        )}

        <div className="mt-12 text-center text-sm text-gray-500">
          <div className="flex items-center justify-center space-x-4 mb-2">
            <span>User: {userId?.substring(0, 8)}...</span>
            <span>•</span>
            <span>JWT: {jwtToken ? "✅ Valid" : "❌ Invalid"}</span>
            <span>•</span>
            <span>Status: {isAuthReady ? "🟢 Connected" : "🔴 Connecting"}</span>
          </div>
          <p>Deployed on AWS ECS • Terraform Infrastructure • GitHub Actions CI/CD</p>
          {message && <p className="mt-2 text-blue-400">{message}</p>}
        </div>
      </div>
    </div>
  );
};

export default App;
