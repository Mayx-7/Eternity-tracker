import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { friendlyAuthError } from '../lib/firebase';
import { Button, Icon } from '../components/ui/Button';

function AuthCardShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[100dvh] bg-surface text-on-surface flex flex-col items-center justify-center p-gutter-lg">
      <div className="w-full max-w-[400px] rounded-lg bg-surface-container-lowest border border-outline-variant p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex items-center">
          <span className="font-wordmark text-[18px] font-medium uppercase tracking-[0.26em] text-on-surface leading-none">
            Eternity
          </span>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">{title}</h1>
          {subtitle ? (
            <p className="font-body text-body-md text-on-surface-variant">{subtitle}</p>
          ) : null}
        </div>

        {children}
      </div>
    </div>
  );
}

function PasswordInput({
  id,
  label,
  value,
  onChange,
  autoComplete,
  error,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  autoComplete: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-label text-label-md text-on-surface">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          autoComplete={autoComplete}
          required
          className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 pr-11 focus:border-primary focus:ring-0"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full text-on-surface-variant hover:text-on-surface flex items-center justify-center"
        >
          <Icon name={visible ? 'visibility_off' : 'visibility'} size={18} />
        </button>
      </div>
      {error ? <p className="font-body text-body-sm text-error">{error}</p> : null}
    </div>
  );
}

export function LoginPage() {
  const { user, signIn, configured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim()) {
      setError('Enter your email address.');
      return;
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await signIn(email, password);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setError(friendlyAuthError(code));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell title="Welcome back" subtitle="Sign in to continue your focus rhythm.">
      {!configured ? (
        <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
          <p className="font-label text-label-md text-on-surface">Firebase setup required</p>
          <p className="font-body text-body-sm text-on-surface-variant">
            Add your Firebase keys to a <code className="font-mono text-mono-sm">.env</code> file
            (see <code className="font-mono text-mono-sm">.env.example</code> and README.md), then
            restart the dev server.
          </p>
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="login-email" className="font-label text-label-md text-on-surface">
            Email
          </label>
          <input
            id="login-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
          />
        </div>

        <PasswordInput
          id="login-password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
        />

        {error ? (
          <p role="alert" className="font-body text-body-sm text-error">
            {error}
          </p>
        ) : null}

        <Button type="submit" loading={submitting} disabled={!configured} className="w-full mt-1">
          Sign in
        </Button>
      </form>

      <div className="flex items-center justify-between text-body-sm text-on-surface-variant pt-gutter-xs border-t border-outline-variant">
        <Link to="/forgot" className="hover:text-on-surface underline-offset-4 hover:underline">
          Forgot password
        </Link>
        <Link
          to="/signup"
          state={{ from }}
          className="hover:text-on-surface underline-offset-4 hover:underline"
        >
          Create account
        </Link>
      </div>
    </AuthCardShell>
  );
}

export function SignupPage() {
  const { user, signUp, configured } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from || '/';

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Use a password with at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await signUp(email, password, name);
      navigate(from, { replace: true });
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setError(friendlyAuthError(code));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Create your account"
      subtitle="Your study history syncs across phone and desktop."
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-name" className="font-label text-label-md text-on-surface">
            First name
          </label>
          <input
            id="signup-name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            autoComplete="given-name"
            maxLength={60}
            className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="signup-email" className="font-label text-label-md text-on-surface">
            Email
          </label>
          <input
            id="signup-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
            className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
          />
        </div>

        <PasswordInput
          id="signup-password"
          label="Password (8+ characters)"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
        />

        {error ? (
          <p role="alert" className="font-body text-body-sm text-error">
            {error}
          </p>
        ) : null}

        <Button type="submit" loading={submitting} disabled={!configured} className="w-full mt-1">
          Create account
        </Button>
      </form>

      <div className="flex items-center justify-center text-body-sm text-on-surface-variant pt-gutter-xs border-t border-outline-variant">
        <span>Already have an account?&nbsp;</span>
        <Link
          to="/login"
          state={{ from }}
          className="text-on-surface hover:underline underline-offset-4"
        >
          Sign in
        </Link>
      </div>
    </AuthCardShell>
  );
}

export function ForgotPasswordPage() {
  const { resetPassword, configured } = useAuth();
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!email.trim() || !email.includes('@')) {
      setError('Enter a valid email address.');
      return;
    }
    setSubmitting(true);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      setError(friendlyAuthError(code));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthCardShell
      title="Reset password"
      subtitle="Enter your email and we will send a reset link."
    >
      {sent ? (
        <div className="flex flex-col gap-gutter-md">
          <div className="rounded bg-surface-container-low border border-outline-variant p-gutter-md">
            <p className="font-body text-body-md text-on-surface">
              If an account exists for <span className="font-mono text-mono-sm">{email}</span>, a
              reset link is on its way.
            </p>
          </div>
          <Link to="/login" className="w-full">
            <Button variant="secondary" className="w-full">
              Back to sign in
            </Button>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col gap-gutter-md" noValidate>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="forgot-email" className="font-label text-label-md text-on-surface">
              Email
            </label>
            <input
              id="forgot-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              required
              className="w-full rounded bg-surface border border-outline-variant text-on-surface font-body text-body-md px-3 py-2.5 focus:border-primary focus:ring-0"
            />
          </div>

          {error ? (
            <p role="alert" className="font-body text-body-sm text-error">
              {error}
            </p>
          ) : null}

          <Button type="submit" loading={submitting} disabled={!configured} className="w-full">
            Send reset link
          </Button>
        </form>
      )}

      <div className="flex items-center justify-center text-body-sm text-on-surface-variant pt-gutter-xs border-t border-outline-variant">
        <Link to="/login" className="hover:text-on-surface underline-offset-4 hover:underline">
          Back to sign in
        </Link>
      </div>
    </AuthCardShell>
  );
}
