/**
 * Engagement Quality Score (EQS) Calculator
 * Computes a composite score 0-100 reflecting genuine content quality
 * Based on: watch depth, completion rate, replay, likes, shares, skip rate
 */

function computeEQS(metrics) {
  const {
    avgWatchDepth = 0,
    completionRate = 0,
    replayRate = 0,
    likeRate = 0,       // likes / views
    shareRate = 0,      // shares / views
    skipRate = 0,       // skips / impressions
    commentRate = 0,
    engagementVelocity = 0,
  } = metrics;

  // Weighted formula (from report: EQS prioritizes completion & depth)
  const weights = {
    watchDepth: 0.25,
    completionRate: 0.20,
    replayRate: 0.10,
    likeRate: 0.15,
    shareRate: 0.12,
    skipPenalty: 0.10,
    commentRate: 0.05,
    velocity: 0.03,
  };

  const score =
    (avgWatchDepth * weights.watchDepth * 100) +
    (completionRate * weights.completionRate * 100) +
    (Math.min(replayRate, 0.3) / 0.3 * weights.replayRate * 100) +
    (Math.min(likeRate, 0.2) / 0.2 * weights.likeRate * 100) +
    (Math.min(shareRate, 0.05) / 0.05 * weights.shareRate * 100) +
    ((1 - Math.min(skipRate, 1)) * weights.skipPenalty * 100) +
    (Math.min(commentRate, 0.1) / 0.1 * weights.commentRate * 100) +
    (Math.min(engagementVelocity / 100, 1) * weights.velocity * 100);

  return Math.min(Math.max(Math.round(score), 0), 100);
}

/**
 * Compute recency score (decays over time)
 * Fresh content gets high score, older content decays
 */
function computeRecencyScore(createdAt, halfLifeHours = 24) {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  const ageHours = ageMs / (1000 * 60 * 60);
  return Math.exp(-0.693 * ageHours / halfLifeHours);
}

/**
 * Compute personalization score based on user interest alignment
 */
function computePersonalizationScore(video, userInterests = {}) {
  let score = 0;

  // Category match
  const catScore = userInterests[video.category] || 0;
  score += catScore * 0.5;

  // Tag overlap
  const tags = video.tags || [];
  let tagScore = 0;
  tags.forEach(tag => {
    tagScore += userInterests[tag] || 0;
  });
  if (tags.length > 0) score += (tagScore / tags.length) * 0.3;

  // Creator affinity
  const creatorScore = userInterests[`creator_${video.creator}`] || 0;
  score += creatorScore * 0.2;

  return Math.min(score, 1);
}

/**
 * Final ranking score combining all signals
 */
function computeFinalScore(video, userInterests, weights = {}) {
  const {
    eqsWeight = 0.35,
    recencyWeight = 0.25,
    personalizationWeight = 0.25,
    diversityBonus = 0.10,
    viralWeight = 0.05,
  } = weights;

  const eqs = (video.rankingFeatures?.engagementQualityScore || 0) / 100;
  const recency = computeRecencyScore(video.createdAt);
  const personalization = computePersonalizationScore(video, userInterests);
  const viral = Math.min((video.rankingFeatures?.engagementVelocity || 0) / 50, 1);

  // New video boost: if video has 0 views and is fresh (< 1 hour old), give it a boost
  const ageHours = (Date.now() - new Date(video.createdAt).getTime()) / (1000 * 60 * 60);
  const isNewUpload = (video.engagementMetrics?.views || 0) < 10 && ageHours < 24;
  const newVideoBoost = isNewUpload ? 0.15 : 0;

  const score =
    (eqs * eqsWeight) +
    (recency * recencyWeight) +
    (personalization * personalizationWeight) +
    (viral * viralWeight) +
    newVideoBoost;

  return parseFloat(score.toFixed(4));
}

module.exports = { computeEQS, computeRecencyScore, computePersonalizationScore, computeFinalScore };