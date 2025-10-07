-- VortexPlay Database Schema
-- PostgreSQL initialization script

-- Create database if not exists
CREATE DATABASE IF NOT EXISTS vortexplay;

-- Use the database
\c vortexplay;

-- Create videos table
CREATE TABLE IF NOT EXISTS videos (
    id SERIAL PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    url TEXT NOT NULL,
    s3_key VARCHAR(500),
    engagement DECIMAL(5,2) DEFAULT 0,
    status VARCHAR(50) DEFAULT 'processing',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    duration INTEGER DEFAULT 0,
    metadata JSONB
);

-- Create analytics table
CREATE TABLE IF NOT EXISTS analytics (
    id SERIAL PRIMARY KEY,
    total_views INTEGER DEFAULT 0,
    avg_completion_rate DECIMAL(5,2) DEFAULT 0,
    peak_concurrent_users INTEGER DEFAULT 0,
    bandwidth_usage DECIMAL(10,2) DEFAULT 0,
    error_rate DECIMAL(5,2) DEFAULT 0,
    cache_hit_rate DECIMAL(5,2) DEFAULT 0,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create user_sessions table
CREATE TABLE IF NOT EXISTS user_sessions (
    id SERIAL PRIMARY KEY,
    user_id VARCHAR(255) NOT NULL,
    session_id VARCHAR(255) UNIQUE NOT NULL,
    start_time TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_activity TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    videos_watched JSONB DEFAULT '[]'::jsonb
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_videos_status ON videos(status);
CREATE INDEX IF NOT EXISTS idx_videos_created_at ON videos(created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_timestamp ON analytics(timestamp);
CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_session_id ON user_sessions(session_id);

-- Insert sample data
INSERT INTO videos (title, url, s3_key, engagement, status, duration, metadata) VALUES
('Ocean Documentary', 'https://vjs.zencdn.net/v/oceans.mp4', 'videos/ocean_doc.mp4', 75.5, 'ready', 3600, 
 '{"resolution":"1920x1080","bitrate":5000,"codec":"H.264","fileSize":45000000}'),
('Sample Video 1', 'https://sample-videos.com/zip/10/mp4/SampleVideo_1280x720_1mb.mp4', 'videos/sample1.mp4', 68.2, 'ready', 1800,
 '{"resolution":"1280x720","bitrate":2000,"codec":"H.264","fileSize":1000000}'),
('Sample Video 2', 'https://sample-videos.com/zip/10/mp4/SampleVideo_1280x720_2mb.mp4', 'videos/sample2.mp4', 82.1, 'ready', 2400,
 '{"resolution":"1280x720","bitrate":3000,"codec":"H.264","fileSize":2000000}');

-- Insert sample analytics data
INSERT INTO analytics (total_views, avg_completion_rate, peak_concurrent_users, bandwidth_usage, error_rate, cache_hit_rate) VALUES
(15420, 68.5, 847, 2.4, 0.8, 94.2),
(16250, 71.2, 923, 2.6, 0.7, 95.1),
(14890, 66.8, 789, 2.2, 0.9, 93.8);

-- Insert sample user sessions
INSERT INTO user_sessions (user_id, session_id, videos_watched) VALUES
('user_123', 'session_001', '["video_1", "video_2"]'::jsonb),
('user_456', 'session_002', '["video_1"]'::jsonb),
('user_789', 'session_003', '["video_2", "video_3"]'::jsonb);

-- Create a view for dashboard metrics
CREATE OR REPLACE VIEW dashboard_metrics AS
SELECT 
    COUNT(DISTINCT v.id) as total_videos,
    AVG(v.engagement) as avg_engagement,
    COUNT(DISTINCT us.user_id) as active_users,
    COUNT(DISTINCT us.session_id) as total_sessions,
    AVG(a.avg_completion_rate) as avg_completion_rate,
    AVG(a.error_rate) as avg_error_rate,
    AVG(a.cache_hit_rate) as avg_cache_hit_rate
FROM videos v
CROSS JOIN analytics a
CROSS JOIN user_sessions us
WHERE v.status = 'ready';

-- Grant permissions
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO vortex;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO vortex;
GRANT USAGE ON SCHEMA public TO vortex;
