import React, { useState } from 'react';
import ExcalidrawCanvas from '../canvas/ExcalidrawCanvas';
import SideChat from '../chat/SideChat';
import AvatarStack from '../common/AvatarStack';
import TactileStationery from './TactileStationery';
import { ChatBubbleIcon, ToolsGridIcon, VideoGridIcon } from '../common/Icons';

const MOCK_PEERS = [
  { id: '1', name: 'Rohan', label: 'R', bg: 'bg-blue-500 text-white', deskStatus: '💻 Coding in IDE' },
  { id: '2', name: 'Riya', label: 'R', bg: 'bg-emerald-500 text-white', deskStatus: '📖 Reading Docs' },
  { id: '3', name: 'Aarav', label: 'A', bg: 'bg-amber-500 text-white', deskStatus: '🧩 Solving Problems' },
];

const MOCK_TOOLS = [
  { id: 'timer', label: 'Timer', icon: '⏱️', body: '🔥 25:00 Focus sprint synced for all 3 members.' },
  { id: 'doubts', label: 'Doubts', icon: '❓', body: '1 open doubt: “How does Dijkstra handle cycles?”' },
  { id: 'status', label: 'Status', icon: '✨', body: 'Color signs: Blue = Coding, Green = Reading.' },
  { id: 'goals', label: 'Goals', icon: '🎯', body: '2/3 goals done — celebrate completions live!' },
];

// Clean interactive room preview matching the current live room layout
export default function FloatingMockup({ theme = 'light' }) {
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [activeTool, setActiveTool] = useState('timer');
  const [isVideoOpen, setIsVideoOpen] = useState(false);

  const selectedTool = MOCK_TOOLS.find((t) => t.id === activeTool) || MOCK_TOOLS[0];

  return (
    <div className="relative mx-auto w-full max-w-[960px] px-2 sm:px-4 py-8">
      {/* Pastel Sunset Ambient Aura Glow */}
      <div className="ambient-aura" aria-hidden="true" />

      {/* Surrounding Desk Stationery & Doodles */}
      <TactileStationery />

      {/* Floating Room Window */}
      <div className="relative z-10 w-full rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)] shadow-[var(--shadow-window)] overflow-hidden transition-all duration-300">
        {/* Clean Room Header mirroring the live RoomHeader */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-surface)]/95 backdrop-blur-xs select-none">
          {/* Left: Window Dots + Room Title + Code */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <div className="hidden xs:flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[#ff5f56]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#ffbd2e]" />
              <span className="w-2.5 h-2.5 rounded-full bg-[#27c93f]" />
            </div>
            <span className="font-heading font-bold text-xs sm:text-sm text-[var(--color-text-primary)] truncate">
              DSA Study Room
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[var(--color-surface-secondary)] border border-[var(--color-border)] text-[var(--color-brand)] shrink-0">
              #LR-4821
            </span>
          </div>

          {/* Center: Live badge + AvatarStack with status dots */}
          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[var(--color-surface-secondary)] border border-[var(--color-border)] text-[11px] font-medium text-[var(--color-text-secondary)]">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Live
            </span>
            <AvatarStack showLeadUser={false} avatars={MOCK_PEERS} size="sm" />
          </div>

          {/* Right: Clean Compact Room Toggles (Video, Tools, Chat) */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsVideoOpen((prev) => !prev)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                isVideoOpen
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
              }`}
              title="Toggle Meet-style Video PiP preview"
            >
              <VideoGridIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Video</span>
            </button>

            <button
              type="button"
              onClick={() => setIsToolsOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                isToolsOpen
                  ? 'bg-[var(--color-brand)] text-white'
                  : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
              }`}
              title="Toggle Study Tools preview"
            >
              <ToolsGridIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tools</span>
              <span
                className={`font-mono text-[10px] font-bold px-1.5 py-0.2 rounded-full ${
                  isToolsOpen ? 'bg-white/20 text-white' : 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                }`}
              >
                🔥 25:00
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsChatOpen((prev) => !prev)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all cursor-pointer ${
                isChatOpen
                  ? 'bg-[var(--color-brand)] text-white'
                  : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-primary)] hover:bg-[var(--color-surface-hover)]'
              }`}
              title="Toggle Side Chat"
            >
              <ChatBubbleIcon className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chat</span>
            </button>
          </div>
        </div>

        {/* Window Body: Spacious Full-Width Whiteboard Canvas + Optional Side Chat */}
        <div className="flex w-full h-[460px] sm:h-[500px] md:h-[520px] overflow-hidden relative">
          <main className="relative flex-1 h-full overflow-hidden" data-lenis-prevent>
            <ExcalidrawCanvas
              roomId="showcase-preview"
              theme={theme}
              isMockup={true}
              autoFocus={false}
            />

            {/* Floating Study Tools Popover Preview */}
            {isToolsOpen && (
              <div className="absolute top-3 right-3 z-30 w-64 rounded-2xl bg-[var(--color-surface)]/95 backdrop-blur-md border border-[var(--color-border)] shadow-xl p-3 space-y-2.5">
                <div className="grid grid-cols-4 gap-1">
                  {MOCK_TOOLS.map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => setActiveTool(tool.id)}
                      className={`py-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                        activeTool === tool.id
                          ? 'bg-[var(--color-brand)] text-white'
                          : 'bg-[var(--color-surface-secondary)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      {tool.icon}
                    </button>
                  ))}
                </div>
                <div className="rounded-xl bg-[var(--color-surface-secondary)] p-2.5 text-[11px] text-[var(--color-text-primary)] leading-relaxed">
                  <div className="font-bold mb-0.5">{selectedTool.label}</div>
                  <p className="text-[var(--color-text-secondary)]">{selectedTool.body}</p>
                </div>
              </div>
            )}

            {/* Floating Google Meet-style Video PiP Preview */}
            {isVideoOpen && (
              <div className="absolute bottom-3 left-3 z-30 w-52 rounded-2xl bg-[#202124]/95 border border-[#3C4043] p-2 shadow-2xl grid grid-cols-2 gap-1.5">
                <div className="relative aspect-video rounded-lg overflow-hidden bg-[#292A2D]">
                  <img
                    src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=180&h=120&fit=crop&crop=faces&q=80"
                    alt="Rohan video preview"
                    className="w-full h-full object-contain bg-[#18191D]"
                  />
                  <span className="absolute bottom-1 left-1 px-1 rounded bg-black/60 text-[8px] text-white">
                    Rohan
                  </span>
                </div>
                <div className="relative aspect-video rounded-lg overflow-hidden bg-[#292A2D]">
                  <img
                    src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=180&h=120&fit=crop&crop=faces&q=80"
                    alt="Riya video preview"
                    className="w-full h-full object-contain bg-[#18191D]"
                  />
                  <span className="absolute bottom-1 left-1 px-1 rounded bg-black/60 text-[8px] text-white">
                    Riya
                  </span>
                </div>
              </div>
            )}
          </main>

          {/* Optional Side Chat Panel (collapsed by default for a clean canvas) */}
          <SideChat isOpen={isChatOpen} onClose={() => setIsChatOpen(false)} floating={false} />
        </div>
      </div>
    </div>
  );
}
