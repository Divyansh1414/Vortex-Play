"use client"

import React, { useState, useEffect } from "react"
import { initializeApp } from "firebase/app"
import { getAuth, signInWithCustomToken, signInAnonymously } from "firebase/auth"
import { getFirestore, doc, setDoc, addDoc, collection, onSnapshot } from "firebase/firestore"
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from "recharts"

// Main App component
const App = () => {
  // Firebase State
  const [db, setDb] = useState(null)
  const [auth, setAuth] = useState(null)
  const [userId, setUserId] = useState(null)
  const [isAuthReady, setIsAuthReady] = useState(false)

  // App State
  const [videoUrl, setVideoUrl] = useState("https://vjs.zencdn.net/v/oceans.mp4")
  const [videoTitle, setVideoTitle] = useState("Sample Video")
  const [engagement, setEngagement] = useState(0)
  const [isIngesting, setIsIngesting] = useState(false)
  const [newUrl, setNewUrl] = useState("")
  const [message, setMessage] = useState("")
  const [videoList, setVideoList] = useState([])
  const [chartData, setChartData] = useState([])

  // Use a ref to access the video element directly.
  const videoRef = React.useRef(null)

  // Initialize Firebase and authenticate user
  useEffect(() => {
    // Check if the required global variables are defined
    const firebaseConfig = typeof __firebase_config !== "undefined" ? JSON.parse(__firebase_config) : null
    const initialAuthToken = typeof __initial_auth_token !== "undefined" ? __initial_auth_token : null

    if (firebaseConfig) {
      try {
        const app = initializeApp(firebaseConfig)
        const firestore = getFirestore(app)
        const authInstance = getAuth(app)

        setDb(firestore)
        setAuth(authInstance)

        // Sign in the user. We prefer the custom token, but fall back to anonymous if not available.
        ;(async () => {
          try {
            if (initialAuthToken) {
              await signInWithCustomToken(authInstance, initialAuthToken)
            } else {
              await signInAnonymously(authInstance)
            }
          } catch (error) {
            console.error("Firebase authentication failed:", error)
            setMessage("Authentication failed. Check the console for details.")
          } finally {
            // Listen for auth state changes to get the userId and signal readiness
            const unsubscribe = authInstance.onAuthStateChanged((user) => {
              if (user) {
                setUserId(user.uid)
                setIsAuthReady(true)
              } else {
                setUserId(null)
                setIsAuthReady(false)
              }
            })

            return () => unsubscribe() // Cleanup listener on unmount
          }
        })()
      } catch (error) {
        console.error("Firebase initialization failed:", error)
        setMessage("Failed to initialize Firebase. Check the console for details.")
      }
    } else {
      console.error("Firebase config is not available. Running in non-persistent mode.")
      setIsAuthReady(true)
    }
  }, [])

  // Subscribe to the video list from Firestore for the current user
  useEffect(() => {
    if (!isAuthReady || !db || !userId) return

    // Path to the user's private video collection
    const videoCollectionRef = collection(
      db,
      "artifacts",
      typeof __app_id !== "undefined" ? __app_id : "default-app-id",
      "users",
      userId,
      "videos",
    )

    // Set up a real-time listener
    const unsubscribe = onSnapshot(
      videoCollectionRef,
      (snapshot) => {
        const videos = snapshot.docs.map((doc) => ({
          id: doc.id,
          ...doc.data(),
        }))
        setVideoList(videos)
      },
      (error) => {
        console.error("Error fetching videos:", error)
        setMessage("Failed to load videos. Please try again.")
      },
    )

    // Clean up the listener when the component unmounts or dependencies change
    return () => unsubscribe()
  }, [db, userId, isAuthReady])

  // Handle ingestion of a new video with Firestore
  const handleIngest = async () => {
    if (!newUrl.startsWith("http")) {
      setMessage("Please enter a valid video URL.")
      return
    }

    if (!isAuthReady || !db || !userId) {
      setMessage("Not authenticated. Please wait a moment.")
      return
    }

    setIsIngesting(true)
    setMessage("Ingesting video... this might take a moment!")

    try {
      // Simulate backend ingest process and add a new document to Firestore
      const newVideoDoc = {
        title: `Video ${videoList.length + 1}`,
        url: newUrl,
        engagement: 0,
        createdAt: new Date(),
        chartData: JSON.stringify([{ name: "Start", value: 0 }]), // Store as JSON string
      }

      const docRef = await addDoc(
        collection(
          db,
          "artifacts",
          typeof __app_id !== "undefined" ? __app_id : "default-app-id",
          "users",
          userId,
          "videos",
        ),
        newVideoDoc,
      )

      setVideoUrl(newUrl)
      setVideoTitle(newVideoDoc.title)
      setEngagement(0)
      setChartData([{ name: "Start", value: 0 }])
      setMessage("Ingestion complete! Enjoy the video.")
      setNewUrl("")
    } catch (e) {
      console.error("Error adding document: ", e)
      setMessage("Failed to ingest video. Please try again.")
    } finally {
      setIsIngesting(false)
    }
  }

  // Handles updates from the video player to track engagement
  const handleTimeUpdate = async (e) => {
    if (!db || !userId) return
    const video = e.target
    const currentEngagement = (video.currentTime / video.duration) * 100

    // Only update state and Firestore if engagement has increased
    if (currentEngagement > engagement) {
      setEngagement(currentEngagement)

      const updatedChartData = [
        ...chartData,
        {
          name: `${((video.currentTime / video.duration) * 100).toFixed(0)}%`,
          value: currentEngagement,
        },
      ]
      setChartData(updatedChartData)

      // Find the currently playing video in the list
      const currentVideo = videoList.find((v) => v.url === videoUrl)
      if (currentVideo) {
        const videoDocRef = doc(
          db,
          "artifacts",
          typeof __app_id !== "undefined" ? __app_id : "default-app-id",
          "users",
          userId,
          "videos",
          currentVideo.id,
        )

        // Update the document in Firestore
        try {
          await setDoc(
            videoDocRef,
            {
              engagement: currentEngagement,
              chartData: JSON.stringify(updatedChartData),
            },
            { merge: true },
          )
        } catch (e) {
          console.error("Error updating document: ", e)
        }
      }
    }
  }

  // Handles when a user selects a video from their list
  const handleSelectVideo = async (video) => {
    setVideoUrl(video.url)
    setVideoTitle(video.title)
    setEngagement(video.engagement)
    try {
      // The chart data is stored as a JSON string, so we need to parse it
      const parsedData = video.chartData ? JSON.parse(video.chartData) : [{ name: "Start", value: 0 }]
      setChartData(parsedData)
    } catch (error) {
      console.error("Failed to parse chart data:", error)
      setChartData([{ name: "Start", value: 0 }])
    }
    setMessage(`Now playing: ${video.title}`)
  }

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 font-sans flex flex-col items-center p-8">
      {/* Header and Title Section */}
      <div className="text-center mb-8 w-full">
        <h1 className="text-5xl font-extrabold text-blue-400 mb-2">VortexPlay</h1>
        <p className="text-gray-400 text-lg">Your Scalable Video-On-Demand Platform</p>
        <div className="mt-4 text-sm text-gray-500">
          User ID: <span className="text-gray-400 font-mono break-all">{userId || "Not Authenticated"}</span>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="w-full max-w-6xl bg-gray-800 rounded-3xl shadow-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-3 gap-6 p-6">
        {/* Left Column: Video Player */}
        <div className="lg:col-span-2">
          {/* Video Player Section */}
          <div className="relative aspect-video bg-black rounded-t-2xl overflow-hidden">
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              onTimeUpdate={handleTimeUpdate}
              className="w-full h-full object-contain"
            >
              Your browser does not support the video tag.
            </video>
          </div>
          <p className="text-xl font-bold mt-4 text-blue-300 text-center">{videoTitle}</p>

          {/* Video Ingestion Tool */}
          <div className="mt-6 p-6 bg-gray-700 rounded-2xl shadow-inner">
            <h3 className="text-xl font-semibold mb-4 text-gray-300">Video Ingestion</h3>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
              <input
                type="text"
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="Enter new video URL..."
                className="flex-1 p-3 rounded-lg bg-gray-600 text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500"
                disabled={isIngesting || !isAuthReady}
              />
              <button
                onClick={handleIngest}
                className="px-6 py-3 rounded-lg bg-blue-600 text-white font-bold transition-transform transform hover:scale-105 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-500 disabled:cursor-not-allowed"
                disabled={isIngesting || !isAuthReady}
              >
                {isIngesting ? "Ingesting..." : "Ingest Video"}
              </button>
            </div>
            {message && <p className="mt-2 text-sm text-center sm:text-left text-gray-300">{message}</p>}
          </div>
        </div>

        {/* Right Column: Analytics & Video List */}
        <div className="lg:col-span-1 flex flex-col space-y-6">
          {/* Analytics Dashboard */}
          <div className="p-6 bg-gray-700 rounded-2xl shadow-inner flex-1">
            <h2 className="text-2xl font-bold mb-4 text-blue-400">Live Analytics</h2>
            <div className="h-64 mb-4">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#4B5563" />
                  <XAxis dataKey="name" stroke="#D1D5DB" />
                  <YAxis type="number" domain={[0, 100]} stroke="#D1D5DB" />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#1F2937", border: "1px solid #4B5563" }}
                    labelStyle={{ color: "#E5E7EB" }}
                    itemStyle={{ color: "#93C5FD" }}
                    formatter={(value) => `${value.toFixed(1)}%`}
                  />
                  <Legend />
                  <Line type="monotone" dataKey="value" stroke="#38B2AC" activeDot={{ r: 8 }} name="Completion %" />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-between items-center text-lg mt-4">
              <span className="text-gray-400">Current Completion:</span>
              <span className="font-extrabold text-blue-300 text-2xl">{engagement.toFixed(1)}%</span>
            </div>
          </div>

          {/* Video List */}
          <div className="p-6 bg-gray-700 rounded-2xl shadow-inner flex-1">
            <h3 className="text-2xl font-bold mb-4 text-blue-400">My Video Library</h3>
            <p className="text-gray-400 text-sm mb-4">Click a video to play and see its analytics.</p>
            <ul className="space-y-3 max-h-64 overflow-y-auto">
              {videoList.length > 0 ? (
                videoList.map((video) => (
                  <li
                    key={video.id}
                    onClick={() => handleSelectVideo(video)}
                    className="p-4 bg-gray-600 rounded-xl cursor-pointer hover:bg-gray-500 transition-colors duration-200"
                  >
                    <div className="flex justify-between items-center">
                      <span className="font-semibold">{video.title}</span>
                      <span className="text-sm text-gray-300">{video.engagement.toFixed(1)}%</span>
                    </div>
                  </li>
                ))
              ) : (
                <li className="p-4 text-gray-400 text-center">Your library is empty. Ingest a video to begin!</li>
              )}
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}

export default App
