const express = require('express');
const router = express.Router();
const rankingEngine = require('../services/rankingEngine');
const featureStore = require('../services/featureStore');
const { optionalAuth, protect } = require('../middleware/auth');

// GET /api/feed - Get personalized ranked video feed
router.get('/', optionalAuth, async (req, res) => {
  try {
    const {
      page = 1,
      seen = '',
      recencyWeight,
      diversityWeight,
    } = req.query;

    const seenVideoIds = seen ? seen.split(',').filter(Boolean) : [];
    const userProfile = req.user || null;

    const userPreferences = {};
    if (recencyWeight) userPreferences.recencyWeight = parseFloat(recencyWeight);
    if (diversityWeight) userPreferences.diversityWeight = parseFloat(diversityWeight);

    const result = await rankingEngine.rankFeed(
      req.user?._id || 'anonymous',
      userProfile,
      { page: parseInt(page), seenVideoIds, userPreferences }
    );

    res.json({ success: true, ...result });
  } catch (err) {
    console.error('Feed error:', err);
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/feed/stats - Feature store stats
router.get('/stats', protect, async (req, res) => {
  try {
    const stats = featureStore.getStats();
    res.json({ success: true, stats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;