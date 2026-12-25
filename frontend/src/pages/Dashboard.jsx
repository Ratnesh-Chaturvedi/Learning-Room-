import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { learningRoomLogo } from '../assets';
import RoomModal from '../components/room/RoomModal';
import HomeView from '../components/dashboard/HomeView';
import ActivityView from '../components/dashboard/ActivityView';
import ExploreView from '../components/dashboard/ExploreView';
import MyRoomsView from '../components/dashboard/MyRoomsView';
import SettingsView from '../components/dashboard/SettingsView';
import ThemeToggle from '../components/common/ThemeToggle';
import UserAvatar from '../components/common/UserAvatar';
import { useTheme } from '../context/ThemeContext';

const NAV_ITEMS = [
  {
    name: 'Home',
    path: '/dashboard',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    ),
  },
  {
    name: 'Explore',
    path: '/dashboard/explore',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.3-4.3" />
      </svg>
    ),
  },
  {
    name: 'My Rooms',
    path: '/dashboard/my-rooms',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    name: 'Activity',
    path: '/dashboard/activity',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
      </svg>
    ),
  },
  {
    name: 'Settings',
    path: '/dashboard/settings',
    icon: (
      <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

// Main dashboard layout with views and navigation
export default function Dashboard() {
  const { theme, toggleTheme: onToggleTheme } = useTheme();
  const { user } = useAuth();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState('join'); // 'join' | 'create'
  const [activeRoomCode, setActiveRoomCode] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('learningroom_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const mainScrollRef = useRef(null);
  const location = useLocation();
  const navigate = useNavigate();

  const toggleSidebarCollapsed = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('learningroom_sidebar_collapsed', String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  // Scroll main content area to top when changing dashboard views
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  // Determine active tab cleanly from location.pathname
  const getActiveTab = () => {
    const path = (location.pathname || '').toLowerCase();
    if (path.includes('/explore')) return 'Explore';
    if (path.includes('/my-rooms')) return 'My Rooms';
    if (path.includes('/activity')) return 'Activity';
    if (path.includes('/settings')) return 'Settings';
    return 'Home';
  };

  const activeTab = getActiveTab();

  // Close mobile drawer on Escape key
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [mobileMenuOpen]);

  const handleOpenJoin = (code = '') => {
    setModalMode('join');
    setActiveRoomCode(code);
    setIsModalOpen(true);
  };

  const handleOpenCreate = () => {
    setModalMode('create');
    setActiveRoomCode('');
    setIsModalOpen(true);
  };

  const isItemActive = (item) => {
    if (item.path === '/dashboard') {
      return location.pathname === '/dashboard' || location.pathname === '/dashboard/';
    }
    return location.pathname.startsWith(item.path);
  };

  const renderNavList = (collapsed = false) => (
    <nav className="space-y-1.5">
      {NAV_ITEMS.map((item) => {
        const active = isItemActive(item);
        return (
          <Link
            key={item.name}
            to={item.path}
            onClick={() => setMobileMenuOpen(false)}
            title={collapsed ? item.name : undefined}
            aria-label={item.name}
            className={`w-full flex items-center rounded-full text-sm font-semibold transition-all duration-200 ease-in-out ${
              collapsed ? 'justify-center px-0 py-2.5' : 'justify-between px-4 py-2.5'
            } ${
              active
                ? 'bg-[#EAE5FC] dark:bg-[#342D59] text-[#543FE3] dark:text-[#B6A8FF] shadow-xs'
                : 'text-[#4A4B53] dark:text-[#9B9DA8] hover:bg-[#F2EFE9] dark:hover:bg-[#1E2026] hover:text-[#18191E] dark:hover:text-[#FFFFFF]'
            }`}
          >
            <div className={`flex items-center min-w-0 ${collapsed ? 'justify-center' : 'gap-3'}`}>
              <span className={`shrink-0 ${active ? 'text-[#543FE3] dark:text-[#B6A8FF]' : 'text-[#676872] dark:text-[#888A96]'}`}>
                {item.icon}
              </span>
              <span
                className={`whitespace-nowrap overflow-hidden transition-[opacity,max-width] duration-200 ease-in-out ${
                  collapsed ? 'max-w-0 opacity-0' : 'max-w-[140px] opacity-100'
                }`}
              >
                {item.name}
              </span>
            </div>
            {!collapsed && active && (
              <span className="w-2 h-2 rounded-full bg-[#543FE3] dark:bg-[#B6A8FF] shrink-0" />
            )}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div
      data-lenis-prevent
      className="h-screen w-full bg-[#FAF8F5] dark:bg-[#121316] text-[#1E1F24] dark:text-[#EBEBF0] flex font-sans transition-colors duration-200 selection:bg-purple-200 overflow-hidden"
    >
      {/* Mobile sidebar drawer */}
      <div
        className={`fixed inset-0 z-50 lg:hidden transition-visibility duration-300 ${
          mobileMenuOpen ? 'pointer-events-auto visible' : 'pointer-events-none invisible'
        }`}
      >
        {/* Backdrop */}
        <div
          className={`fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300 ease-in-out ${
            mobileMenuOpen ? 'opacity-100' : 'opacity-0'
          }`}
          onClick={() => setMobileMenuOpen(false)}
        />

        {/* Sidebar panel */}
        <aside
          data-lenis-prevent
          className={`fixed top-0 bottom-0 left-0 w-72 max-w-[85vw] bg-[#FAF8F5] dark:bg-[#121316] h-full p-5 flex flex-col justify-between z-10 shadow-2xl border-r border-[#EDE8E1] dark:border-[#26282E] overflow-y-auto overflow-x-hidden select-none transform transition-transform duration-300 ease-in-out ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div>
            <div className="flex items-center justify-between mb-8">
              {/* Brand logo */}
              <Link
                to="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5 cursor-pointer group"
                title="Dashboard Home"
              >
                <img
                  src={learningRoomLogo}
                  alt="Learning Room Logo"
                  className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 drop-shadow-2xs"
                />
                <div className="font-heading font-extrabold text-[17px] leading-[1.08] text-[#17181C] dark:text-[#F3F4F6]">
                  Learning<br />Room<span className="text-[#543FE3]">.</span>
                </div>
              </Link>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors cursor-pointer"
                aria-label="Close menu"
              >
                ✕
              </button>
            </div>

            {renderNavList()}
          </div>
        </aside>
      </div>

      {/* Desktop collapsible sidebar */}
      <div className="relative hidden lg:flex flex-shrink-0 h-screen sticky top-0 z-30 group/sidebar">
        <aside
          className={`border-r border-[#EDE8E1] dark:border-[#26282E] flex flex-col justify-between h-full overflow-y-auto overflow-x-hidden select-none custom-scrollbar transition-[width,padding] duration-300 ease-in-out ${
            isSidebarCollapsed ? 'w-[76px] px-3 py-5' : 'w-60 px-5 py-6'
          }`}
        >
          <div className="space-y-6">
            {/* Brand logo */}
            <Link
              to="/dashboard"
              className={`flex items-center cursor-pointer group ${
                isSidebarCollapsed ? 'justify-center' : 'gap-2.5 px-1'
              }`}
              title="Dashboard Home"
            >
              <img
                src={learningRoomLogo}
                alt="Learning Room Logo"
                className="w-8 h-8 sm:w-9 sm:h-9 object-contain shrink-0 group-hover:scale-105 transition-transform drop-shadow-2xs"
              />
              <div
                className={`font-heading font-extrabold text-[17px] leading-[1.08] tracking-tight text-[#17181C] dark:text-[#F3F4F6] whitespace-nowrap overflow-hidden transition-[opacity,max-width] duration-200 ease-in-out ${
                  isSidebarCollapsed ? 'max-w-0 opacity-0' : 'max-w-[140px] opacity-100'
                }`}
              >
                Learning<br />Room<span className="text-[#543FE3]">.</span>
              </div>
            </Link>

            {renderNavList(isSidebarCollapsed)}
          </div>
        </aside>

        {/* Subtle right-boundary hover rail highlighting the collapse edge */}
        <div
          onClick={toggleSidebarCollapsed}
          aria-hidden="true"
          className="absolute inset-y-0 -right-2 w-4 cursor-pointer flex items-center justify-center group-hover/sidebar:bg-[#543FE3]/5 transition-colors duration-200"
        >
          <div className="h-full w-px bg-transparent group-hover/sidebar:bg-[#543FE3]/40 transition-colors duration-200" />
        </div>

        {/* Floating Collapse / Expand Arrow Button on Sidebar Right Boundary */}
        <button
          type="button"
          onClick={toggleSidebarCollapsed}
          aria-expanded={!isSidebarCollapsed}
          aria-label={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={isSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3.5 top-1/2 -translate-y-1/2 z-40 w-7 h-7 rounded-full bg-white dark:bg-[#1E2026] border border-[#DDD7CE] dark:border-[#343742] shadow-md flex items-center justify-center text-[#4A4B53] dark:text-[#D5D6DD] hover:text-[#543FE3] dark:hover:text-[#B6A8FF] hover:border-[#543FE3] hover:scale-105 opacity-0 group-hover/sidebar:opacity-100 focus-visible:opacity-100 transition-all duration-200 cursor-pointer"
        >
          <svg
            className={`w-3.5 h-3.5 transition-transform duration-300 ease-in-out ${
              isSidebarCollapsed ? 'rotate-180' : ''
            }`}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      </div>

      {/* Main scrollable content */}
      <div
        ref={mainScrollRef}
        id="dashboard-main-scroll"
        data-lenis-prevent
        className="flex-1 flex flex-col h-screen overflow-y-auto overflow-x-hidden min-w-0 relative custom-scrollbar overscroll-contain"
      >
        {/* Sticky top navbar */}
        <header className="px-5 sm:px-6 py-3.5 flex items-center justify-between lg:justify-end gap-3 sm:gap-4 border-b border-[#EDE8E1] dark:border-[#26282E]/50 sticky top-0 bg-[#FAF8F5]/90 dark:bg-[#121316]/90 backdrop-blur-md z-30 flex-shrink-0">
          {/* Mobile Menu Hamburger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden p-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-[#EFECE6] dark:hover:bg-[#23252E] transition-colors flex-shrink-0 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>

          {/* Right Header Controls: Theme Toggle, User Avatar */}
          <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0">

            {/* Theme Toggle Pill Capsule */}
            <ThemeToggle />

            {/* User Avatar Circle - Click to open Settings */}
            <button
              type="button"
              onClick={() => navigate('/dashboard/settings')}
              className="relative rounded-full ring-2 ring-purple-300 dark:ring-purple-700 hover:ring-[#543FE3] transition-all cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#543FE3]"
              title="Go to Settings"
              aria-label="Go to Settings"
            >
              <UserAvatar
                src={user?.avatar}
                name={user?.name || 'User'}
                className="w-9 h-9 rounded-full shadow-2xs"
                fallbackBg="bg-[#543FE3] text-white font-bold"
              />
            </button>
          </div>
        </header>

        {/* Dynamic Dashboard Views based on current path */}
        {activeTab === 'Explore' ? (
          <div className="flex-1 p-5 sm:p-6 lg:p-7">
            <ExploreView
              onOpenRoom={handleOpenJoin}
              onOpenCreateRoom={handleOpenCreate}
            />
          </div>
        ) : activeTab === 'My Rooms' ? (
          <div className="flex-1 p-5 sm:p-6 lg:p-7">
            <MyRoomsView
              onOpenRoom={handleOpenJoin}
              onOpenCreateRoom={handleOpenCreate}
            />
          </div>
        ) : activeTab === 'Activity' ? (
          <div className="flex-1 p-5 sm:p-6 lg:p-7">
            <ActivityView onOpenRoom={handleOpenJoin} onOpenCreateRoom={handleOpenCreate} />
          </div>
        ) : activeTab === 'Settings' ? (
          <div className="flex-1 p-5 sm:p-6 lg:p-7">
            <SettingsView theme={theme} onToggleTheme={onToggleTheme} />
          </div>
        ) : (
          <HomeView
            onOpenJoin={handleOpenJoin}
            onOpenCreate={handleOpenCreate}
          />
        )}
      </div>

      {/* Persistent Room Creation/Joining Modal */}
      {isModalOpen && (
        <RoomModal
          isOpen={isModalOpen}
          onClose={() => setIsModalOpen(false)}
          mode={modalMode}
          initialCode={activeRoomCode}
        />
      )}
    </div>
  );
}
