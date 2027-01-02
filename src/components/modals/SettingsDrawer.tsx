import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Chip } from '../ui/Chip';
import { useAuth } from '../../contexts/AuthContext';
import { useData } from '../../contexts/DataContext';
import { useTheme } from '../../contexts/ThemeContext';
import { friendlyAuthError } from '../../lib/firebase';
import type { ThemePreference, WeekStart } from '../../types';

interface SettingsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsDrawer({ open, onClose }: SettingsDrawerProps) {
  const { reauthAndDeleteAccount, updateAuthDisplayName } = useAuth();
  const {
    profile,
    updateProfile,
    isEmptyAccount,
    loadSampleData,
    exportAllData,
    deleteAllUserData,
  } = useData();
  const { preference, surface, setSurface } = useTheme();
  const navigate = useNavigate();

  const [displayNameDraft, setDisplayNameDraft] = useState(profile.displayName ?? '');
  const [nameSaving, setNameSaving] = useState(false);
  const [nameSaved, setNameSaved] = useState(false);
  const [sampleLoading, setSampleLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [deleteStep, setDeleteStep] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (open) {
      setDisplayNameDraft(profile.displayName ?? '');
      setNameSaved(false);
    }
  }, [open, profile.displayName]);

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = displayNameDraft.trim();
    setNameSaving(true);
    setNameSaved(false);
    try {
      await updateProfile({ displayName: trimmed });
      await updateAuthDisplayName(trimmed);
      setNameSaved(true);
    } finally {
      setNameSaving(false);
    }
  };

  const handleThemeChange = (next: ThemePreference) => {
    updateProfile({ theme: next }).catch(() => {});
  };

  const handleWeekStartChange = (next: WeekStart) => {
    updateProfile({ weekStart: next }).catch(() => {});
  };

  const handleStreakMinChange = (deltaMin: number) => {
    const currentMin = Math.round(profile.streakMinSec / 60);
    const nextMin = Math.max(5, Math.min(240, currentMin + deltaMin));
    updateProfile({ streakMinSec: nextMin * 60 }).catch(() => {});
  };

  const handleNotificationsToggle = async () => {
    const next = !profile.notifyOnBlockEnd;
    if (next && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try {
        await Notification.requestPermission();
      } catch {
        // fail silently
      }
    }
    await updateProfile({ notifyOnBlockEnd: next });
  };

  const handleExport = () => {
    const json = exportAllData();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `eternity-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage('Export downloaded.');
  };

  const handleLoadSample = async () => {
    setSampleLoading(true);
    setMessage('');
    try {
      await loadSampleData();
      setMessage('Sample study data loaded.');
      onClose();
    } catch {
      setMessage('Could not load sample data.');
    } finally {
      setSampleLoading(false);
    }
  };

  const handleDeleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeleteError('');
    if (!deletePassword) {
      setDeleteError('Enter your password to confirm.');
      return;
    }
    setDeleting(true);
    try {
      await reauthAndDeleteAccount(deletePassword, deleteAllUserData);
      onClose();
      navigate('/login', { replace: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setDeleteError(friendlyAuthError(code));
    } finally {
      setDeleting(false);
    }
  };

  const resetAndClose = () => {
    setDeleteStep(false);
    setDeletePassword('');
    setDeleteError('');
    setMessage('');
    onClose();
  };

  return (
    <Modal open={open} onClose={resetAndClose} title="Settings">
      <div className="flex flex-col gap-gutter-lg">
        {/* Display Name */}
        <section className="flex flex-col gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
          <label
            htmlFor="settings-display-name"
            className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant"
          >
            Display name
          </label>
          <form onSubmit={handleSaveName} className="flex items-center gap-gutter-sm">
            <input
              id="settings-display-name"
              type="text"
              value={displayNameDraft}
              onChange={(e) => {
                setDisplayNameDraft(e.target.value);
                setNameSaved(false);
              }}
              placeholder="Your name"
              maxLength={60}
              className="flex-1 min-w-0 rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2 placeholder:text-on-surface-variant focus:border-primary focus:ring-0"
            />
            <Button type="submit" variant="secondary" size="sm" loading={nameSaving}>
              Save
            </Button>
          </form>
          {nameSaved ? (
            <p className="font-body text-body-sm text-on-surface-variant">Name saved.</p>
          ) : null}
        </section>

        {/* Theme */}
        <section className="flex flex-col gap-gutter-sm">
          <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            Theme
          </h3>
          <div className="flex flex-wrap gap-gutter-xs">
            {(['system', 'light', 'dark'] as ThemePreference[]).map((opt) => (
              <Chip
                key={opt}
                active={preference === opt}
                onClick={() => handleThemeChange(opt)}
              >
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </Chip>
            ))}
          </div>
        </section>

        {/* Surface style */}
        <section className="flex flex-col gap-gutter-sm">
          <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            Surface style
          </h3>
          <div className="flex flex-wrap gap-gutter-xs">
            <Chip active={surface === 'flat'} onClick={() => setSurface('flat')}>
              Classic
            </Chip>
            <Chip active={surface === 'glass'} onClick={() => setSurface('glass')}>
              Liquid Glass
            </Chip>
          </div>
        </section>

        {/* Week starts on */}
        <section className="flex flex-col gap-gutter-sm">
          <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            Week starts on
          </h3>
          <div className="flex flex-wrap gap-gutter-xs">
            {(['monday', 'sunday'] as WeekStart[]).map((opt) => (
              <Chip
                key={opt}
                active={profile.weekStart === opt}
                onClick={() => handleWeekStartChange(opt)}
              >
                {opt === 'monday' ? 'Monday' : 'Sunday'}
              </Chip>
            ))}
          </div>
        </section>

        {/* Streak minimum */}
        <section className="flex items-center justify-between gap-gutter-md">
          <div>
            <h3 className="font-label text-label-lg text-on-surface">Streak minimum</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Daily floor required to extend your streak.
            </p>
          </div>
          <div className="flex items-center gap-gutter-xs shrink-0">
            <Button
              variant="icon"
              size="sm"
              aria-label="Decrease streak minimum"
              onClick={() => handleStreakMinChange(-5)}
              icon="remove"
            />
            <span className="font-mono text-mono-md tabular-nums w-12 text-center">
              {Math.round(profile.streakMinSec / 60)}m
            </span>
            <Button
              variant="icon"
              size="sm"
              aria-label="Increase streak minimum"
              onClick={() => handleStreakMinChange(5)}
              icon="add"
            />
          </div>
        </section>

        {/* Browser notifications */}
        <section className="flex items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant">
          <div>
            <h3 className="font-label text-label-lg text-on-surface">Browser notifications</h3>
            <p className="font-body text-body-sm text-on-surface-variant">
              Optional alert when a focus block finishes.
            </p>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={profile.notifyOnBlockEnd}
            onClick={handleNotificationsToggle}
            className={`w-11 h-6 rounded-full border transition-colors duration-state-change relative shrink-0 ${
              profile.notifyOnBlockEnd
                ? 'bg-primary border-primary'
                : 'bg-surface-container-high border-outline-variant'
            }`}
          >
            <span
              className={`block w-4 h-4 rounded-full transition-transform duration-state-change absolute top-[3px] ${
                profile.notifyOnBlockEnd
                  ? 'translate-x-[23px] bg-on-primary'
                  : 'translate-x-[3px] bg-on-surface-variant'
              }`}
            />
          </button>
        </section>

        {/* Data actions */}
        <section className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <h3 className="font-mono text-mono-sm uppercase tracking-widest text-on-surface-variant">
            Data
          </h3>
          <div className="flex flex-wrap gap-gutter-sm">
            <Button variant="secondary" size="sm" icon="download" onClick={handleExport}>
              Export my data
            </Button>
            {isEmptyAccount ? (
              <Button
                variant="secondary"
                size="sm"
                icon="auto_awesome"
                loading={sampleLoading}
                onClick={handleLoadSample}
              >
                Load sample data
              </Button>
            ) : null}
          </div>
          {message ? (
            <p className="font-body text-body-sm text-on-surface-variant">{message}</p>
          ) : null}
        </section>

        {/* Delete account */}
        <section className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          {!deleteStep ? (
            <div className="flex items-center justify-between gap-gutter-md">
              <div>
                <h3 className="font-label text-label-lg text-on-surface">Delete account</h3>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Permanently remove your account and study history.
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setDeleteStep(true)}>
                Delete
              </Button>
            </div>
          ) : (
            <form onSubmit={handleDeleteAccount} className="flex flex-col gap-gutter-sm">
              <p className="font-body text-body-sm text-error">
                This permanently deletes all subjects, sessions, revision topics, and your login.
                Enter your password to confirm.
              </p>
              <label htmlFor="delete-confirm-password" className="sr-only">
                Password
              </label>
              <input
                id="delete-confirm-password"
                type="password"
                placeholder="Current password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                autoComplete="current-password"
                className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2 focus:border-primary focus:ring-0"
              />
              {deleteError ? (
                <p role="alert" className="font-body text-body-sm text-error">
                  {deleteError}
                </p>
              ) : null}
              <div className="flex items-center gap-gutter-sm">
                <Button type="submit" variant="danger" size="sm" loading={deleting}>
                  Confirm deletion
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDeleteStep(false);
                    setDeletePassword('');
                    setDeleteError('');
                  }}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </section>
      </div>
    </Modal>
  );
}
