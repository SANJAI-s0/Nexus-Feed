const featureStore = require('./featureStore');
const rankingEngine = require('./rankingEngine');
const Interaction = require('../models/Interaction');
const Video = require('../models/Video');
const User = require('../models/User');

/**
 * Real-Time Stream Processor
 * Processes live user interaction events and updates feature store
 * Also triggers periodic DB sync for persistence
 */

class StreamProcessor {
  constructor() {
    this.pendingUpdates = new Map(); // videoId -> pending metrics
    this.eqsUpdateInterval = setInterval(() => this._syncEQSToDatabase(), 30000); // every 30s
    this.metricsFlushInterval = setInterval(() => this._flushMetricsToDB(), 60000); // every 60s
    this.io = null;
  }

  setSocketIO(io) {
    this.io = io;
  }

  /**
   * Main event processor - called for every user interaction
   */
  async processEvent(event) {
    const { userId, videoId, type, watchData, context, sessionId } = event;

    // 1. Update in-memory feature store immediately (ultra-low latency)
    const liveFeatures = featureStore.updateVideoEngagement(videoId, type, watchData?.watchedSeconds);

    // 2. Update user interest drift
    if (event.videoCategory) {
      const drift = this._computeInterestDrift(type, watchData);
      featureStore.updateUserInterestDrift(userId, event.videoCategory, drift);
    }

    // 3. Update user cognitive state
    this._updateCognitiveState(userId, event);

    // 4. Queue for DB persistence
    this._queueMetricsUpdate(videoId, type, watchData);

    // 5. Emit real-time updates via WebSocket
    if (this.io) {
      this.io.emit('engagement_update', {
        videoId,
        engagementVelocity: liveFeatures.engagementVelocity,
        liveViews: liveFeatures.views,
        liveLikes: liveFeatures.likes,
      });
    }

    // 6. Save interaction to DB (async, non-blocking)
    this._saveInteractionAsync({ userId, videoId, type, watchData, context, sessionId });

    return liveFeatures;
  }

  /**
   * Compute interest drift based on interaction quality
   */
  _computeInterestDrift(eventType, watchData = {}) {
    const driftMap = {
      'like': 0.15,
      'share': 0.20,
      'replay': 0.18,
      'comment': 0.12,
      'view': 0.02,
      'skip': -0.10,
      'scroll_past': -0.05,
    };

    let drift = driftMap[eventType] || 0;

    // Amplify drift based on watch depth
    if (watchData.watchDepth) {
      drift *= (0.5 + watchData.watchDepth);
    }

    return parseFloat(drift.toFixed(4));
  }

  /**
   * Update user cognitive state based on behavioral signals
   */
  _updateCognitiveState(userId, event) {
    const state = featureStore.getUserState(userId) || {};

    const updates = {
      lastEventTime: Date.now(),
      sessionDuration: event.context?.sessionDuration || 0,
    };

    // Estimate mood from behavior
    if (event.type === 'skip' || event.type === 'scroll_past') {
      updates.skipStreak = (state.skipStreak || 0) + 1;
      if (updates.skipStreak > 5) {
        updates.moodEstimate = 'bored';
      }
    } else if (event.type === 'replay' || event.type === 'like') {
      updates.skipStreak = 0;
      updates.moodEstimate = 'focused';
    } else {
      updates.skipStreak = Math.max((state.skipStreak || 0) - 1, 0);
      updates.moodEstimate = updates.skipStreak > 3 ? 'bored' : 'relaxed';
    }

    featureStore.updateUserState(userId, updates);
  }

  /**
   * Queue metric updates for batch DB flush
   */
  _queueMetricsUpdate(videoId, eventType, watchData = {}) {
    if (!this.pendingUpdates.has(videoId)) {
      this.pendingUpdates.set(videoId, {
        views: 0, likes: 0, shares: 0, skips: 0,
        totalWatchTime: 0, completions: 0,
      });
    }

    const pending = this.pendingUpdates.get(videoId);

    switch (eventType) {
      case 'view': pending.views++; break;
      case 'like': pending.likes++; break;
      case 'share': pending.shares++; break;
      case 'skip': pending.skips++; break;
      case 'replay': pending.replays = (pending.replays || 0) + 1; break;
    }

    if (watchData?.watchedSeconds) {
      pending.totalWatchTime += watchData.watchedSeconds;
    }

    if (watchData?.watchDepth >= 0.9) {
      pending.completions++;
    }
  }

  /**
   * Flush queued metrics to MongoDB (batch writes for efficiency)
   */
  async _flushMetricsToDB() {
    if (this.pendingUpdates.size === 0) return;

    const updates = Array.from(this.pendingUpdates.entries());
    this.pendingUpdates.clear();

    const bulkOps = updates.map(([videoId, metrics]) => ({
      updateOne: {
        filter: { _id: videoId },
        update: {
          $inc: {
            'engagementMetrics.views': metrics.views,
            'engagementMetrics.likes': metrics.likes,
            'engagementMetrics.shares': metrics.shares,
          }
        }
      }
    }));

    try {
      if (bulkOps.length > 0) {
        await Video.bulkWrite(bulkOps);
        console.log(`✅ Flushed metrics for ${bulkOps.length} videos`);
      }
    } catch (err) {
      console.error('Metrics flush error:', err.message);
    }
  }

  /**
   * Sync EQS scores to database
   */
  async _syncEQSToDatabase() {
    const videoIds = Array.from(featureStore.videoFeatures.keys());
    for (const videoId of videoIds.slice(0, 50)) { // process max 50 per cycle
      await rankingEngine.updateVideoEQS(videoId);
    }
  }

  /**
   * Async interaction save (fire and forget)
   */
  async _saveInteractionAsync(data) {
    try {
      await Interaction.create(data);
    } catch (err) {
      // Silent fail - don't block user experience
    }
  }

  destroy() {
    clearInterval(this.eqsUpdateInterval);
    clearInterval(this.metricsFlushInterval);
  }
}

const streamProcessor = new StreamProcessor();
module.exports = streamProcessor;
