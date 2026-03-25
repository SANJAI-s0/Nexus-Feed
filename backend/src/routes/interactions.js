const express = require('express');
const router = express.Router();
const streamProcessor = require('../services/streamProcessor');
const Interaction = require('../models/Interaction');
const Video = require('../models/Video');
const { protect, optionalAuth } = require('../middleware/auth');
const { v4: uuidv4 } = require('uuid');

// POST /api/interactions - Log a user interaction
router.post('/', optionalAuth, async (req, res) => {
  try {
    const {
      videoId,
      type,
      watchData = {},
      context = {},
      sessionId = uuidv4(),
      videoCategory,
    } = req.body;

    const userId = req.user?._id?.toString() || `anon_${req.ip}`;

    // Process through stream processor (updates feature store in real-time)
    const liveFeatures = await streamProcessor.processEvent({
      userId,
      videoId,
      type,
      watchData,
      context,
      sessionId,
      videoCategory,
    });

    res.json({
      success: true,
      liveFeatures: {
        engagementVelocity: liveFeatures.engagementVelocity,
        liveViews: liveFeatures.views,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/interactions/history - User interaction history
router.get('/history', protect, async (req, res) => {
  try {
    const { limit = 20, page = 1 } = req.query;

    const interactions = await Interaction.find({ user: req.user._id })
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .populate('video', 'title thumbnail category')
      .lean();

    res.json({ success: true, interactions });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/interactions/analytics - Dashboard analytics
router.get('/analytics', protect, async (req, res) => {
  try {
    const { days = 7 } = req.query;
    const since = new Date(Date.now() - parseInt(days) * 24 * 60 * 60 * 1000);

    // Videos created by this user
    const myVideos = await Video.find({
      creator: req.user._id,
      isActive: true,
    }).lean();

    const videoIds = myVideos.map(v => v._id);

    // Aggregate interactions on those videos
    const interactionStats = await Interaction.aggregate([
      { $match: { video: { $in: videoIds }, timestamp: { $gte: since } } },
      {
        $group: {
          _id: { type: '$type', date: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } } },
          count: { $sum: 1 },
          avgWatchDepth: { $avg: '$watchData.watchDepth' },
        }
      },
      { $sort: { '_id.date': 1 } }
    ]);

    // Video performance summary
    const videoSummary = myVideos.map(v => ({
      id: v._id,
      title: v.title,
      thumbnail: v.thumbnail,
      views: v.engagementMetrics.views,
      likes: v.engagementMetrics.likes,
      eqs: v.rankingFeatures.engagementQualityScore,
      completionRate: v.engagementMetrics.completionRate,
      engagementVelocity: v.rankingFeatures.engagementVelocity,
    }));

    res.json({
      success: true,
      analytics: {
        interactionStats,
        videoSummary,
        totalVideos: myVideos.length,
        totalViews: myVideos.reduce((sum, v) => sum + v.engagementMetrics.views, 0),
        avgEQS: myVideos.length
          ? (myVideos.reduce((sum, v) => sum + v.rankingFeatures.engagementQualityScore, 0) / myVideos.length).toFixed(1)
          : 0,
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;