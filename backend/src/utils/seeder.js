//C:\Works\Nexusfeed\backend\src\utils\seeder.js
require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Video = require('../models/Video');

const CATEGORIES = ['technology', 'gaming', 'music', 'cooking', 'fitness', 'comedy', 'education', 'travel', 'fashion', 'sports'];

const SAMPLE_VIDEOS = [
  { title: 'Building Real-Time Ranking Systems', category: 'technology', duration: 45, tags: ['ml', 'algorithms', 'backend'] },
  { title: 'Epic Gaming Moments #47', category: 'gaming', duration: 60, tags: ['gaming', 'highlights', 'fps'] },
  { title: 'Lo-fi Beats to Study To', category: 'music', duration: 120, tags: ['lofi', 'chill', 'study'] },
  { title: 'Perfect Pasta in 30 Minutes', category: 'cooking', duration: 55, tags: ['pasta', 'italian', 'quick'] },
  { title: '10-Minute HIIT Workout', category: 'fitness', duration: 40, tags: ['hiit', 'workout', 'cardio'] },
  { title: 'Why Your Algorithm Fails', category: 'technology', duration: 90, tags: ['ml', 'recommendations', 'engineering'] },
  { title: 'Sunset Travel Vlog: Bali', category: 'travel', duration: 75, tags: ['bali', 'vlog', 'travel'] },
  { title: 'Comedy Sketch: Office Life', category: 'comedy', duration: 50, tags: ['comedy', 'office', 'sketch'] },
  { title: 'Machine Learning in 60 Seconds', category: 'education', duration: 60, tags: ['ml', 'education', 'quick'] },
  { title: 'Street Style Fashion Week', category: 'fashion', duration: 45, tags: ['fashion', 'style', 'trending'] },
  { title: 'NBA Highlights: Best Plays', category: 'sports', duration: 55, tags: ['nba', 'basketball', 'highlights'] },
  { title: 'React Hooks Explained Simply', category: 'technology', duration: 85, tags: ['react', 'javascript', 'coding'] },
  { title: 'Vegan Ramen Recipe', category: 'cooking', duration: 70, tags: ['vegan', 'ramen', 'japanese'] },
  { title: 'Morning Yoga Flow', category: 'fitness', duration: 30, tags: ['yoga', 'morning', 'flexibility'] },
  { title: 'How to Learn Anything Faster', category: 'education', duration: 65, tags: ['learning', 'productivity', 'tips'] },
  { title: 'Minecraft Speed Run Attempt', category: 'gaming', duration: 95, tags: ['minecraft', 'speedrun', 'challenge'] },
  { title: 'Tokyo Street Food Tour', category: 'travel', duration: 80, tags: ['tokyo', 'street food', 'japan'] },
  { title: 'Guitar Solo Mastery Tips', category: 'music', duration: 55, tags: ['guitar', 'music', 'tutorial'] },
  { title: 'AI Thumbnail Optimization', category: 'technology', duration: 40, tags: ['ai', 'youtube', 'optimization'] },
  { title: 'Viral Dance Challenge Tutorial', category: 'fitness', duration: 35, tags: ['dance', 'viral', 'tutorial'] },
];

const seedDatabase = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('🌱 Connected to MongoDB for seeding...');

    // Clear existing data
    await User.deleteMany({});
    await Video.deleteMany({});
    console.log('🗑️  Cleared existing data');

    // Create users
    const users = [];

    // Admin user
    const admin = await User.create({
      username: 'admin',
      email: 'admin@videofeed.com',
      password: 'password123',
      role: 'admin',
      interestVector: {
        categories: { technology: 0.9, education: 0.7 },
        tags: { ml: 0.8, algorithms: 0.7 },
        creators: {},
      },
    });
    users.push(admin);

    // Creator users
    const creatorNames = ['techcreator', 'gamingpro', 'chefmaster', 'fitnessguru', 'comedyking'];
    for (const name of creatorNames) {
      const cat = name.includes('tech') ? 'technology' : name.includes('gaming') ? 'gaming' : name.includes('chef') ? 'cooking' : name.includes('fitness') ? 'fitness' : 'comedy';
      const user = await User.create({
        username: name,
        email: `${name}@videofeed.com`,
        password: 'password123',
        role: 'creator',
        interestVector: {
          categories: { [cat]: 0.9 },
          tags: {},
          creators: {},
        },
      });
      users.push(user);
    }

    // Viewer users
    for (let i = 1; i <= 5; i++) {
      const user = await User.create({
        username: `viewer${i}`,
        email: `viewer${i}@videofeed.com`,
        password: 'password123',
        role: 'viewer',
      });
      users.push(user);
    }

    console.log(`✅ Created ${users.length} users`);

    // Create videos
    const creators = users.filter(u => u.role === 'creator' || u.role === 'admin');
    const THUMBNAILS = [
      'https://picsum.photos/seed/v1/640/360',
      'https://picsum.photos/seed/v2/640/360',
      'https://picsum.photos/seed/v3/640/360',
      'https://picsum.photos/seed/v4/640/360',
      'https://picsum.photos/seed/v5/640/360',
    ];

    const videos = [];
    for (let i = 0; i < SAMPLE_VIDEOS.length; i++) {
      const vData = SAMPLE_VIDEOS[i];
      const creator = creators[i % creators.length];

      const views = Math.floor(Math.random() * 50000) + 1000;
      const likes = Math.floor(views * (0.05 + Math.random() * 0.15));
      const completionRate = 0.3 + Math.random() * 0.6;

      const video = await Video.create({
        ...vData,
        url: `https://sample-videos.com/video${i + 1}.mp4`,
        thumbnail: THUMBNAILS[i % THUMBNAILS.length],
        creator: creator._id,
        creatorName: creator.username,
        engagementMetrics: {
          views,
          likes,
          shares: Math.floor(likes * 0.3),
          comments: Math.floor(likes * 0.2),
          avgWatchTime: vData.duration * completionRate,
          completionRate,
          skipRate: 0.1 + Math.random() * 0.3,
          replayRate: Math.random() * 0.15,
        },
        rankingFeatures: {
          engagementQualityScore: Math.floor(30 + Math.random() * 65),
          engagementVelocity: Math.random() * 20,
          recencyScore: 0.5 + Math.random() * 0.5,
        },
        createdAt: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000),
      });
      videos.push(video);
    }

    console.log(`✅ Created ${videos.length} videos`);
    console.log('\n🎉 Database seeded successfully!');
    console.log('\n📋 Test Credentials:');
    console.log('   Admin:   admin@videofeed.com / password123');
    console.log('   Creator: techcreator@videofeed.com / password123');
    console.log('   Viewer:  viewer1@videofeed.com / password123');

    process.exit(0);
  } catch (err) {
    console.error('❌ Seeding error:', err);
    process.exit(1);
  }
};

seedDatabase();
