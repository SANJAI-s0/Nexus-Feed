const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true },
  password: { type: String, required: true, minlength: 6 },
  avatar: { type: String, default: '' },
  role: { type: String, enum: ['viewer', 'creator', 'admin'], default: 'viewer' },

  // Interest profile for ranking
  interestVector: {
    categories: { type: Map, of: Number, default: {} }, // category -> score
    tags: { type: Map, of: Number, default: {} },
    creators: { type: Map, of: Number, default: {} },
  },

  // Cognitive state tracking
  cognitiveState: {
    sessionStartTime: { type: Date, default: Date.now },
    scrollVelocity: { type: Number, default: 0 },
    avgWatchDepth: { type: Number, default: 0.5 },
    moodEstimate: { type: String, enum: ['relaxed', 'active', 'bored', 'focused'], default: 'relaxed' },
  },

  // Engagement preferences (Soft Control)
  rankingPreferences: {
    diversityWeight: { type: Number, default: 0.3, min: 0, max: 1 },
    recencyWeight: { type: Number, default: 0.4, min: 0, max: 1 },
    popularityWeight: { type: Number, default: 0.3, min: 0, max: 1 },
    contentModeFilter: { type: [String], default: [] },
  },

  stats: {
    totalWatchTime: { type: Number, default: 0 },
    videosWatched: { type: Number, default: 0 },
    likesGiven: { type: Number, default: 0 },
  },

  createdAt: { type: Date, default: Date.now },
});

// Hash password before saving
userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 12);
  next();
});

// Compare password
userSchema.methods.comparePassword = async function (candidatePassword) {
  return await bcrypt.compare(candidatePassword, this.password);
};

module.exports = mongoose.model('User', userSchema);