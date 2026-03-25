# 🚀 NEXUS FEED — Real-Time Content Ranking System

> A full-stack implementation of real-time content ranking algorithms for high-engagement short-form video feeds. Features a live ranking engine, WebSocket-powered updates, engagement quality scoring, and a fully functional video player.

---

## 📁 Project Structure

```
Nexusfeed/
├── backend/                          # Node.js + Express + Socket.io
│   ├── server.js                     # Entry point, Express app + Socket.io
│   ├── package.json
│   ├── .env                          # Environment config
│   └── src/
│       ├── config/
│       │   └── db.js                 # MongoDB connection
│       ├── middleware/
│       │   └── auth.js               # JWT protect + optionalAuth
│       ├── models/
│       │   ├── User.js               # User schema + bcrypt
│       │   ├── Video.js              # Video schema + ranking features
│       │   └── Interaction.js        # Interaction events schema
│       ├── routes/
│       │   ├── auth.js               # Register, login, me, preferences
│       │   ├── feed.js               # Ranked feed + stats
│       │   ├── videos.js             # CRUD + categories
│       │   └── interactions.js       # Log events + analytics
│       ├── services/
│       │   ├── rankingEngine.js      # Core ranking pipeline
│       │   ├── featureStore.js       # In-memory feature store (Redis sim)
│       │   ├── candidateGenerator.js # Multi-strategy candidate retrieval
│       │   └── streamProcessor.js   # Real-time event processing
│       └── utils/
│           ├── engagementScore.js    # EQS + scoring formulas
│           └── seeder.js             # Database seeder (11 users, 20 videos)
│
└── frontend/                         # HTML5 + Tailwind CSS + Vanilla JS
    ├── index.html                    # Login / Register
    ├── feed.html                     # Ranked video feed + player
    ├── dashboard.html                # Analytics dashboard (Chart.js)
    └── upload.html                   # Video upload form
```

---

## ⚙️ Setup & Installation

### Prerequisites
- Node.js v18+
- MongoDB running locally (or MongoDB Atlas URI)

### 1. Install Dependencies

```bash
cd backend
npm install
```

### 2. Configure Environment

Edit `backend/.env`:

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/videofeed
JWT_SECRET=your_super_secret_key_here
JWT_EXPIRE=7d
FRONTEND_URL=*
```

> ⚠️ Keep `FRONTEND_URL=*` if opening the frontend as a local HTML file (no dev server).

### 3. Seed the Database

```bash
cd backend
npm run seed
```

This creates 11 users and 20 sample videos with realistic engagement data.

**Test Credentials:**

| Role    | Email                     | Password    |
|---------|---------------------------|-------------|
| Admin   | admin@videofeed.com       | password123 |
| Creator | techcreator@videofeed.com | password123 |
| Viewer  | viewer1@videofeed.com     | password123 |

### 4. Start the Backend

```bash
cd backend
node server.js
```

Server runs at: `http://localhost:5000`

> The two MongoDB driver deprecation warnings (`useNewUrlParser`, `useUnifiedTopology`) are harmless and can be ignored.

### 5. Open the Frontend

Open `frontend/index.html` directly in your browser — no dev server needed.

---

## 🎬 Video Player

The feed modal supports real video playback with automatic format detection:

| URL Type | Behavior |
|----------|----------|
| `.mp4`, `.webm`, `.ogg` | Native HTML5 player with full controls |
| `youtube.com` / `youtu.be` | Embedded YouTube iframe (autoplay) |
| `vimeo.com` | Embedded Vimeo iframe (autoplay) |
| Any other URL | Thumbnail preview + click to open in new tab |

**Watch tracking is live** — a progress bar fills as you watch. On close, the actual `watchedSeconds` and `watchDepth` are logged to the ranking engine, directly influencing future EQS scores.

**Test with a real video URL when uploading:**
```
https://www.w3schools.com/html/mov_bbb.mp4
```

---

## 🧠 Architecture

### Ranking Pipeline

```
User Request
    ↓
Candidate Generator (all active videos, up to 300)
  ├── Base pool — all videos sorted by recency        (ensures new uploads appear)
  ├── Interest-based — top 3 user categories    (40%)
  ├── Trending — sorted by engagement velocity   (30%)
  ├── Fresh — uploaded in last 7 days            (30%)
  └── Exploration — uncategorised diversity      (10%)
    ↓
Feature Enrichment
  └── Merge live data from in-memory feature store
    ↓
Scoring (per video)
  ├── EQS             × 0.35
  ├── Recency         × 0.25
  ├── Personalization × 0.25
  ├── Viral velocity  × 0.05
  └── New upload boost +0.15   (< 24h old, < 10 views)
    ↓
Diversity Filter
  └── Prevent same category in consecutive N slots
    ↓
Ranked Feed — 20 videos/page
```

### Engagement Quality Score (EQS)

```
EQS = (watchDepth      × 0.25)
    + (completionRate  × 0.20)
    + (replayRate      × 0.10)
    + (likeRate        × 0.15)
    + (shareRate       × 0.12)
    + (1 - skipRate    × 0.10)
    + (commentRate     × 0.05)
    + (velocity        × 0.03)
    × 100
```

### Real-Time Stream Processing

1. User interaction event → `POST /api/interactions`
2. Feature store updated instantly in-memory (<1ms)
3. User interest drift computed and stored per session
4. Cognitive state updated (bored / focused / relaxed)
5. WebSocket broadcasts live engagement update to all clients
6. Batch flush to MongoDB every **60 seconds**
7. EQS recomputed and synced to DB every **30 seconds**

---

## 🔌 API Reference

### Auth
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Create account |
| POST | `/api/auth/login` | Login, returns JWT |
| GET | `/api/auth/me` | Get current user (auth required) |
| PUT | `/api/auth/preferences` | Update ranking preferences |

### Feed
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/feed` | Get ranked video feed |
| GET | `/api/feed/stats` | Feature store live stats |

**Feed query params:**
```
?page=1
&seen=id1,id2,...         (exclude already-seen videos)
&recencyWeight=0.25       (0–1, how much to favour new content)
&diversityWeight=0.10     (0–1, category diversity strength)
```

### Videos
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/videos` | List all videos |
| POST | `/api/videos` | Upload new video (auth required) |
| GET | `/api/videos/:id` | Get video by ID |
| DELETE | `/api/videos/:id` | Delete video (owner/admin only) |
| GET | `/api/videos/meta/categories` | List all categories |

### Interactions
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/interactions` | Log interaction event |
| GET | `/api/interactions/analytics` | Creator analytics (auth required) |

**Interaction types:** `view`, `like`, `share`, `skip`, `replay`, `comment`

---

## 🎨 Frontend Pages

| Page | File | Description |
|------|------|-------------|
| Login / Register | `index.html` | Auth with JWT, persistent session |
| Video Feed | `feed.html` | Live ranked feed, video player, real-time Socket.io updates |
| Upload | `upload.html` | Upload video with URL, category, tags |
| Analytics | `dashboard.html` | Creator stats, interaction charts (Chart.js) |

### Feed Page Features
- **Real video playback** — HTML5, YouTube, Vimeo, or external link
- **Live watch tracking** — progress bar + actual depth logged on close
- **NEW badge** — gold badge on videos uploaded in the last 24 hours
- **Category pills** — instant client-side filter, no extra API calls
- **Search** — live client-side search by title or creator
- **Ranking controls** — adjust recency and diversity weights, hit RERANK
- **Load more** — paginated feed appends without resetting position
- **Socket.io live updates** — velocity bars and view counts update in real-time

---

## 🐛 Bugs Fixed During Development

| Bug | Fix |
|-----|-----|
| `Cannot find module './src/routes/auth'` | Created missing `auth.js` route file |
| CORS blocked from local file (`origin: null`) | Set `FRONTEND_URL=*` in `.env` and `cors({ origin: '*' })` in server |
| Uploaded videos not appearing in feed | Added base pool query in `candidateGenerator` that fetches all videos first |
| New videos buried (EQS = 0) | Added `+0.15` new upload boost in `engagementScore.js` for videos < 24h old |
| Feed API called 10+ times on load | Added `isLoading` guard flag to prevent duplicate requests |
| Category filter triggering extra API calls | Moved filtering to client-side using cached `allVideos` array |
| Broken thumbnails | Added `onerror` fallback to `picsum.photos` on all `<img>` tags |
| No modal close button | Added ✕ button + Escape key handler to video modal |
| Watch depth always logged as 0.3 | `closeModal` now logs real `watchedSeconds` and `watchDepth` |
| Wrong relative paths in service files | Fixed `../src/utils/` → `../utils/` in all service imports |

---

## 📦 Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Node.js v22 |
| Framework | Express.js |
| Database | MongoDB + Mongoose |
| Real-time | Socket.io v4 |
| Authentication | JWT (jsonwebtoken + bcryptjs) |
| Frontend | HTML5 + Tailwind CSS CDN + Vanilla JS |
| Charts | Chart.js |
| Feature Store | In-Memory (Map) — simulates Redis |
| Video Playback | HTML5 `<video>` + YouTube / Vimeo iframe embeds |

---

## 📝 Notes

- The Tailwind CDN warning in the browser console is safe to ignore for development.
- MongoDB driver warnings (`useNewUrlParser`, `useUnifiedTopology`) are also harmless — they have no effect in driver v4+.
- The feature store is in-memory only; restarting the server clears live engagement data (persisted metrics remain in MongoDB).
- For production use, replace the in-memory feature store with Redis and serve the frontend via a static server or CDN.