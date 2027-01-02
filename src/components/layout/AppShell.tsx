import React, { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Icon } from '../ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useTheme } from '../../contexts/ThemeContext';
import { isFirebaseConfigured } from '../../lib/firebase';
import { formatShortDate } from '../../lib/dates';
import { computeStreak } from '../../lib/stats';
import { SettingsDrawer } from '../modals/SettingsDrawer';

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: 'home', end: true },
  { to: '/focus', label: 'Focus', icon: 'timer', end: false },
  { to: '/goals', label: 'Goals', icon: 'flag', end: false },
  { to: '/progress', label: 'Progress', icon: 'calendar_month', end: false },
  { to: '/revision', label: 'Revision', icon: 'autorenew', end: false },
  { to: '/subjects', label: 'Subjects', icon: 'menu_book', end: false },
];

const MOBILE_PILL_ITEMS = NAV_ITEMS.filter((item) => item.to !== '/focus');

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, signOut, resendVerification } = useAuth();
  const {
    profile,
    sessions,
    todayStr,
    activeElapsedSec,
    updateProfile,
    isOffline,
    announcement,
    clearAnnouncement,
  } = useData();
  const { resolved, toggleLightDark, surface, toggleSurface } = useTheme();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [verifyBannerDismissed, setVerifyBannerDismissed] = useState(false);
  const [previewBannerDismissed, setPreviewBannerDismissed] = useState(false);
  const [verifySent, setVerifySent] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const streak = useMemo(
    () => computeStreak(sessions, todayStr, profile.streakMinSec, activeElapsedSec),
    [sessions, todayStr, profile.streakMinSec, activeElapsedSec]
  );

  useEffect(() => {
    if (!menuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!announcement) return;
    const t = window.setTimeout(clearAnnouncement, 4000);
    return () => window.clearTimeout(t);
  }, [announcement, clearAnnouncement]);

  const handleToggleTheme = () => {
    const nextPref = toggleLightDark();
    updateProfile({ theme: nextPref }).catch(() => {});
  };

  const handleSignOut = async () => {
    setMenuOpen(false);
    await signOut();
    navigate('/login', { replace: true });
  };

  const handleResendVerify = async () => {
    try {
      await resendVerification();
      setVerifySent(true);
    } catch {
      // ignore silently
    }
  };

  const showVerifyBanner = Boolean(user && !user.emailVerified && !verifyBannerDismissed);
  const showPreviewBanner = import.meta.env.DEV && !isFirebaseConfigured && !previewBannerDismissed;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-surface text-on-surface transition-colors duration-state-change">
      {/* Live announcements (block completion, saved actions) */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {announcement}
      </div>

      {/* Top Bar (Desktop 768px+ matches home_desktop; Mobile <768px matches home_mobile) */}
      <header className="border-b border-outline-variant bg-surface sticky top-0 z-30">
        <div className="max-w-[1040px] mx-auto px-gutter-md lg:px-gutter-lg py-gutter-sm md:py-gutter-md flex items-center justify-between gap-1.5 lg:gap-4">
          {/* Logo */}
          <NavLink to="/" className="inline-flex items-center shrink-0 rounded-sm py-1">
            <span className="font-wordmark text-[13px] lg:text-[16px] font-medium uppercase tracking-[0.20em] lg:tracking-[0.22em] text-on-surface leading-none">
              Eternity
            </span>
          </NavLink>

          {/* Desktop 6-tab Navigation */}
          <nav aria-label="Primary workspace navigation" className="hidden md:block shrink-0">
            <div className="inline-flex items-center gap-0.5 lg:gap-1">
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1 lg:gap-1.5 rounded-full px-1.5 lg:px-3 py-1.5 font-label text-[12px] leading-[16px] lg:text-[13px] lg:leading-[18px] transition-colors duration-state-change whitespace-nowrap ${
                      isActive
                        ? 'bg-surface-variant text-primary'
                        : 'text-on-surface-variant hover:bg-surface-container'
                    }`
                  }
                >
                  <Icon name={item.icon} size={16} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </nav>

          {/* Right Utilities */}
          <div className="flex items-center gap-1 lg:gap-2 shrink-0">
            <div
              className="inline-flex items-center gap-1 rounded-full bg-surface-container-low border border-outline-variant px-2 lg:px-2.5 py-1"
              aria-label={`Current streak: ${streak} days`}
            >
              <Icon
                name="local_fire_department"
                size={15}
                className={streak > 0 ? 'text-secondary' : 'text-on-surface-variant'}
              />
              <span className="font-mono text-mono-sm text-on-surface tabular-nums">
                {streak}d
              </span>
            </div>

            <span className="hidden min-[360px]:inline md:hidden lg:inline font-body text-body-sm text-on-surface-variant tabular-nums whitespace-nowrap">
              {formatShortDate(todayStr)}
            </span>

            <button
              type="button"
              onClick={toggleSurface}
              aria-pressed={surface === 'glass'}
              aria-label={
                surface === 'glass'
                  ? 'Switch back to classic flat style'
                  : 'Preview Liquid Glass style'
              }
              title={
                surface === 'glass'
                  ? 'Back to Classic (1 click)'
                  : 'Try Liquid Glass'
              }
              className={`tap-target w-8 h-8 rounded-full border flex items-center justify-center transition-colors duration-state-change ${
                surface === 'glass'
                  ? 'bg-primary text-on-primary border-primary'
                  : 'bg-surface-container-lowest md:bg-surface-container-low border-outline-variant text-on-surface md:text-on-surface-variant hover:border-primary'
              }`}
            >
              <Icon name="water_drop" size={16} />
            </button>

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={resolved === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="tap-target w-8 h-8 rounded-full bg-surface-container-lowest md:bg-surface-container-low border border-outline-variant text-on-surface md:text-on-surface-variant hover:border-primary flex items-center justify-center transition-colors duration-state-change"
            >
              <Icon name={resolved === 'dark' ? 'light_mode' : 'dark_mode'} size={16} />
            </button>

            <div className="relative" ref={menuRef}>
              <button
                type="button"
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Account menu"
                className="tap-target w-8 h-8 rounded-full bg-surface-container-lowest md:bg-surface-container-low border border-outline-variant text-on-surface md:text-on-surface-variant hover:border-primary flex items-center justify-center transition-colors duration-state-change"
              >
                <Icon name="person" size={16} />
              </button>

              {menuOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-52 rounded-md bg-surface-container-lowest border border-outline-variant p-1.5 z-40 animate-sheet-in"
                >
                  {user?.email ? (
                    <div className="px-3 py-2 border-b border-outline-variant mb-1">
                      <p className="font-body text-body-sm text-on-surface-variant truncate">
                        {user.email}
                      </p>
                    </div>
                  ) : null}
                  <button
                    role="menuitem"
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSettingsOpen(true);
                    }}
                    className="w-full flex items-center gap-gutter-sm px-3 py-2.5 min-h-[40px] rounded font-body text-body-md text-on-surface hover:bg-surface-container text-left transition-colors duration-state-change"
                  >
                    <Icon name="settings" size={17} className="text-on-surface-variant" />
                    <span>Settings</span>
                  </button>
                  <button
                    role="menuitem"
                    type="button"
                    onClick={handleSignOut}
                    className="w-full flex items-center gap-gutter-sm px-3 py-2.5 min-h-[40px] rounded font-body text-body-md text-on-surface hover:bg-surface-container text-left transition-colors duration-state-change"
                  >
                    <Icon name="logout" size={17} className="text-on-surface-variant" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </header>

      {/* Calm Status Banners */}
      {isOffline ? (
        <div className="max-w-[1040px] w-full mx-auto px-gutter-md md:px-gutter-lg pt-gutter-md">
          <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex items-center gap-gutter-sm font-body text-body-sm text-on-surface-variant">
            <Icon name="cloud_off" size={16} />
            <span>You are offline. Changes will sync when your connection returns.</span>
          </div>
        </div>
      ) : null}

      {showPreviewBanner ? (
        <div className="max-w-[1040px] w-full mx-auto px-gutter-md lg:px-gutter-lg pt-gutter-md">
          <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm font-body text-body-sm text-on-surface-variant">
            <span>
              Preview mode with in-memory sample data. Add Firebase keys in <code className="font-mono text-mono-sm">.env</code> to enable accounts and sync.
            </span>
            <button
              type="button"
              onClick={() => setPreviewBannerDismissed(true)}
              aria-label="Dismiss preview notice"
              className="tap-target w-7 h-7 rounded-full hover:bg-surface-container flex items-center justify-center"
            >
              <Icon name="close" size={15} />
            </button>
          </div>
        </div>
      ) : null}

      {showVerifyBanner ? (
        <div className="max-w-[1040px] w-full mx-auto px-gutter-md md:px-gutter-lg pt-gutter-md">
          <div className="rounded bg-surface-container-low border border-outline-variant px-gutter-md py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-sm font-body text-body-sm text-on-surface-variant">
            <span>
              Verify your email address ({user?.email}).
              {verifySent ? ' Sent a fresh link.' : ''}
            </span>
            <div className="flex items-center gap-gutter-sm">
              {!verifySent ? (
                <button
                  type="button"
                  onClick={handleResendVerify}
                  className="font-label text-label-md text-on-surface hover:underline underline-offset-4"
                >
                  Resend email
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => setVerifyBannerDismissed(true)}
                aria-label="Dismiss verification notice"
                className="tap-target w-7 h-7 rounded-full hover:bg-surface-container flex items-center justify-center"
              >
                <Icon name="close" size={15} />
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Main Content */}
      <main className="flex-1 max-w-[1040px] w-full mx-auto px-gutter-md lg:px-gutter-lg py-gutter-lg md:py-gutter-xl pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-gutter-xl flex flex-col">
        {children}
      </main>

      {/* Mobile Floating Rounded Pill Dock + Focus Orb (<768px) */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-[max(12px,env(safe-area-inset-bottom))] inset-x-2 min-[370px]:inset-x-3 z-30 pointer-events-none flex items-center justify-center gap-1.5 min-[370px]:gap-2"
      >
        {/* Main rounded pill containing 5 tabs */}
        <div
          data-mobile-dock
          className="pointer-events-auto flex-1 max-w-[380px] rounded-full bg-surface-container-lowest border border-outline-variant p-1 min-[370px]:p-1.5 grid grid-cols-5 gap-0.5"
        >
          {MOBILE_PILL_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[46px] rounded-full transition-colors duration-state-change min-w-0 px-0.5 ${
                  isActive
                    ? 'text-primary bg-surface-variant'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`
              }
            >
              <Icon name={item.icon} size={19} />
              <span className="font-label text-[9.5px] min-[370px]:text-[10.5px] leading-tight tracking-tight truncate max-w-full">
                {item.label}
              </span>
            </NavLink>
          ))}
        </div>

        {/* Detached circular Focus timer orb */}
        <NavLink
          to="/focus"
          data-mobile-orb
          aria-label="Focus"
          className={({ isActive }) =>
            `pointer-events-auto w-[54px] h-[54px] min-[370px]:w-[58px] min-[370px]:h-[58px] rounded-full border flex flex-col items-center justify-center shrink-0 transition-colors duration-state-change ${
              isActive
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest text-on-surface border-outline-variant'
            }`
          }
        >
          <Icon name="timer" size={22} />
        </NavLink>
      </nav>

      <SettingsDrawer open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
