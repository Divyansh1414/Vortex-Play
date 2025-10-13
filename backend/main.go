package main

import (
	"encoding/json"
	"fmt"
	"log"
	"math"
	"net/http"
	"os"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

// ==========================
// Data models
// ==========================
type Video struct {
	ID         uint      `json:"id" gorm:"primaryKey"`
	Title      string    `json:"title"`
	URL        string    `json:"url"`
	S3Key      string    `json:"s3_key"`
	Engagement float64   `json:"engagement"`
	Status     string    `json:"status"`
	CreatedAt  time.Time `json:"created_at"`
	Duration   int       `json:"duration"`
	Metadata   string    `json:"metadata"` // JSON string
}

type Analytics struct {
	ID                  uint      `json:"id" gorm:"primaryKey"`
	TotalViews          int       `json:"total_views"`
	AvgCompletionRate   float64   `json:"avg_completion_rate"`
	PeakConcurrentUsers int       `json:"peak_concurrent_users"`
	BandwidthUsage      float64   `json:"bandwidth_usage"`
	ErrorRate           float64   `json:"error_rate"`
	CacheHitRate        float64   `json:"cache_hit_rate"`
	Timestamp           time.Time `json:"timestamp"`
}

type UserSession struct {
	ID            uint      `json:"id" gorm:"primaryKey"`
	UserID        string    `json:"user_id"`
	SessionID     string    `json:"session_id"`
	StartTime     time.Time `json:"start_time"`
	LastActivity  time.Time `json:"last_activity"`
	VideosWatched string    `json:"videos_watched"` // JSON array
}

// Per-video live counters in Postgres (no Redis)
type VideoMetric struct {
	VideoID         string `gorm:"primaryKey"`
	TotalViews      int64
	CurrentViewers  int64
	PeakConcurrent  int64
	SumCompletion   float64 // sum of final completion % per completed view
	CountCompletion int64   // number of completed views used in average
	UpdatedAt       time.Time
}

// Per-(video, session) row to dedupe views and track best completion
type ViewerSession struct {
	VideoID       string `gorm:"primaryKey"`
	SessionID     string `gorm:"primaryKey"`
	IsPlaying     bool
	MaxCompletion float64
	FirstSeen     time.Time
	LastSeen      time.Time
}

// JWT claims
type Claims struct {
	UserID string `json:"user_id"`
	Email  string `json:"email"`
	Role   string `json:"role"`
	jwt.RegisteredClaims
}

// ==========================
// Public metrics payloads
// ==========================
type Event struct {
	VideoID    string  `json:"videoId"`
	SessionID  string  `json:"sessionId"`  // NEW: for per-session dedupe
	Type       string  `json:"type"`       // play | pause | ended | progress
	Completion float64 `json:"completion"` // 0..100, optional
}

type Summary struct {
	TotalViews     int64   `json:"totalViews"`
	AvgCompletion  float64 `json:"avgCompletion"`
	PeakConcurrent int64   `json:"peakConcurrent"`
	CurrentViewers int64   `json:"currentViewers"`
}

var db *gorm.DB

// ==========================
// Boot
// ==========================
func main() {
	initDB()

	r := gin.Default()
	r.Use(corsMiddleware())

	// ---- Public, backend-powered metrics endpoints (NO auth) ----
	r.POST("/events", eventsHandler)             // play/pause/ended/progress
	r.GET("/videos/:id/summary", summaryHandler) // metrics snapshot

	// ---- Everything under /api keeps your JWT auth ----
	api := r.Group("/api")
	api.Use(authMiddleware())
	{
		api.GET("/videos", getVideos)
		api.POST("/videos/ingest", ingestVideo)
		api.PUT("/videos/:id/engagement", updateEngagement)
		api.GET("/analytics", getAnalytics)
		api.POST("/sessions", createSession)
		api.PUT("/sessions/:id", updateSession)
	}

	// Health
	r.GET("/health", func(c *gin.Context) {
		c.JSON(200, gin.H{"status": "healthy", "service": "vortexplay-backend"})
	})

	log.Println("Starting VortexPlay backend server on :8080")
	log.Fatal(r.Run(":8080"))
}

func initDB() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "host=localhost user=vortex password=password dbname=vortexplay port=5432 sslmode=disable"
	}
	var err error
	db, err = gorm.Open(postgres.Open(dsn), &gorm.Config{})
	if err != nil {
		log.Fatal("Failed to connect to database:", err)
	}
	if err := db.AutoMigrate(&Video{}, &Analytics{}, &UserSession{}, &VideoMetric{}, &ViewerSession{}); err != nil {
		log.Fatal("AutoMigrate failed:", err)
	}
	log.Println("Database ready")
}

// ==========================
// Middleware
// ==========================
func corsMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", "*")
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Origin, Content-Type, Accept, Authorization")
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

func authMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" || len(authHeader) < 8 {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization header required"})
			c.Abort()
			return
		}
		tokenString := authHeader[7:] // "Bearer ..."

		secret := os.Getenv("JWT_SECRET")
		if secret == "" {
			secret = "dev_only_secret_change_me"
		}
		token, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(token *jwt.Token) (interface{}, error) {
			return []byte(secret), nil
		})
		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token"})
			c.Abort()
			return
		}
		if claims, ok := token.Claims.(*Claims); ok {
			c.Set("user_id", claims.UserID)
			c.Set("user_email", claims.Email)
			c.Set("user_role", claims.Role)
		}
		c.Next()
	}
}

// ==========================
// Existing API (no Redis)
// ==========================
func getVideos(c *gin.Context) {
	var vids []Video
	if err := db.Find(&vids).Error; err != nil {
		c.JSON(500, gin.H{"error": "Failed to fetch videos"})
		return
	}
	c.JSON(200, vids)
}

func ingestVideo(c *gin.Context) {
	var req struct {
		URL string `json:"url"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.URL == "" {
		c.JSON(400, gin.H{"error": "Invalid request"})
		return
	}

	// Simulate ingest pipeline latency
	time.Sleep(1 * time.Second)

	video := Video{
		Title:      fmt.Sprintf("Video %d", time.Now().Unix()),
		URL:        req.URL,
		S3Key:      fmt.Sprintf("videos/%d.mp4", time.Now().Unix()),
		Engagement: 0,
		Status:     "ready",
		CreatedAt:  time.Now(),
		Duration:   3600,
		Metadata:   `{"resolution":"1920x1080","bitrate":5000,"codec":"H.264"}`,
	}
	if err := db.Create(&video).Error; err != nil {
		c.JSON(500, gin.H{"error": "Failed to create video"})
		return
	}
	c.JSON(200, video)
}

func updateEngagement(c *gin.Context) {
	videoID := c.Param("id")
	var req struct {
		Engagement float64 `json:"engagement"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "Invalid request"})
		return
	}
	if err := db.Model(&Video{}).Where("id = ?", videoID).Update("engagement", req.Engagement).Error; err != nil {
		c.JSON(500, gin.H{"error": "Failed to update engagement"})
		return
	}
	_ = db.Create(&Analytics{
		TotalViews:          0,
		AvgCompletionRate:   math.Round(req.Engagement*10) / 10,
		PeakConcurrentUsers: 0,
		BandwidthUsage:      0,
		ErrorRate:           0,
		CacheHitRate:        0,
		Timestamp:           time.Now(),
	}).Error
	c.JSON(200, gin.H{"message": "Engagement updated successfully"})
}

func getAnalytics(c *gin.Context) {
	var a Analytics
	if err := db.Order("timestamp DESC").First(&a).Error; err != nil {
		a = Analytics{
			TotalViews:          0,
			AvgCompletionRate:   0,
			PeakConcurrentUsers: 0,
			BandwidthUsage:      0,
			ErrorRate:           0,
			CacheHitRate:        0,
			Timestamp:           time.Now(),
		}
	}
	c.JSON(200, a)
}

func createSession(c *gin.Context) {
	userID := c.GetString("user_id")
	s := UserSession{
		UserID:        userID,
		SessionID:     fmt.Sprintf("session_%d", time.Now().Unix()),
		StartTime:     time.Now(),
		LastActivity:  time.Now(),
		VideosWatched: "[]",
	}
	if err := db.Create(&s).Error; err != nil {
		c.JSON(500, gin.H{"error": "Failed to create session"})
		return
	}
	c.JSON(200, s)
}

func updateSession(c *gin.Context) {
	sessionID := c.Param("id")
	var req struct {
		VideosWatched []string `json:"videos_watched"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(400, gin.H{"error": "Invalid request"})
		return
	}
	videosJSON, _ := json.Marshal(req.VideosWatched)
	if err := db.Model(&UserSession{}).Where("session_id = ?", sessionID).Updates(map[string]interface{}{
		"last_activity":  time.Now(),
		"videos_watched": string(videosJSON),
	}).Error; err != nil {
		c.JSON(500, gin.H{"error": "Failed to update session"})
		return
	}
	c.JSON(200, gin.H{"message": "Session updated successfully"})
}

// ==========================
// Real-time metrics (Postgres)
// ==========================
func eventsHandler(c *gin.Context) {
	var e Event
	if err := c.ShouldBindJSON(&e); err != nil || e.VideoID == "" || e.SessionID == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "bad event"})
		return
	}

	const viewWindow = 30 * time.Minute
	now := time.Now()

	err := db.Transaction(func(tx *gorm.DB) error {
		// Lock per-video metrics row
		var m VideoMetric
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			FirstOrCreate(&m, VideoMetric{VideoID: e.VideoID}).Error; err != nil {
			return err
		}

		// Lock this viewer session for the video
		var s ViewerSession
		if err := tx.Clauses(clause.Locking{Strength: "UPDATE"}).
			FirstOrCreate(&s, ViewerSession{VideoID: e.VideoID, SessionID: e.SessionID}).Error; err != nil {
			return err
		}
		if s.FirstSeen.IsZero() {
			s.FirstSeen = now
		}

		switch e.Type {
		case "play":
			// Count a view only if this session hasn't played within the window
			if s.LastSeen.IsZero() || now.Sub(s.LastSeen) > viewWindow {
				m.TotalViews++
				s.MaxCompletion = 0 // reset for this new view window
			}
			// Only bump current viewers when transitioning to playing
			if !s.IsPlaying {
				m.CurrentViewers++
				if m.CurrentViewers > m.PeakConcurrent {
					m.PeakConcurrent = m.CurrentViewers
				}
				s.IsPlaying = true
			}
			s.LastSeen = now

		case "pause":
			if s.IsPlaying {
				if m.CurrentViewers > 0 {
					m.CurrentViewers--
				}
				s.IsPlaying = false
			}
			s.LastSeen = now

		case "progress":
			// Track best completion for this view, but don't change counters
			if e.Completion > s.MaxCompletion {
				s.MaxCompletion = e.Completion
			}
			s.LastSeen = now

		case "ended":
			// Close out a playing viewer
			if s.IsPlaying && m.CurrentViewers > 0 {
				m.CurrentViewers--
			}
			s.IsPlaying = false
			s.LastSeen = now

			// Use the best completion for this view once
			if e.Completion > s.MaxCompletion {
				s.MaxCompletion = e.Completion
			}
			if s.MaxCompletion > 0 {
				m.SumCompletion += s.MaxCompletion
				m.CountCompletion++
			}

		default:
			return fmt.Errorf("unknown event type")
		}

		m.UpdatedAt = now
		if err := tx.Save(&m).Error; err != nil {
			return err
		}
		return tx.Save(&s).Error
	})

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func summaryHandler(c *gin.Context) {
	id := c.Param("id")
	var m VideoMetric
	if err := db.FirstOrCreate(&m, VideoMetric{VideoID: id}).Error; err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "db error"})
		return
	}

	avg := 0.0
	if m.CountCompletion > 0 {
		avg = m.SumCompletion / float64(m.CountCompletion)
	}
	// clamp + round to 1 decimal
	if avg < 0 {
		avg = 0
	}
	if avg > 100 {
		avg = 100
	}
	avg = math.Round(avg*10) / 10

	c.JSON(http.StatusOK, Summary{
		TotalViews:     m.TotalViews,
		AvgCompletion:  avg,
		PeakConcurrent: m.PeakConcurrent,
		CurrentViewers: m.CurrentViewers,
	})
}
