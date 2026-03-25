const { generateCandidates } = require('./candidateGenerator');
const featureStore = require('./featureStore');
const { computeFinalScore, computeEQS, computeRecencyScore } = require('../utils/engagementScore');
const Video = require('../models/Video');

/**
 * Real-Time Content Ranking Engine
 * Pipeline: Candidate Generation → Feature Enrichment → Scoring → Ranking → Diversity
 */

class RankingEngine {
  constructor() {
    this.FEED_PAGE_SIZE = 20;
    this.DIVERSITY_WINDOW = 5; // prevent same category in consecutive N videos
  }

  /**
   * Main ranking pipeline
   */
  async rankFeed(userId, userProfile, options = {}) {
    const {
      page = 1,
      seenVideoIds = [],
      userPreferences = {},
    } = options;

    const startTime = Date.now();

    // 1. Build user interest map from profile
    const userInterests = this._buildInterestMap(userProfile);

    // 2. Generate candidates
    const candidates = await generateCandidates(userId, userInterests, {
      limit: 300,
      excludeIds: seenVideoIds,
    });

    // 3. Enrich candidates with live features from feature store
    const enrichedCandidates = this._enrichWithLiveFeatures(candidates);

    // 4. Score each candidate
    const scoringWeights = this._computeScoringWeights(userProfile, userPreferences);
    const scoredCandidates = enrichedCandidates.map(video => ({
      ...video,
      _rankScore: computeFinalScore(video, userInterests, scoringWeights),
    }));

    // 5. Sort by score
    scoredCandidates.sort((a, b) => b._rankScore - a._rankScore);

    // 6. Apply diversity filter
    const diversifiedFeed = this._applyDiversityFilter(scoredCandidates);

    // 7. Paginate
    const startIdx = (page - 1) * this.FEED_PAGE_SIZE;
    const paginated = diversifiedFeed.slice(startIdx, startIdx + this.FEED_PAGE_SIZE);

    const latencyMs = Date.now() - startTime;

    return {
      videos: paginated,
      meta: {
        page,
        pageSize: this.FEED_PAGE_SIZE,
        totalCandidates: candidates.length,
        latencyMs,
        scoringWeights,
        hasMore: startIdx + this.FEED_PAGE_SIZE < diversifiedFeed.length,
      }
    };
  }

  /**
   * Enrich candidates with real-time features from in-memory store
   */
  _enrichWithLiveFeatures(candidates) {
    return candidates.map(video => {
      const liveFeatures = featureStore.getVideoFeatures(video._id.toString());
      if (liveFeatures) {
        // Merge live features into video object
        return {
          ...video,
          rankingFeatures: {
            ...video.rankingFeatures,
            engagementVelocity: parseFloat(liveFeatures.engagementVelocity || 0),
            liveViews: liveFeatures.views || 0,
            liveLikes: liveFeatures.likes || 0,
          }
        };
      }
      return video;
    });
  }

  /**
   * Build interest map from user profile
   * Returns: { category: weight, tag: weight, creator_id: weight }
   */
  _buildInterestMap(userProfile) {
    const interests = {};

    if (!userProfile) return interests;

    // From stored interest vector
    const iv = userProfile.interestVector;
    if (iv) {
      if (iv.categories) {
        Object.entries(iv.categories).forEach(([cat, score]) => {
          interests[cat] = Math.min(score, 1);
        });
      }
      if (iv.tags) {
        Object.entries(iv.tags).forEach(([tag, score]) => {
          interests[tag] = Math.min(score * 0.5, 1);
        });
      }
      if (iv.creators) {
        Object.entries(iv.creators).forEach(([creator, score]) => {
          interests[`creator_${creator}`] = Math.min(score, 1);
        });
      }
    }

    // Merge with live drift from feature store
    const liveState = featureStore.getUserState(userProfile._id?.toString());
    if (liveState?.interests) {
      Object.entries(liveState.interests).forEach(([k, v]) => {
        interests[k] = Math.min((interests[k] || 0) + v * 0.3, 1);
      });
    }

    return interests;
  }

  /**
   * Compute scoring weights based on user cognitive state & preferences
   */
  _computeScoringWeights(userProfile, userPreferences) {
    const cogState = userProfile?.cognitiveState || {};
    const prefs = userProfile?.rankingPreferences || {};

    // Override with user preferences if provided
    const recencyWeight = userPreferences.recencyWeight ?? prefs.recencyWeight ?? 0.25;
    const diversityWeight = userPreferences.diversityWeight ?? prefs.diversityWeight ?? 0.10;

    // Adapt weights to cognitive state
    let personalizationWeight = 0.30;
    let eqsWeight = 0.30;

    if (cogState.moodEstimate === 'bored') {
      // Boost exploration & diversity when bored
      personalizationWeight = 0.20;
      eqsWeight = 0.25;
    } else if (cogState.moodEstimate === 'focused') {
      // Boost relevance when focused
      personalizationWeight = 0.40;
      eqsWeight = 0.35;
    }

    return {
      eqsWeight,
      recencyWeight,
      personalizationWeight,
      diversityBonus: diversityWeight,
      viralWeight: 0.05,
    };
  }

  /**
   * Diversity filter: prevent echo chambers
   * Ensures no same category appears more than once in DIVERSITY_WINDOW slots
   */
  _applyDiversityFilter(sortedVideos) {
    const result = [];
    const recentCategories = [];

    for (const video of sortedVideos) {
      const cat = video.category;
      const recentWindow = recentCategories.slice(-this.DIVERSITY_WINDOW);

      if (!recentWindow.includes(cat) || result.length < 5) {
        result.push(video);
        recentCategories.push(cat);
      }
    }

    // Fill remaining with less-diversified content if needed
    if (result.length < 20) {
      const remaining = sortedVideos.filter(v => !result.find(r => r._id === v._id));
      result.push(...remaining.slice(0, 20 - result.length));
    }

    return result;
  }

  /**
   * Update video EQS in DB (called periodically from stream processor)
   */
  async updateVideoEQS(videoId) {
    try {
      const liveFeatures = featureStore.getVideoFeatures(videoId);
      if (!liveFeatures) return;

      const video = await Video.findById(videoId);
      if (!video) return;

      const views = video.engagementMetrics.views || 1;
      const eqs = computeEQS({
        avgWatchDepth: video.engagementMetrics.avgWatchTime / (video.duration || 60),
        completionRate: video.engagementMetrics.completionRate,
        replayRate: video.engagementMetrics.replayRate,
        likeRate: video.engagementMetrics.likes / views,
        shareRate: video.engagementMetrics.shares / views,
        skipRate: video.engagementMetrics.skipRate,
        commentRate: video.engagementMetrics.comments / views,
        engagementVelocity: parseFloat(liveFeatures.engagementVelocity || 0),
      });

      const recency = computeRecencyScore(video.createdAt);

      await Video.findByIdAndUpdate(videoId, {
        'rankingFeatures.engagementQualityScore': eqs,
        'rankingFeatures.engagementVelocity': parseFloat(liveFeatures.engagementVelocity || 0),
        'rankingFeatures.recencyScore': recency,
        updatedAt: new Date(),
      });

    } catch (err) {
      console.error('EQS update error:', err.message);
    }
  }
}

const rankingEngine = new RankingEngine();
module.exports = rankingEngine;
