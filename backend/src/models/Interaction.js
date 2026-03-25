const mongoose = require('mongoose');

const interactionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  video: { type: mongoose.Schema.Types.ObjectId, ref: 'Video', required: true },
  sessionId: { type: String, required: true },

  // Interaction type
  type: {
    type: String,
    enum: ['view', 'like', 'unlike', 'share', 'comment', 'skip', 'replay', 'pause', 'scroll_past'],
    required: true,
  },

  // Watch depth data
  watchData: {
    watchedSeconds: { type: Number, default: 0 },
    watchDepth: { type: Number, default: 0 }, // 0-1 percentage watched
    pauseCount: { type: Number, default: 0 },
    replayCount: { type: Number, default: 0 },
  },

  // Context
  context: {
    feedPosition: { type: Number, default: 0 },
    timeOfDay: { type: Number, default: 12 }, // hour 0-23
    deviceType: { type: String, default: 'mobile' },
    sessionDuration: { type: Number, default: 0 }, // seconds into session
  },

  timestamp: { type: Date, default: Date.now },
});

// TTL index - interactions expire after 90 days
interactionSchema.index({ timestamp: 1 }, { expireAfterSeconds: 7776000 });
interactionSchema.index({ user: 1, video: 1 });
interactionSchema.index({ video: 1, timestamp: -1 });

module.exports = mongoose.model('Interaction', interactionSchema);