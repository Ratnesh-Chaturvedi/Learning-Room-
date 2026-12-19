import React from 'react';
import { burstLines } from '../../assets';

function WindowDots() {
  return (
    <div className="h-5 border-b border-[var(--color-border)] bg-[var(--color-surface-secondary)]/60 flex items-center px-2 gap-1 shrink-0">
      <span className="w-1.5 h-1.5 rounded-full bg-[#ff5f56]" />
      <span className="w-1.5 h-1.5 rounded-full bg-[#ffbd2e]" />
      <span className="w-1.5 h-1.5 rounded-full bg-[#27c93f]" />
    </div>
  );
}

// Landing page features showcase reflecting the real LearningRoom features
export default function FeaturesSection() {
  return (
    <section
      id="features"
      className="relative z-10 w-full px-4 sm:px-6 lg:px-8 py-16 sm:py-24 max-w-[1240px] mx-auto scroll-mt-16 overflow-x-clip"
      aria-label="Features showcase"
    >
      {/* Section Header */}
      <div className="text-center max-w-2xl mx-auto mb-14 sm:mb-18 relative">
        <div
          className="absolute -top-7 left-4 sm:left-12 text-amber-400 select-none pointer-events-none text-xl sm:text-2xl font-handwriting rotate-[-12deg] animate-float-slow"
          aria-hidden="true"
        >
          ⭐ <span className="text-sm font-bold opacity-80">☆</span>
        </div>
        <div
          className="absolute top-1 right-4 sm:right-16 text-slate-700 dark:text-slate-300 select-none pointer-events-none text-xl sm:text-2xl font-handwriting rotate-12 animate-float-medium"
          aria-hidden="true"
        >
          ☆ <span className="text-xs">✦</span>
        </div>

        <h2 className="font-heading text-3xl sm:text-4xl md:text-[44px] font-extrabold tracking-tight text-[var(--color-text-primary)] leading-[1.2] mb-3">
          The Features You Need <br className="hidden sm:inline" />
          <span>to </span>
          <span className="relative inline-block whitespace-nowrap">
            <span className="font-cursive font-bold italic tracking-normal text-5xl sm:text-6xl md:text-[64px] text-[var(--color-brand)] dark:text-[#a39aff] inline-block -rotate-2 px-1.5 drop-shadow-2xs">
              Keep Learning
            </span>
            <svg
              className="absolute -bottom-3 -left-1 w-[105%] h-4 text-[var(--color-brand)] dark:text-[#a39aff] pointer-events-none"
              viewBox="0 0 160 12"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M2 5C45 2 110 3 158 6" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M10 8C50 6 115 7 148 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity="0.85" />
            </svg>
          </span>
        </h2>

        <p className="text-[15px] sm:text-base text-[var(--color-text-secondary)] mt-4 leading-relaxed">
          Everything you need to run focused study sessions. <br className="hidden sm:inline" />
          Build your{' '}
          <span className="relative font-medium text-[var(--color-text-primary)]">
            shared studio
            <svg
              className="absolute -bottom-1 left-0 w-full h-1.5 text-[var(--color-text-primary)] pointer-events-none opacity-70"
              viewBox="0 0 80 6"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <path d="M2 3C25 1 55 2 78 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
          </span>
        </p>
      </div>

      {/* 6 Real Feature Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7 sm:gap-9">
        {/* Card 1: Shared Whiteboard & Live Chat */}
        <div className="relative group rounded-2xl bg-gradient-to-br from-[#f8f6ff] via-[#ffffff] to-[#ede9fe]/50 dark:from-[#232042] dark:via-[#1e1e24] dark:to-[#171720] border border-purple-200/70 dark:border-purple-900/40 hover:border-purple-300 dark:hover:border-purple-700/60 p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-visible">
          <div className="absolute -top-10 -left-10 w-36 h-36 bg-purple-300/20 dark:bg-purple-600/15 rounded-full blur-2xl pointer-events-none" />

          <div className="hidden sm:flex absolute -left-8 -top-5 items-center gap-1.5 font-handwriting font-bold text-base text-purple-950 dark:text-purple-200 select-none pointer-events-none animate-float-slow">
            <span className="-rotate-6">Sketch</span>
            <svg className="w-5 h-5 -rotate-12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 14c4 4 10 5 14 2" />
              <path d="M14 18l4-2-1-4" />
            </svg>
          </div>

          <div className="relative z-10">
            <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)] mb-1">
              Whiteboard & Live Chat
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3.5 leading-relaxed">
              Draw diagrams together on an Excalidraw canvas while chatting and reacting in real time.
            </p>

            <div className="relative w-full h-44 rounded-xl border border-purple-200/50 dark:border-purple-900/30 bg-[var(--color-surface)]/80 backdrop-blur-xs overflow-hidden flex flex-col shadow-xs">
              <WindowDots />
              <div className="relative flex-1 canvas-dots p-2.5 overflow-hidden flex items-center justify-between gap-2">
                {/* Shapes & Diagram preview */}
                <div className="flex flex-col gap-2 pl-1">
                  <div className="w-7 h-7 rounded-full bg-rose-300/90 dark:bg-rose-900/70 border border-rose-400" />
                  <div className="w-0 h-0 border-l-[12px] border-l-transparent border-r-[12px] border-r-transparent border-b-[20px] border-b-emerald-300 dark:border-b-emerald-800" />
                  <div className="w-6 h-6 rounded bg-amber-200 dark:bg-amber-800 border border-amber-300 rotate-6" />
                </div>

                {/* Live Chat Bubble Snippet */}
                <div className="flex-1 space-y-1.5 max-w-[175px]">
                  <div className="bg-[var(--color-surface)] border border-[var(--color-border)] rounded-lg px-2 py-1 text-[10px] shadow-2xs">
                    <span className="font-bold text-purple-600 dark:text-purple-300">Riya: </span>
                    Added the API flow!
                  </div>
                  <div className="ml-auto w-fit bg-[var(--color-brand)] text-white rounded-lg px-2 py-1 text-[10px] shadow-2xs">
                    Looks super clean 🚀
                  </div>
                </div>

                {/* Mini Toolbar */}
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-[var(--color-surface)] border border-[var(--color-border)] rounded-full px-2.5 py-0.5 text-[10px] shadow-xs text-[var(--color-text-secondary)]">
                  <span>✏️</span>
                  <span>◻️</span>
                  <span>T</span>
                  <span>🖼️</span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 font-handwriting font-bold text-base text-[var(--color-text-primary)] mt-3.5 animate-float-gentle">
            <span>Instant canvas sync</span>
          </div>
        </div>

        {/* Card 2: Google Meet-style Video & Screen Share */}
        <div className="relative group rounded-2xl bg-gradient-to-br from-[#ecfdf5] via-[#ffffff] to-[#d1fae5]/50 dark:from-[#064e3b]/70 dark:via-[#18231c] dark:to-[#121c16] border border-emerald-200/70 dark:border-emerald-900/40 hover:border-emerald-300 dark:hover:border-emerald-700/60 p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-visible">
          <div className="absolute -top-10 -right-10 w-36 h-36 bg-emerald-300/20 dark:bg-emerald-600/15 rounded-full blur-2xl pointer-events-none" />

          <div className="hidden sm:flex flex-col items-center absolute right-3 -top-7 font-handwriting font-bold text-base text-emerald-900 dark:text-emerald-200 select-none pointer-events-none animate-float-slow">
            <span>Present!</span>
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M12 4v14M6 12l6 6 6-6" />
            </svg>
          </div>

          <div className="relative z-10">
            <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)] mb-1">
              Meet-Style Video & Screen
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3.5 leading-relaxed">
              Responsive full-frame video grid, live screen sharing, and floating PiP over the whiteboard.
            </p>

            <div className="relative w-full h-44 rounded-xl border border-emerald-200/50 dark:border-emerald-900/30 bg-[#202124] overflow-hidden flex flex-col justify-between p-2.5 shadow-xs">
              <div className="flex-1 flex gap-2 min-h-0">
                {/* Main Screen Share Stage */}
                <div className="flex-1 rounded-lg bg-[#292A2D] border border-[#3C4043] relative flex flex-col items-center justify-center p-2">
                  <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full bg-[#8AB4F8] text-[#17191D] text-[9px] font-bold">
                    Presenting
                  </span>
                  <div className="w-full max-w-[110px] space-y-1.5 opacity-85">
                    <div className="h-2 bg-[#8AB4F8]/70 rounded-full w-3/4" />
                    <div className="h-1.5 bg-gray-500 rounded-full w-full" />
                    <div className="h-1.5 bg-gray-600 rounded-full w-5/6" />
                  </div>
                </div>

                {/* Participant Filmstrip */}
                <div className="w-16 flex flex-col gap-1.5">
                  <div className="flex-1 rounded-lg bg-[#3C4043] relative overflow-hidden">
                    <img
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=160&h=120&fit=crop&crop=faces&q=80"
                      alt="Participant video preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 rounded-lg bg-[#3C4043] relative overflow-hidden">
                    <img
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=160&h=120&fit=crop&crop=faces&q=80"
                      alt="Participant video preview"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              {/* Mini Meet Control Bar */}
              <div className="flex items-center justify-center gap-2 pt-2">
                <span className="w-6 h-6 rounded-full bg-[#3C4043] text-white flex items-center justify-center text-[10px]">🎤</span>
                <span className="w-6 h-6 rounded-full bg-[#3C4043] text-white flex items-center justify-center text-[10px]">📷</span>
                <span className="w-6 h-6 rounded-full bg-[#8AB4F8] text-[#17191D] flex items-center justify-center text-[10px]">🖥️</span>
                <span className="px-2 py-0.5 rounded-full bg-[#3C4043] text-[9px] font-semibold text-gray-200">
                  PiP
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-2 mt-3.5 animate-float-medium">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-emerald-300 dark:border-emerald-800/60 bg-[var(--color-surface)] text-xs font-semibold text-emerald-800 dark:text-emerald-300 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Full-frame HD calls & PiP</span>
            </div>
          </div>
        </div>

        {/* Card 3: Synchronized Pomodoro Timer */}
        <div className="relative group rounded-2xl bg-gradient-to-br from-[#fffbeb] via-[#ffffff] to-[#fef3c7]/50 dark:from-[#451a03]/60 dark:via-[#231e1a] dark:to-[#171513] border border-amber-200/70 dark:border-amber-900/40 hover:border-amber-300 dark:hover:border-amber-700/60 p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-visible">
          <div className="absolute -bottom-10 -left-10 w-36 h-36 bg-amber-300/20 dark:bg-amber-600/15 rounded-full blur-2xl pointer-events-none" />

          <div className="hidden sm:flex flex-col items-center absolute right-4 -top-7 font-handwriting font-bold text-base text-amber-950 dark:text-amber-200 select-none pointer-events-none animate-float-medium">
            <span>Stay synced</span>
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
              <path d="M12 4v14M6 12l6 6 6-6" />
            </svg>
          </div>

          <div className="relative z-10">
            <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)] mb-1">
              Synced Pomodoro Timer
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3.5 leading-relaxed">
              Run Focus and Break sprints with custom durations (1–180 min) and live chimes for everyone.
            </p>

            <div className="relative w-full h-44 rounded-xl border border-amber-200/50 dark:border-amber-900/30 bg-[var(--color-surface)]/85 backdrop-blur-xs overflow-hidden flex flex-col shadow-xs">
              <WindowDots />
              <div className="flex-1 p-3 flex flex-col items-center justify-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                  🔥 Focus Sprint • Running
                </span>
                <div className="font-mono text-3xl font-extrabold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                  25:00
                </div>
                <div className="flex items-center gap-1.5 flex-wrap justify-center">
                  <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface-secondary)] text-[10px] font-semibold">
                    25m
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-[var(--color-surface-secondary)] text-[10px] font-semibold">
                    50m
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                    ☕ 5m
                  </span>
                  <span className="px-2 py-0.5 rounded-md border border-dashed border-[var(--color-brand)]/50 text-[var(--color-brand)] text-[10px] font-semibold">
                    Custom
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 font-handwriting font-bold text-base text-amber-900 dark:text-amber-200 mt-3.5 animate-float-gentle">
            <span>Custom sprints & bell chime</span>
          </div>
        </div>

        {/* Card 4: Dedicated Doubt Board */}
        <div className="relative group rounded-2xl bg-gradient-to-br from-[#f0f9ff] via-[#ffffff] to-[#e0f2fe]/50 dark:from-[#172554] dark:via-[#1a202c] dark:to-[#121824] border border-sky-200/70 dark:border-sky-900/40 hover:border-sky-300 dark:hover:border-sky-700/60 p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-visible">
          <div className="absolute -top-10 -right-10 w-36 h-36 bg-sky-300/20 dark:bg-sky-600/15 rounded-full blur-2xl pointer-events-none" />

          <div className="hidden sm:flex flex-col items-center absolute -right-2 -top-7 font-handwriting font-bold text-base text-sky-950 dark:text-sky-200 select-none pointer-events-none animate-float-medium">
            <span>No doubt lost</span>
            <svg className="w-4 h-4 -rotate-45" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 14c4 4 10 5 14 2" />
              <path d="M14 18l4-2-1-4" />
            </svg>
          </div>

          <div className="relative z-10">
            <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)] mb-1">
              Dedicated Doubt Board
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3.5 leading-relaxed">
              Pin questions without interrupting focus, resolve them together, and see open counts on breaks.
            </p>

            <div className="relative w-full h-44 rounded-xl border border-sky-200/50 dark:border-sky-900/30 bg-[var(--color-surface)]/85 backdrop-blur-xs overflow-hidden flex flex-col shadow-xs">
              <WindowDots />
              <div className="flex-1 p-2.5 space-y-2 flex flex-col justify-center">
                <div className="p-2 rounded-lg bg-[var(--color-surface-secondary)] border border-[var(--color-border)] flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--color-text-primary)] truncate">
                      How does Dijkstra handle cycles?
                    </div>
                    <div className="text-[9.5px] text-[var(--color-text-secondary)]">Asked by Aarav</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-bold shrink-0">
                    Open
                  </span>
                </div>

                <div className="p-2 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-900/40 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[var(--color-text-primary)] line-through opacity-75 truncate">
                      Difference between TCP & UDP?
                    </div>
                    <div className="text-[9.5px] text-emerald-700 dark:text-emerald-300">Resolved by host</div>
                  </div>
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white text-[9px] font-bold shrink-0">
                    ✓ Done
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 font-handwriting font-bold text-base text-sky-900 dark:text-sky-200 mt-3.5 animate-float-slow">
            <span>Track & resolve in real time</span>
          </div>
        </div>

        {/* Card 5: Desk Status & Hand Raise */}
        <div className="relative group rounded-2xl bg-gradient-to-br from-[#fff1f2] via-[#ffffff] to-[#ffe4e6]/50 dark:from-[#4c0519]/60 dark:via-[#251c20] dark:to-[#181215] border border-rose-200/70 dark:border-rose-900/40 hover:border-rose-300 dark:hover:border-rose-700/60 p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-visible">
          <div className="absolute -top-10 -right-10 w-36 h-36 bg-rose-300/20 dark:bg-rose-600/15 rounded-full blur-2xl pointer-events-none" />

          <div className="hidden sm:block absolute right-12 top-2 select-none pointer-events-none animate-float-slow">
            <img src={burstLines} alt="" className="w-6 h-5 object-contain dark:invert" />
          </div>

          <div className="relative z-10">
            <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)] mb-1">
              Desk Status & Hand Raise
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3.5 leading-relaxed">
              Color-coded status signs show what you are doing, plus a hand-raise chime that lowers in 5s.
            </p>

            <div className="relative w-full h-44 rounded-xl border border-rose-200/50 dark:border-rose-900/30 bg-[var(--color-surface)]/85 backdrop-blur-xs p-3 flex flex-col justify-center gap-2 shadow-xs">
              <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[var(--color-surface-secondary)] border border-[var(--color-border)]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-blue-500 text-white flex items-center justify-center text-[11px] shrink-0">
                    💻
                  </span>
                  <span className="text-xs font-semibold truncate">Coding in IDE</span>
                </div>
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
              </div>

              <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-[var(--color-surface-secondary)] border border-[var(--color-border)]">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-full bg-emerald-500 text-white flex items-center justify-center text-[11px] shrink-0">
                    📖
                  </span>
                  <span className="text-xs font-semibold truncate">Reading Docs</span>
                </div>
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0" />
              </div>

              <div className="mx-auto px-3 py-1 rounded-full bg-amber-400 text-[#1F1F1F] text-[10.5px] font-extrabold shadow-xs flex items-center gap-1.5">
                <span>✋</span>
                <span>Ting! Hand raised (5s auto-lower)</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 font-handwriting font-bold text-base text-rose-900 dark:text-rose-200 mt-3.5 animate-float-slow">
            <span>Color signs & instant chime</span>
          </div>
        </div>

        {/* Card 6: Goals, Thumbnails & Private Rooms */}
        <div className="relative group rounded-2xl bg-gradient-to-br from-[#faf5ff] via-[#ffffff] to-[#f3e8ff]/60 dark:from-[#3b0764]/60 dark:via-[#211a28] dark:to-[#15121c] border border-fuchsia-200/70 dark:border-fuchsia-900/40 hover:border-fuchsia-300 dark:hover:border-fuchsia-700/60 p-5 sm:p-6 shadow-sm hover:shadow-lg transition-all duration-300 flex flex-col justify-between overflow-visible">
          <div className="absolute -top-10 -right-10 w-36 h-36 bg-fuchsia-300/20 dark:bg-fuchsia-600/15 rounded-full blur-2xl pointer-events-none" />

          <div className="hidden sm:block absolute -right-2 -top-4 px-3 py-1.5 bg-[#fef08a] dark:bg-[#786317] text-amber-950 dark:text-amber-100 rounded shadow-xs rotate-6 z-20 font-handwriting font-bold text-sm animate-float-slow">
            Celebrate!
          </div>

          <div className="relative z-10">
            <h3 className="font-heading text-lg font-bold text-[var(--color-text-primary)] mb-1">
              Goals & Custom Rooms
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)] mb-3.5 leading-relaxed">
              Track goals with high-five toasts, add custom 16:9 thumbnails, schedule rooms, and approve knocks.
            </p>

            <div className="relative w-full h-44 rounded-xl border border-fuchsia-200/50 dark:border-fuchsia-900/30 bg-[var(--color-surface)]/85 backdrop-blur-xs overflow-hidden flex flex-col shadow-xs">
              <WindowDots />
              <div className="flex-1 p-2.5 flex flex-col justify-center gap-2">
                {/* Goal Celebration Toast Preview */}
                <div className="px-2.5 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300/60 dark:border-amber-700/50 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10.5px] font-bold text-[var(--color-text-primary)] truncate">
                      🎉 Completed “Finish Trees”
                    </div>
                    <div className="text-[9px] text-[var(--color-text-secondary)]">Shared live in room</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[var(--color-brand)] text-white text-[9px] font-bold shrink-0">
                    🙌 Hi-5
                  </span>
                </div>

                {/* Room Controls Row */}
                <div className="grid grid-cols-2 gap-1.5 text-[10px] font-semibold">
                  <div className="px-2 py-1.5 rounded-lg bg-[var(--color-surface-secondary)] border border-[var(--color-border)] flex items-center gap-1.5">
                    <span>🔒</span>
                    <span className="truncate">Knock Queue</span>
                  </div>
                  <div className="px-2 py-1.5 rounded-lg bg-[var(--color-surface-secondary)] border border-[var(--color-border)] flex items-center gap-1.5">
                    <span>🖼️</span>
                    <span className="truncate">16:9 Thumbnail</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center gap-1.5 font-handwriting font-bold text-base text-fuchsia-900 dark:text-fuchsia-200 mt-3.5 animate-float-medium">
            <span>Schedule, host & track users</span>
          </div>
        </div>
      </div>
    </section>
  );
}
