const mongoose = require('mongoose');

const videoSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  url: { type: String, required: true },
  thumbnail: { type: String, default: '' },
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  creatorName: { type: String, required: true },

  // Content metadata
  category: { type: String, required: true },
  tags: { type: [String], default: [] },
  duration: { type: Number, required: true }, // in seconds

  // Real-time engagement features
  engagementMetrics: {
    views: { type: Number, default: 0 },
    likes: { type: Number, default: 0 },
    shares: { type: Number, default: 0 },
    comments: { type: Number, default: 0 },
    avgWatchTime: { type: Number, default: 0 },
    completionRate: { type: Number, default: 0 }, // 0-1
    skipRate: { type: Number, default: 0 },
    replayRate: { type: Number, default: 0 },
  },

  // Computed ranking features (updated in real-time)
  rankingFeatures: {
    engagementVelocity: { type: Number, default: 0 }, // interactions/minute
    engagementQualityScore: { type: Number, default: 0 }, // EQS 0-100
    recencyScore: { type: Number, default: 1 }, // decays over time
    viralScore: { type: Number, default: 0 },
    freshness: { type: Number, default: 1 },
  },

  // Content quality signals
  qualitySignals: {
    resolution: { type: String, default: '1080p' },
    hasCaption: { type: Boolean, default: false },
    audioQuality: { type: Number, default: 0.8 },
    visualAppeal: { type: Number, default: 0.8 },
  },

  isActive: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

// Index for fast candidate retrieval
videoSchema.index({ category: 1, 'rankingFeatures.engagementQualityScore': -1 });
videoSchema.index({ tags: 1 });
videoSchema.index({ createdAt: -1 });
videoSchema.index({ 'rankingFeatures.engagementVelocity': -1 });

module.exports = mongoose.model('Video', videoSchema);