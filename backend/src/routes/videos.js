const express = require('express');
const router = express.Router();
const Video = require('../models/Video');
const { protect, optionalAuth } = require('../middleware/auth');
const featureStore = require('../services/featureStore');

// GET /api/videos - Get all videos (with filters)
router.get('/', optionalAuth, async (req, res) => {
  try {
    const { category, search, sortBy = 'eqs', limit = 20, page = 1 } = req.query;

    const filter = { isActive: true };
    if (category && category !== 'all') filter.category = category;
    if (search) filter.title = { $regex: search, $options: 'i' };

    const sortOptions = {
      eqs: { 'rankingFeatures.engagementQualityScore': -1 },
      trending: { 'rankingFeatures.engagementVelocity': -1 },
      newest: { createdAt: -1 },
      views: { 'engagementMetrics.views': -1 },
    };

    const videos = await Video.find(filter)
      .sort(sortOptions[sortBy] || sortOptions.eqs)
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .populate('creator', 'username avatar')
      .lean();

    const total = await Video.countDocuments(filter);

    res.json({ success: true, videos, total, page: parseInt(page), pages: Math.ceil(total / limit) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/videos/:id
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const video = await Video.findById(req.params.id)
      .populate('creator', 'username avatar')
      .lean();

    if (!video) return res.status(404).json({ success: false, message: 'Video not found' });

    // Merge live features
    const liveFeatures = featureStore.getVideoFeatures(req.params.id);
    if (liveFeatures) {
      video.liveEngagement = liveFeatures;
    }

    res.json({ success: true, video });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/videos - Upload new video
router.post('/', protect, async (req, res) => {
  try {
    const { title, description, url, thumbnail, category, tags, duration } = req.body;

    const video = await Video.create({
      title,
      description,
      url,
      thumbnail,
      category,
      tags: tags || [],
      duration,
      creator: req.user._id,
      creatorName: req.user.username,
    });

    // Initialize feature store entry
    featureStore.setVideoFeatures(video._id.toString(), {
      views: 0, likes: 0, shares: 0, skips: 0,
      engagementVelocity: 0,
    });

    res.status(201).json({ success: true, video });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/videos/:id
router.delete('/:id', protect, async (req, res) => {
  try {
    const video = await Video.findById(req.params.id);
    if (!video) return res.status(404).json({ success: false, message: 'Video not found' });

    if (video.creator.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    await Video.findByIdAndUpdate(req.params.id, { isActive: false });
    res.json({ success: true, message: 'Video removed' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/videos/categories/list
router.get('/meta/categories', async (req, res) => {
  try {
    const categories = await Video.distinct('category');
    res.json({ success: true, categories });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;