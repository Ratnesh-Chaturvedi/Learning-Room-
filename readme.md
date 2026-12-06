# Learning Room 🎓

> **Learn together, like sitting at the same table.**  
> A real-time collaborative virtual study room, WebRTC audio/video/screen-sharing workspace, and interactive whiteboard platform built for students, developers, and peer study groups.

---

## 🌟 Overview

**Learning Room** blends the focus of an intimate study space with the collaboration of a modern virtual classroom. Users can host instant or scheduled rooms, collaborate on a shared infinite canvas (Excalidraw), communicate over peer-to-peer WebRTC voice/video/screen sharing, organize study sprints and doubts from a unified **Study Tools** panel, track personal goals, and explore public study communities across disciplines like Coding, Mathematics, Languages, Science, and Design.

---

## 🏛️ System Architecture

Learning Room uses a decoupled client-server architecture with real-time bidirectional WebSocket signaling, peer-to-peer WebRTC media, and serverless relational data storage:

```
┌────────────────────────────────────────────────────────────────────┐
│                    Frontend (React 19 + Vite)                      │
│   • Tailwind CSS v4              • Excalidraw Infinite Canvas      │
│   • WebRTC Multi-Peer Mesh       • Unified Study Tools Panel       │
│   • Socket.io-client WebSockets  • SWR/Dedup API Cache & Dual Theme│
└──────────────────────────────────┬─────────────────────────────────┘
                                   │ HTTP / REST & WebSockets
                                   ▼
┌────────────────────────────────────────────────────────────────────┐
│                 Backend Server (Express 5 + TypeScript)            │
│   • Socket.io Room Orchestrator  • JWT Auth + HttpOnly Cookies     │
│   • Google OAuth 2.0 Client      • Zod Validation & Cloudinary     │
└──────────────────────────────────┬─────────────────────────────────┘
                                   │ Prisma ORM 7 + WebSockets
                                   ▼
┌────────────────────────────────────────────────────────────────────┐
│              Neon Serverless PostgreSQL Database                   │
│   • Users, Rooms, Goals, Participants, Session Attendance History  │
└────────────────────────────────────────────────────────────────────┘
```

---

## 📂 Repository Structure

```
LearningRoom/
├── backend/                       # Express 5 + TypeScript REST & WebSocket API
│   ├── prisma/
│   │   └── schema.prisma          # PostgreSQL models, enums & relations
│   ├── src/
│   │   ├── config/                # Neon DB pool, Cloudinary & environment config
│   │   ├── controllers/           # HTTP controllers (auth, room, user, goal)
│   │   ├── middlewares/           # JWT auth, error handling, rate limiting
│   │   ├── routes/v1/             # Versioned API routes
│   │   ├── services/              # Room, User, Goal, Auth & Cloudinary services
│   │   ├── sockets/               # Socket.io handlers (webrtc, media, chat, canvas, timer, doubt, presence, goal)
│   │   │   ├── handlers/          # Isolated per-feature Socket.io event handlers
│   │   │   ├── middlewares/       # Socket JWT authentication middleware
│   │   │   ├── services/          # Room lifecycle, expiration & broadcast watchers
│   │   │   ├── state/             # Canonical RoomStateManager (peers, attendance, chat, canvas, timers, doubts)
│   │   │   └── utils/             # Shared room membership & host authorization helpers
│   │   ├── types/                 # TypeScript interfaces & declarations
│   │   ├── utils/                 # Async handler, API error & token utilities
│   │   ├── validators/            # Zod input validation schemas
│   │   ├── app.ts                 # Express application configuration
│   │   └── server.ts              # Server entrypoint (HTTP + Socket.io)
│   ├── tests/                     # Unit & Socket.io integration test suites
│   ├── .env.example               # Backend environment template
│   ├── package.json               # Backend dependencies and scripts
│   └── tsconfig.json              # TypeScript compiler settings
│
├── frontend/                      # React 19 + Vite SPA
│   ├── public/                    # Static assets, favicon, loader styles
│   ├── src/
│   │   ├── api/                   # Axios API client modules with SWR caching
│   │   ├── assets/                # Unified illustration & icon library
│   │   ├── components/
│   │   │   ├── canvas/            # Excalidraw real-time canvas integration
│   │   │   ├── chat/              # In-room live chat & system alerts
│   │   │   ├── common/            # Navbar, Footer, Theme toggle, AvatarStack, Modal
│   │   │   ├── dashboard/         # Home, Activity, Explore, MyRooms, Settings, Goals
│   │   │   ├── doubt/             # Dedicated Doubt Board component
│   │   │   └── room/              # RoomHeader, StudyToolsPanel, RoomPomodoro, DeskStatusMenu,
│   │   │                          # GoalCelebrationToasts, VideoGalleryModal, ParticipantsModal
│   │   ├── context/               # AuthContext, ThemeContext, RoomContext
│   │   ├── hooks/                 # useWebRtc (Unified Plan WebRTC mesh + screen sharing)
│   │   ├── pages/                 # Landing (Home), Dashboard, RoomPage, Login
│   │   ├── styles/                # Global CSS, theme variables, animations, fonts
│   │   ├── utils/                 # SWR / request-dedup dashboard API cache (apiCache)
│   │   ├── App.jsx                # Route definitions & protected routes
│   │   └── main.jsx               # Application bootstrap
│   ├── .env.example               # Frontend environment template
│   ├── package.json               # Frontend dependencies and scripts
│   └── vite.config.js             # Vite build & local proxy configuration
│
├── .gitignore                     # Monorepo git ignore rules
├── AGENTS.md                      # Engineering standards & guidelines
└── README.md                      # System documentation
```

---

## ✨ Key Features

### 1. 🔐 Google OAuth 2.0 Authentication & Session Sync
* **Zero Passwords**: Authentication powered by Google OAuth 2.0 (plus optional local development login).
* **Persistent Sessions**: Secure HTTP-only cookies paired with signed JWTs and resilient user reconciliation across verified emails.

### 2. 🛋️ Collaborative Study Rooms & Attendance Tracking
* **Instant & Scheduled Rooms**: Launch rooms immediately or schedule sessions with automatic activation and scheduled end-time handling.
* **Private Knock & Host Moderation**: Private rooms support invite tokens and real-time knock requests (`Approve` / `Deny`), plus host kick, mute, and mute-all controls.
* **Live User Counts & Post-Termination Attendance Roster**: Room cards display live/joined user counts, and session participants are preserved after termination so the host can view everyone who joined—both on the `Meeting Ended` screen and inside **My Rooms → Past / Ended**.

### 3. 🎥 Live WebRTC Audio, Video & Screen Sharing
* **Multi-Peer WebRTC Mesh**: Unified Plan peer connections with deterministic initiator negotiation, queued renegotiation, microphone mute with hardware track control, and camera toggle.
* **Screen Share Spotlight**: Dedicated screen-sharing transceiver (`getDisplayMedia`) rendered in a draggable, resizable/fullscreen `VideoGalleryModal` without interfering with the whiteboard.

### 4. 🧰 Unified Study Tools Panel
Accessed from a single clean **Tools** button in the room header so call and moderation controls stay uncluttered:
* **Synchronized Room Pomodoro**: Shared focus/break sprints (`25m`, `50m`, `5m`, `15m`) synchronized via server `endsAt` timestamps, synthesized Web Audio chimes, and 1-click sprint check-in prompts.
* **Dedicated Doubt Board**: Isolated Q&A cards (`Pending` vs. `Resolved ✅`) with author/host resolution toggles and automatic break-time callout pills when Pomodoro enters Break Mode.
* **Desk Status & Activity Badges**: Quick presets (*"Coding in IDE"*, *"Reading Docs"*, *"Solving Problems"*, *"Deep Focus - Muted"*) broadcast live to `AvatarStack` hover tooltips and the Members roster.
* **Goal Celebrations & Live High-Fives**: Completing a study goal triggers room-wide celebration toasts with an interactive **High Five** button emitting floating `🙌` reactions (`pointer-events-none`).

### 5. 🎨 Real-Time Infinite Whiteboard & Live Chat
* **Excalidraw Canvas**: Freehand drawing, shapes, diagrams, and image/file sync across peers via canonical Socket.io channels.
* **Side Chat**: Real-time group messaging with avatars, timestamps, unread counts, and system join/moderation banners.

### 6. 🎯 Milestones, To-Dos & Fast Dashboard Navigation
* Personal study goals and progress counters persisted in Neon PostgreSQL.
* Request deduplication and stale-while-revalidate caching (`frontend/src/utils/apiCache.js`) for instant switching across Home, My Rooms, Activity, and Explore views (cleared automatically on logout or user switch).

---

## 🛠️ Tech Stack

| Domain | Technologies |
| :--- | :--- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, Excalidraw, WebRTC, Socket.io-client, Axios, Lenis |
| **Backend** | Node.js, TypeScript, Express 5, Socket.io, Google Auth Library, Cloudinary, Multer, Zod |
| **Database** | Neon Serverless PostgreSQL, Prisma ORM 7 (`@prisma/adapter-neon`) |
| **Auth** | Google OAuth 2.0, JWT (`jsonwebtoken`), Cookie-parser |
| **Testing** | TSX test runners, in-memory unit suites, multi-client Socket.io integration harnesses |

---

## 🚀 Getting Started

### Prerequisites
* **Node.js**: `v20.0.0` or higher (or **Bun** `v1.2+`)
* **Neon PostgreSQL**: Serverless PostgreSQL connection string ([neon.tech](https://neon.tech))
* **Google Cloud Console**: OAuth 2.0 Client ID and Secret ([console.cloud.google.com](https://console.cloud.google.com))

### Step 1: Clone the Repository
```bash
git clone https://github.com/your-username/LearningRoom.git
cd LearningRoom
```

### Step 2: Configure Environment Variables

#### Backend (`backend/.env`)
```env
# Server
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:3000

# Neon PostgreSQL Database
DATABASE_URL="postgresql://<user>:<password>@<neon-host>/neondb?sslmode=require"

# JWT Secrets
JWT_SECRET=supersecretjwtkey12345
JWT_EXPIRES_IN=7d
REFRESH_TOKEN_SECRET=supersecretrefreshkey12345
REFRESH_TOKEN_EXPIRES_IN=30d

# Google OAuth 2.0
GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=your-google-client-secret
GOOGLE_CALLBACK_URL=http://localhost:3000/api/v1/auth/google/callback

# Cloudinary (optional for avatar uploads)
CLOUDINARY_CLOUD_NAME=your-cloud-name
CLOUDINARY_API_KEY=your-api-key
CLOUDINARY_API_SECRET=your-api-secret
```

#### Frontend (`frontend/.env`)
```env
VITE_API_URL=http://localhost:5000/api/v1
VITE_SOCKET_URL=http://localhost:5000
VITE_GOOGLE_CLIENT_ID=your-google-client-id.apps.googleusercontent.com
```

### Step 3: Google Cloud Console Setup
In [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials):
1. Select your **OAuth 2.0 Client ID**.
2. Under **Authorized JavaScript origins**, add `http://localhost:3000` and `http://localhost:5000`.
3. Under **Authorized redirect URIs**, add `http://localhost:3000/api/v1/auth/google/callback` and `http://localhost:5000/api/v1/auth/google/callback`.
4. Click **Save**.

### Step 4: Database Push & Install
```bash
cd backend
npm install
npx prisma generate
npx prisma db push
```

### Step 5: Start the Development Servers

**Terminal 1 — Backend API & WebSockets:**
```bash
cd backend
npm run dev
# Server running at http://localhost:5000
```

**Terminal 2 — Frontend Application:**
```bash
cd frontend
npm install
npm run dev
# Frontend running at http://localhost:3000
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🧪 Available Scripts

### Backend (`/backend`)
* `npm run dev` — Starts the backend server with hot-reload via `tsx watch`.
* `npm run build` — Runs `prisma generate && tsc` to compile TypeScript.
* `npm run test:sockets` — Runs core WebRTC/socket integration tests (`tests/sockets.test.ts`).
* `npm run test:knock` — Runs private room knock & admission integration tests.
* `npm run test:termination` — Runs room termination & broadcast integration tests.
* `npm run test:scheduled` — Runs scheduled room holding & auto-activation tests.
* `npm run test:all` — Runs the database/socket integration suite (`sockets`, `roomTermination`, `privateRoomKnock`, `scheduledRoom`, `goal`).
* `npx tsx tests/timerSocket.test.ts` & `npx tsx tests/toolsIntegration.test.ts` — Runs Study Tools & attendance Socket.io integration tests.
* `npm run prisma:push` — Synchronizes schema changes with Neon PostgreSQL.
* `npm run prisma:studio` — Opens Prisma Studio database GUI.

### Frontend (`/frontend`)
* `npm run dev` — Starts Vite dev server on `http://localhost:3000`.
* `npm run lint` — Runs ESLint across all frontend source files.
* `npm run build` — Builds production bundle to `frontend/dist`.
* `npm run preview` — Locally previews production build.

---

## 🗄️ Database Models

Key models defined in [backend/prisma/schema.prisma](file:///C:/Users/chatu/OneDrive/Desktop/LearningRoom/backend/prisma/schema.prisma):
* **User**: Google identity (`googleId`, `name`, `email`, `avatar`), `createdRooms`, `joinedRooms`, `goals`.
* **Room**: `roomCode`, `title`, `description`, `category`, `customCategory`, `status` (`ACTIVE | SCHEDULED | ENDED`), `isPrivate`, `inviteToken`, `scheduledAt`, `scheduledEndTime`, `endedAt`, `duration`, `creator`, and `participants` (preserved after termination).
* **Goal**: `title`, `description`, `completed`, `category`, `targetCount`, `currentCount`, `dueDate`, `userId`.

---

## 🛡️ Security & Best Practices
* **Least Privilege & Room Isolation**: Every Socket.io room mutation verifies membership (`getAuthorizedRoomContext`) and host-only privileges (`creatorId` match) server-side.
* **Environment Isolation**: `.env` files and secrets are excluded via `.gitignore`.
* **Input Validation**: Incoming REST payloads are validated against Zod schemas, and WebSocket payloads sanitize lengths/ranges.
* **Resilient Fallbacks**: Non-blocking timeouts and in-memory metadata caching keep room joins responsive during transient DB latency.

---

## 📄 License
This project is licensed under the [MIT License](LICENSE).
