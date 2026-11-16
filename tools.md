# 🛠️ LearningRoom Collaborative Study Tools

> **Mission:** Enhance the real-time virtual study experience to feel authentic, productive, and intimate ("like sitting at the same table") while preserving a clean, uncluttered, and high-performance room environment.
>
> **Git Branch:** `Tools`  
> **Architecture Standard:** Non-breaking modular components, isolated Socket.io event namespaces, zero server CPU overhead.

---

## 🧭 Engineering & Design Principles

1. **Clean Separation of Concerns:**
   * Casual in-room conversation belongs in `SideChat.jsx`.
   * Academic questions and blockers belong in the dedicated **Doubt Board** so they are never buried or lost.
2. **Zero-Risk, Non-Breaking Extensions:**
   * Do not alter the core rendering loops of Excalidraw canvas or WebRTC peer connection pipelines.
   * New socket events live in isolated namespaces (`timer:*`, `doubt:*`, `presence:*`, `goal:*`).
3. **Uncluttered & Zen UI:**
   * Every tool must feel subtle, unobtrusive, and lightweight.
   * Workspace area remains distraction-free and spacious.
4. **Zero Server Resource Bloat:**
   * Timers use target timestamp math (`endsAt`) instead of server-side interval loops.
   * Media bandwidth costs remain $0 by leveraging peer-to-peer WebRTC and client-side state.

---

## 📊 Feature Lifecycle & Tracking Table

Use this table to track and sign off on each feature as it progresses through development, developer integration testing, and final user acceptance testing.

| # | Feature / Tool | Build (Code) | Dev Tested (Local) | User Testing (Sign-off) | Overall Status | Target Modules |
| :-: | :--- | :---: | :---: | :---: | :---: | :--- |
| **1** | **Synchronized Room Pomodoro** | [x] | [x] | [ ] | 🔄 Ready for User Testing | `backend/src/sockets/`, `RoomHeader.jsx`, `RoomPomodoro.jsx` |
| **2** | **Dedicated Doubt Board** | [ ] | [ ] | [ ] | ⏳ Pending | `frontend/src/components/doubt/`, sockets |
| **3** | **Desk Status & Activity Badges** | [ ] | [ ] | [ ] | ⏳ Pending | `AvatarStack.jsx`, `RoomContext.jsx` |
| **4** | **Goal Celebrations & High-Fives** | [ ] | [ ] | [ ] | ⏳ Pending | `GoalsWidget.jsx`, toasts, sockets |
| **5** | **Fading Laser Pointer on Canvas** | [ ] | [ ] | [ ] | ⏳ Pending | `ExcalidrawCanvas.jsx` overlay |

> **Legend:**  
> `[ ]` = Not Started / Pending  
> `[/]` = In Progress  
> `[x]` = Completed & Verified  

---

## 🔍 Detailed Specifications & Acceptance Checklists

---

### Tool 1: Synchronized Room Pomodoro & Sprint Check-In

#### 1. 🏗️ Build Checklist
* [x] In-memory room timer state in backend Socket handler `{ endsAt, durationMinutes, mode, isRunning }`.
* [x] Target timestamp calculation (`Date.now() + duration * 60000`) for zero server CPU load.
* [x] Minimalist timer pill UI in `RoomHeader.jsx` (`🔥 25:00 Focus` &rarr; `☕ 05:00 Break`).
* [x] Controls to start, pause, resume, reset, or switch modes with quick presets (25m, 50m, 5m, 15m).
* [x] Pleasant synthesized Web Audio bell chime on 00:00 (zero external assets, $0 bandwidth).
* [x] Non-intrusive 1-click sprint check-in modal at the end of the focus session (*"Sprint complete! Ready for a 5m break?"*).

#### 2. 🧪 Dev Testing (Multi-Window Localhost)
* [x] Verified via `backend/tests/unit/timer.test.ts` (start, pause, resume, break switch, cleanup on room end).
* [x] TypeScript build verification passed (`npm --prefix backend run build` exited 0).
* [x] Vite frontend bundle verification passed (`npm --prefix frontend run build` built cleanly in 1.68s).

#### 3. 👤 User Testing & Sign-off
* [ ] Test UI appearance in both Light and Dark themes.
* [ ] Confirm timer pill does not crowd room title or existing header controls.
* [ ] Verify break chime / alert feels pleasant and non-jarring.

---

### Tool 2: Dedicated Doubt Board (Separated from Chat)

#### 1. 🏗️ Build Checklist
* [ ] Completely isolated component from `SideChat.jsx` to prevent questions from getting lost.
* [ ] Structured question cards with author avatar, question text, timestamp, and status (`Pending` vs. `Resolved ✅`).
* [ ] One-click toggle for author or host to mark a doubt as resolved.
* [ ] Socket.io room events: `doubt:add`, `doubt:resolve`, `doubt:delete`.
* [ ] Automatic break-time callout: When Pomodoro enters Break Mode, open doubts surface for discussion.

#### 2. 🧪 Dev Testing (Multi-Window Localhost)
* [ ] Post a doubt in Window 1 &rarr; Verify Window 2 receives it immediately with red/amber pending badge.
* [ ] Mark as resolved in Window 2 &rarr; Verify Window 1 updates to green resolved status in real time.
* [ ] Ensure active doubt count badge in room navigation updates correctly.

#### 3. 👤 User Testing & Sign-off
* [ ] Verify posting a doubt does not interrupt active drawing on Excalidraw.
* [ ] Confirm cards are easy to read and dismiss.

---

### Tool 3: Desk Status & Activity Badges (`AvatarStack`)

#### 1. 🏗️ Build Checklist
* [ ] Quick status selector (*"Coding in IDE"*, *"Reading Docs"*, *"Solving Problems"*, *"Deep Focus - Muted"*).
* [ ] Socket broadcast `user:status_update` to room participants.
* [ ] Hover tooltip and status badge in `AvatarStack.jsx` and participant list.

#### 2. 🧪 Dev Testing (Multi-Window Localhost)
* [ ] Update status in Window 1 &rarr; Verify Window 2 sees new status on avatar hover instantly.
* [ ] Rejoin room &rarr; Verify peer statuses persist across room members.

#### 3. 👤 User Testing & Sign-off
* [ ] Verify avatar stack remains compact without expanding outside the header boundaries.

---

### Tool 4: Goal Celebrations & Live High-Fives

#### 1. 🏗️ Build Checklist
* [ ] Listen to goal completion events from `GoalsWidget.jsx`.
* [ ] Broadcast lightweight toast notification to room: *"🎉 Alex completed: 'Implement binary search'!"*.
* [ ] Add interactive **[🙌 High Five]** button on the toast that emits floating celebration emojis.

#### 2. 🧪 Dev Testing (Multi-Window Localhost)
* [ ] Complete a goal in Window 1 &rarr; Verify celebration toast appears on Window 2.
* [ ] Click "High Five" in Window 2 &rarr; Verify floating reaction displays on Window 1.

#### 3. 👤 User Testing & Sign-off
* [ ] Ensure floating emojis do not interfere with drawing or clicking on the canvas.

---

### Tool 5: Fading Laser Pointer on Canvas

#### 1. 🏗️ Build Checklist
* [ ] Non-destructive overlay canvas layer on top of Excalidraw.
* [ ] Keyboard shortcut activation (e.g. hold `Alt` or `Space`).
* [ ] Smooth alpha decay trail that automatically dissolves after 1.5 seconds.
* [ ] Broadcast cursor coordinates via Socket.io to peers.

#### 2. 🧪 Dev Testing (Multi-Window Localhost)
* [ ] Trace laser in Window 1 &rarr; Verify glowing trail appears in Window 2 at matching coordinates.
* [ ] Release key &rarr; Verify laser completely vanishes without leaving permanent lines on Excalidraw.

#### 3. 👤 User Testing & Sign-off
* [ ] Verify laser motion is smooth and does not lag the browser.

---

## 🧪 Verification Protocol (Multi-Window Localhost)

1. **Window 1 (Host):** Open `http://localhost:3000` in standard browser window.
2. **Window 2 (Peer):** Open `http://localhost:3000` in an **Incognito Window** (separate cookie & session).
3. **Room Sync Verification:** Join the same room ID from both windows; confirm real-time synchronization across Build, Dev Tested, and User Testing criteria.
