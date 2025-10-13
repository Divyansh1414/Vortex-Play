"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from "recharts";
import type { AnalyticsData, EngagementPoint } from "@/types";

interface AnalyticsDashboardProps {
  analytics: AnalyticsData;
  engagementData: EngagementPoint[];
  currentEngagement: number;
}

const safeNum = (v: unknown, fallback = 0): number =>
  typeof v === "number" && Number.isFinite(v) ? v : fallback;

const fmtPct = (v?: number) =>
  typeof v === "number" && Number.isFinite(v) ? `${v.toFixed(1)}%` : "—";

const fmtTB = (v?: number) =>
  typeof v === "number" && v > 0 ? `${v}TB` : "—";

export function AnalyticsDashboard({
  analytics,
  engagementData,
  currentEngagement,
}: AnalyticsDashboardProps) {
  // Normalize incoming analytics to avoid NaNs in charts
  const totalViews = safeNum(analytics?.totalViews, 0);
  const peakUsers = safeNum(analytics?.peakConcurrentUsers, 0);
  const bandwidthTB = typeof analytics?.bandwidthUsage === "number" ? analytics.bandwidthUsage : undefined;
  const errorRate = safeNum(analytics?.errorRate, 0);
  const cacheHit = safeNum(analytics?.cacheHitRate, 0);
  const avgCompletion = safeNum(analytics?.avgCompletionRate, 0);

  // Benchmarks are just references; you can tune/remove if you don’t want target bars.
  const performanceData = [
    { name: "Error Rate", value: errorRate, target: 2 },   // lower is better
    { name: "Cache Hit Rate", value: cacheHit, target: 90 },
    { name: "Completion Rate", value: avgCompletion, target: 60 },
  ];

  const hasEngagement = Array.isArray(engagementData) && engagementData.length > 0;

  return (
    <div className="space-y-6">
      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Total Views</h4>
          <p className="text-2xl font-bold text-blue-400">
            {totalViews.toLocaleString()}
          </p>
        </div>

        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Peak Users</h4>
          <p className="text-2xl font-bold text-green-400">{peakUsers}</p>
        </div>

        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Bandwidth</h4>
          <p className="text-2xl font-bold text-purple-400">{fmtTB(bandwidthTB)}</p>
        </div>

        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Current</h4>
          <p className="text-2xl font-bold text-yellow-400">
            {fmtPct(currentEngagement)}
          </p>
        </div>
      </div>

      {/* Engagement Chart */}
      <div className="bg-gray-700 p-4 rounded-lg">
        <h3 className="text-lg font-semibold mb-4 text-blue-400">
          Real-time Engagement
        </h3>
        <div className="h-48">
          {hasEngagement ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={engagementData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#4B5563" />
                <XAxis dataKey="name" stroke="#D1D5DB" />
                <YAxis domain={[0, 100]} stroke="#D1D5DB" />
                <Tooltip
                  contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #4B5563" }}
                  formatter={(val: any) =>
                    typeof val === "number" ? [`${val.toFixed(1)}%`, "Completion"] : ["—", "Completion"]
                  }
                />
                <Line type="monotone" dataKey="value" stroke="#38B2AC" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <div className="w-full h-full flex items-center justify-center text-sm text-gray-300">
              No engagement yet — press Play to start collecting data.
            </div>
          )}
        </div>
      </div>

      {/* Performance Metrics */}
      <div className="bg-gray-700 p-4 rounded-lg">
        <h3 className="text-lg font-semibold mb-4 text-blue-400">
          Platform Performance
        </h3>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={performanceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#4B5563" />
              <XAxis dataKey="name" stroke="#D1D5DB" />
              <YAxis stroke="#D1D5DB" />
              <Tooltip
                contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #4B5563" }}
                formatter={(val: any, _name: string, item: any) => {
                  if (typeof val !== "number") return ["—", "Current"];
                  // Show % for all metrics consistently
                  return [`${val.toFixed(1)}%`, item.dataKey === "target" ? "Target" : "Current"];
                }}
              />
              <Bar dataKey="value" fill="#3B82F6" />
              <Bar dataKey="target" fill="#6B7280" opacity={0.35} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
