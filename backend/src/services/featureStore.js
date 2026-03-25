/**
 * In-Memory Feature Store
 * Simulates Redis for ultra-fast feature access
 * Stores real-time computed features for videos and users
 */

class FeatureStore {
  constructor() {
    this.videoFeatures = new Map();   // videoId -> features
    this.userFeatures = new Map();    // userId -> user state
    this.engagementStreams = new Map(); // videoId -> recent events
    this.TTL = 300000; // 5 minutes TTL
    this.cleanupInterval = setInterval(() => this.cleanup(), 60000);
  }

  // ---- VIDEO FEATURES ----
  setVideoFeatures(videoId, features) {
    this.videoFeatures.set(videoId, {
      ...features,
      _updatedAt: Date.now()
    });
  }

  getVideoFeatures(videoId) {
    const entry = this.videoFeatures.get(videoId);
    if (!entry) return null;
    if (Date.now() - entry._updatedAt > this.TTL) {
      this.videoFeatures.delete(videoId);
      return null;
    }
    return entry;
  }

  updateVideoEngagement(videoId, eventType, value = 1) {
    const features = this.videoFeatures.get(videoId) || {
      views: 0, likes: 0, shares: 0, skips: 0,
      totalWatchTime: 0, completions: 0,
      engagementVelocity: 0, recentEvents: [],
      _updatedAt: Date.now()
    };

    const now = Date.now();

    switch (eventType) {
      case 'view': features.views++; break;
      case 'like': features.likes++; break;
      case 'share': features.shares++; break;
      case 'skip': features.skips++; break;
      case 'watchTime': features.totalWatchTime += value; break;
      case 'completion': features.completions++; break;
    }

    // Track recent events for velocity calculation
    if (!features.recentEvents) features.recentEvents = [];
    features.recentEvents.push({ type: eventType, ts: now });

    // Keep only last 5 minutes of events
    const cutoff = now - 300000;
    features.recentEvents = features.recentEvents.filter(e => e.ts > cutoff);

    // Calculate engagement velocity (events per minute)
    features.engagementVelocity = (features.recentEvents.length / 5).toFixed(2);
    features._updatedAt = now;

    this.videoFeatures.set(videoId, features);
    return features;
  }

  // ---- USER FEATURES ----
  setUserState(userId, state) {
    this.userFeatures.set(userId, {
      ...state,
      _updatedAt: Date.now()
    });
  }

  getUserState(userId) {
    return this.userFeatures.get(userId) || null;
  }

  updateUserState(userId, updates) {
    const current = this.userFeatures.get(userId) || {};
    const updated = { ...current, ...updates, _updatedAt: Date.now() };
    this.userFeatures.set(userId, updated);
    return updated;
  }

  // ---- INTEREST DRIFT TRACKING ----
  updateUserInterestDrift(userId, category, delta) {
    const state = this.getUserState(userId) || { interests: {} };
    if (!state.interests) state.interests = {};

    state.interests[category] = (state.interests[category] || 0) + delta;

    // Normalize interests (decay old ones)
    const decay = 0.95;
    Object.keys(state.interests).forEach(cat => {
      if (cat !== category) {
        state.interests[cat] *= decay;
      }
    });

    this.setUserState(userId, state);
  }

  // ---- STATS ----
  getStats() {
    return {
      videosTracked: this.videoFeatures.size,
      usersTracked: this.userFeatures.size,
      memoryUsageMB: (process.memoryUsage().heapUsed / 1024 / 1024).toFixed(2)
    };
  }

  // ---- CLEANUP expired entries ----
  cleanup() {
    const now = Date.now();
    for (const [key, val] of this.videoFeatures.entries()) {
      if (now - val._updatedAt > this.TTL) this.videoFeatures.delete(key);
    }
    for (const [key, val] of this.userFeatures.entries()) {
      if (now - val._updatedAt > this.TTL * 2) this.userFeatures.delete(key);
    }
  }

  destroy() {
    clearInterval(this.cleanupInterval);
  }
}

// Singleton instance
const featureStore = new FeatureStore();
module.exports = featureStore;
