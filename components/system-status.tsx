"use client"

import { useEffect, useState } from "react"

interface SystemStatusProps {
  jwtToken: string | null
}

export function SystemStatus({ jwtToken }: SystemStatusProps) {
  const [containerCount, setContainerCount] = useState(3)
  const [uptime, setUptime] = useState(0)

  useEffect(() => {
    const interval = setInterval(() => {
      setContainerCount(Math.floor(Math.random() * 3) + 3)
      setUptime((prev) => prev + 1)
    }, 5000)

    return () => clearInterval(interval)
  }, [])

  const formatUptime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    return `${hours}h ${minutes}m`
  }

  return (
    <div className="bg-gray-800/50 backdrop-blur-sm rounded-2xl p-6 shadow-xl">
      <h3 className="text-xl font-semibold mb-4 text-blue-400">⚙️ System Status</h3>
      <div className="space-y-4">
        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">🐹</span>
            Golang Services
          </span>
          <span className="text-green-400">🟢 Online</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">🔄</span>
            Twirp Gateway
          </span>
          <span className="text-green-400">🟢 Healthy</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">☁️</span>
            S3 Storage
          </span>
          <span className="text-green-400">🟢 Connected</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">🔐</span>
            JWT Auth
          </span>
          <span className={jwtToken ? "text-green-400" : "text-red-400"}>{jwtToken ? "🟢 Valid" : "🔴 Invalid"}</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">🐳</span>
            Docker Containers
          </span>
          <span className="text-blue-400">🔵 {containerCount} Running</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">🗄️</span>
            PostgreSQL
          </span>
          <span className="text-green-400">🟢 Connected</span>
        </div>

        <div className="flex items-center justify-between p-3 bg-gray-700/30 rounded-lg">
          <span className="flex items-center">
            <span className="mr-2">⚡</span>
            Redis Cache
          </span>
          <span className="text-green-400">🟢 94.2% Hit Rate</span>
        </div>

        <div className="p-3 bg-gray-700/30 rounded-lg">
          <div className="flex justify-between items-center mb-2">
            <span className="text-sm font-semibold">Infrastructure</span>
            <span className="text-xs text-gray-400">Uptime: {formatUptime(uptime)}</span>
          </div>
          <div className="text-xs text-gray-400 space-y-1">
            <p>• AWS ECS with auto-scaling</p>
            <p>• Terraform-managed infrastructure</p>
            <p>• GitHub Actions CI/CD pipeline</p>
            <p>• Grafana monitoring & alerting</p>
          </div>
        </div>
      </div>
    </div>
  )
}
