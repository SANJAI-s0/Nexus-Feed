const Video = require('../models/Video');

/**
 * Candidate Generator
 * Retrieves a pool of candidate videos for ranking (~200-500 candidates)
 * Uses multiple retrieval strategies: collaborative, content-based, trending
 */

async function generateCandidates(userId, userInterests = {}, options = {}) {
  const {
    limit = 200,
    excludeIds = [],
    filters = {},
  } = options;

  const excludeObjIds = excludeIds.map(id => id.toString());

  const candidates = new Map(); // videoId -> video (deduplication)

  // Strategy 0: ALL videos base pool - ensures newly uploaded videos always appear
  const allVideos = await Video.find({
    _id: { $nin: excludeObjIds },
    isActive: true,
    ...filters,
  })
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  allVideos.forEach(v => candidates.set(v._id.toString(), v));

  // Strategy 1: Interest-based retrieval (top categories)
  const topCategories = Object.entries(userInterests)
    .filter(([k]) => !k.startsWith('creator_'))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([cat]) => cat);

  if (topCategories.length > 0) {
    const interestVideos = await Video.find({
      category: { $in: topCategories },
      _id: { $nin: excludeObjIds },
      isActive: true,
      ...filters,
    })
      .sort({ 'rankingFeatures.engagementQualityScore': -1 })
      .limit(Math.floor(limit * 0.4))
      .lean();

    interestVideos.forEach(v => candidates.set(v._id.toString(), v));
  }

  // Strategy 2: Trending / high velocity content
  const trendingVideos = await Video.find({
    _id: { $nin: excludeObjIds },
    isActive: true,
    ...filters,
  })
    .sort({ 'rankingFeatures.engagementVelocity': -1 })
    .limit(Math.floor(limit * 0.3))
    .lean();

  trendingVideos.forEach(v => candidates.set(v._id.toString(), v));

  // Strategy 3: Fresh content (recency exploration)
  const freshVideos = await Video.find({
    _id: { $nin: excludeObjIds },
    isActive: true,
    createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) }, // last 7 days
    ...filters,
  })
    .sort({ createdAt: -1 })
    .limit(Math.floor(limit * 0.2))
    .lean();

  freshVideos.forEach(v => candidates.set(v._id.toString(), v));

  // Strategy 4: Micro-exploration (diverse categories the user hasn't explored)
  const exploredCategories = new Set(topCategories);
  const explorationVideos = await Video.find({
    _id: { $nin: excludeObjIds },
    isActive: true,
    category: { $nin: Array.from(exploredCategories) },
    ...filters,
  })
    .sort({ 'rankingFeatures.engagementQualityScore': -1 })
    .limit(Math.floor(limit * 0.1))
    .lean();

  explorationVideos.forEach(v => candidates.set(v._id.toString(), v));

  return Array.from(candidates.values());
}

module.exports = { generateCandidates };