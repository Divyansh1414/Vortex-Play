"use client"

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from "recharts"
import type { AnalyticsData, EngagementPoint } from "@/types"

interface AnalyticsDashboardProps {
  analytics: AnalyticsData
  engagementData: EngagementPoint[]
  currentEngagement: number
}

export function AnalyticsDashboard({ analytics, engagementData, currentEngagement }: AnalyticsDashboardProps) {
  const performanceData = [
    { name: "Error Rate", value: analytics.errorRate, target: 2.0 },
    { name: "Cache Hit Rate", value: analytics.cacheHitRate, target: 90 },
    { name: "Completion Rate", value: analytics.avgCompletionRate, target: 60 },
  ]

  return (
    <div className="space-y-6">
      {/* Key Metrics Grid */}
      <div className="grid grid-cols-2 gap-4">
        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Total Views</h4>
          <p className="text-2xl font-bold text-blue-400">{analytics.totalViews.toLocaleString()}</p>
        </div>
        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Peak Users</h4>
          <p className="text-2xl font-bold text-green-400">{analytics.peakConcurrentUsers}</p>
        </div>
        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Bandwidth</h4>
          <p className="text-2xl font-bold text-purple-400">{analytics.bandwidthUsage}TB</p>
        </div>
        <div className="bg-gray-700 p-4 rounded-lg">
          <h4 className="text-sm text-gray-400">Current</h4>
          <p className="text-2xl font-bold text-yellow-400">{currentEngagement.toFixed(1)}%</p>
        </div>
      </div>

      {/* Engagement Chart */}
      <div className="bg-gray-700 p-4 rounded-lg">
        <h3 className="text-lg font-semibold mb-4 text-blue-400">Real-time Engagement</h3>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={engagementData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#4B5563" />
              <XAxis dataKey="name" stroke="#D1D5DB" />
              <YAxis domain={[0, 100]} stroke="#D1D5DB" />
              <Tooltip
                contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #4B5563" }}
                formatter={(value: number) => [`${value.toFixed(1)}%`, "Completion"]}
              />
              <Line type="monotone" dataKey="value" stroke="#38B2AC" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Performance Metrics */}
      <div className="bg-gray-700 p-4 rounded-lg">
        <h3 className="text-lg font-semibold mb-4 text-blue-400">Platform Performance</h3>
        <div className="h-48">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={performanceData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#4B5563" />
              <XAxis dataKey="name" stroke="#D1D5DB" />
              <YAxis stroke="#D1D5DB" />
              <Tooltip
                contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #4B5563" }}
                formatter={(value: number, name: string) => [
                  name === "Error Rate" ? `${value}%` : `${value.toFixed(1)}%`,
                  "Current",
                ]}
              />
              <Bar dataKey="value" fill="#3B82F6" />
              <Bar dataKey="target" fill="#6B7280" opacity={0.3} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
