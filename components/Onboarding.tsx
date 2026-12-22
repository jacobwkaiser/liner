'use client';

import { ArrowLeft, ArrowRight, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { apiDemo } from '@/lib/client';
import { cn } from '@/lib/format';
import { browserSupabase } from '@/lib/supabase/browser';
import { Logo } from './Logo';
import { SpaceBackdrop } from './views/SpaceBackdrop';

/** Why someone landed here from an email: to pick a new password, or with a link that failed. */
export type AccountNotice = 'reset' | 'link' | null;

type Props = {
  arriving: boolean;
  notice: AccountNotice;
  /** Called once signed in. Loads the library. */
  onEnter: () => Promise<void>;
  onFinish: () => void;
};

const questions = [
  { field: 'name', title: 'What’s your name?', hint: 'Your name or artist name', max: 48, help: 'This shows on your orbit and on links you share.' },
  { field: 'email', title: 'What’s your email?', hint: 'you@example.com', max: 254, help: 'You’ll log in with this. Nobody else sees it.' },
  { field: 'handle', title: 'Pick a username', hint: 'username', max: 24, help: 'This is the name people see on Social.' },
  { field: 'password', title: 'Make a password', hint: 'At least 8 characters', max: 72, help: 'At least 8 characters. Use one you don’t use anywhere else.' },
] as const;

type Draft = Record<(typeof questions)[number]['field'], string>;
type Step = 'welcome' | 'login' | 'forgot' | 'reset' | 'sent' | 'arriving' | number;

const demoOffered = process.env.NODE_ENV !== 'production';

function accountError(err: unknown): string {
  const { code, message } = (err ?? {}) as { code?: string; message?: string };
  switch (code) {
    case 'invalid_credentials': return 'That email and password don’t match. Try again.';
    case 'email_not_confirmed': return 'Confirm your email first. Check your inbox for the link.';
    case 'user_already_exists':
    case 'email_exists': return 'This email already has an account. Go back and log in.';
    case 'weak_password': return 'That password is too easy to guess. Try a longer one.';
    case 'same_password': return 'That’s already your password. Pick a different one.';
    case 'email_address_invalid': return 'Enter a real email address.';
    case 'email_address_not_authorized': return 'orbit can’t email this address yet. Ask Brady or Jacob to finish setting up email.';
    case 'over_email_send_rate_limit': return 'Too many emails were sent just now. Try again in an hour.';
    case 'over_request_rate_limit': return 'Too many tries. Wait a minute and try again.';
    case 'signup_disabled': return 'New accounts are turned off right now.';
    default: return message || 'Something went wrong. Try again.';
  }
}

function client() {
  const supabase = browserSupabase();
  return { auth: supabase.auth, rpc: supabase.rpc.bind(supabase) };
}

function SubmitButton({ label, busy }: { label: string; busy: boolean }) {
  return (
    <button type="submit" aria-label={label} disabled={busy}>
      {busy ? <Loader2 size={18} className="spin" /> : <ArrowRight size={20} />}
    </button>
  );
}

function OrbitLines() {
  return (
    <svg className="entry-orbits" viewBox="-640 -400 1280 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="orbit-light" x2="1" y2="0.3">
          <stop stopColor="currentColor" stopOpacity="0.04" />
          <stop offset="0.35" stopColor="currentColor" stopOpacity="0.36" />
          <stop offset="0.65" stopColor="currentColor" stopOpacity="0.08" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0.4" />
        </linearGradient>
      </defs>
      <g transform="rotate(-17)">
        <g fill="none" stroke="url(#orbit-light)" strokeWidth=".8">
          <ellipse rx="555" ry="220" />
          <ellipse rx="685" ry="280" opacity=".75" />
          <ellipse rx="840" ry="372" opacity=".55" />
        </g>
        <g fill="currentColor" className="entry-lights">
          <circle cx="-293" cy="-187" r="3" />
          <circle cx="443" cy="-212" r="2" />
          <circle cx="368" cy="165" r="4" />
          <circle cx="-118" cy="276" r="1.8" />
          <circle cx="-592" cy="142" r="4" />
        </g>
      </g>
    </svg>
  );
}

export function Onboarding({ arriving, notice, onEnter, onFinish }: Props) {
  const [step, setStep] = useState<Step>(arriving ? 'arriving' : notice === 'reset' ? 'reset' : notice === 'link' ? 'login' : 'welcome');
  const [draft, setDraft] = useState<Draft>({ name: '', email: '', handle: '', password: '' });
  const [sent, setSent] = useState<'signup' | 'recovery'>('signup');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(notice === 'link' ? 'That link has expired or opened in a different browser. Try logging in.' : '');
  const [note, setNote] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const question = typeof step === 'number' ? questions[step] : null;
  const welcome = step === 'welcome';

  useEffect(() => {
    if (arriving) skip.current?.focus({ preventScroll: true });
    else input.current?.focus();
  }, [step, arriving]);

  function go(next: Step) {
    setError('');
    setNote('');
    setStep(next);
  }

  function set(field: keyof Draft, value: string) {
    setDraft((d) => ({ ...d, [field]: value }));
    setError('');
  }

  /** Runs one account step at a time and shows what went wrong, if anything. */
  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNote('');
    try {
      await task();
    } catch (err) {
      setError(accountError(err));
    } finally {
      setBusy(false);
    }
  }

  const emailLink = () => ({ redirectTo: `${window.location.origin}/auth/callback` });

  function submitQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question || typeof step !== 'number') return;
    const { field } = question;
    const value = field === 'password' ? draft.password : draft[field].trim();
    if (!value) return setError('Fill this in to continue.');
    if (field === 'email' && !input.current?.validity.valid) return setError('Enter a valid email address.');
    if (field === 'handle' && !/^[a-z0-9_]{2,24}$/i.test(value)) return setError('Use 2–24 letters, numbers or underscores.');
    if (field === 'password' && value.length < 8) return setError('Use at least 8 characters.');
    const next = { ...draft, [field]: value };
    setDraft(next);
    void run(async () => {
      const { auth, rpc } = client();
      if (field === 'handle') {
        const { data, error: problem } = await rpc('handle_available', { p_handle: value });
        if (problem) throw problem;
        if (!data) return setError('That username is taken.');
      }
      if (field !== 'password') return go(step + 1);
      const { data, error: problem } = await auth.signUp({
        email: next.email,
        password: next.password,
        options: { emailRedirectTo: emailLink().redirectTo, data: { name: next.name, handle: next.handle.toLowerCase() } },
      });
      if (problem) throw problem;
      // Supabase answers this way, without an error, when the email already has an account.
      if (data.user && !data.user.identities?.length) throw { code: 'email_exists' };
      if (data.session) {
        await apiDemo(false);
        return onEnter();
      }
      set('password', '');
      setSent('signup');
      go('sent');
    });
  }

  function submitLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.email.trim() || !draft.password) return setError('Enter your email and password.');
    void run(async () => {
      const { error: problem } = await client().auth.signInWithPassword({ email: draft.email.trim(), password: draft.password });
      if (problem) throw problem;
      await apiDemo(false);
      await onEnter();
    });
  }

  function submitForgot(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft.email.trim() || !input.current?.validity.valid) return setError('Enter a valid email address.');
    void run(async () => {
      const { error: problem } = await client().auth.resetPasswordForEmail(draft.email.trim(), emailLink());
      if (problem) throw problem;
      setSent('recovery');
      go('sent');
    });
  }

  function submitReset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draft.password.length < 8) return setError('Use at least 8 characters.');
    void run(async () => {
      const { error: problem } = await client().auth.updateUser({ password: draft.password });
      if (problem) throw problem;
      await onEnter();
    });
  }

  function sendAgain() {
    void run(async () => {
      const { auth } = client();
      const { error: problem } = sent === 'signup'
        ? await auth.resend({ type: 'signup', email: draft.email.trim(), options: { emailRedirectTo: emailLink().redirectTo } })
        : await auth.resetPasswordForEmail(draft.email.trim(), emailLink());
      if (problem) throw problem;
      setNote('Sent again.');
    });
  }

  const emailField = (
    <div className="entry-field">
      <input
        ref={input}
        type="email"
        required
        aria-label="Email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={254}
        placeholder="Email"
        value={draft.email}
        onChange={(e) => set('email', e.target.value)}
      />
      {step === 'forgot' && <SubmitButton label="Send link" busy={busy} />}
    </div>
  );
  const message = <p className="entry-message" aria-live="polite">{error || note}</p>;

  return (
    <main className={cn('stage entry', welcome && 'is-welcome', arriving && 'is-launching')}>
      <div className="entry-sky" onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && arriving) onFinish();
      }}>
        <SpaceBackdrop />
        <OrbitLines />
      </div>
      {!welcome && (
        <header className="stage-top" inert={arriving}>
          <div className="entry-mark">
            <Logo onClick={() => { if (step !== 'reset') go('welcome'); }} />
          </div>
        </header>
      )}
      <div className="entry-scroll" inert={arriving}>
        {welcome ? (
          <div className="entry-welcome">
            <h1>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/orbit-logo-worn-white-reflection-tagline.png" alt="orbit beta: always in rotation." width="1168" height="639" draggable={false} />
            </h1>
            <div className="entry-actions">
              <button className="entry-button primary" onClick={() => go(0)}>Sign up</button>
              <button className="entry-button" onClick={() => go('login')}>Log in</button>
            </div>
          </div>
        ) : (
          <div className="entry-panel">
            <div className="entry-nav">
              {step !== 'reset' && (
                <button className="entry-back" aria-label="Back" onClick={() => go(typeof step === 'number' && step > 0 ? step - 1 : step === 'forgot' ? 'login' : 'welcome')}>
                  <ArrowLeft size={19} />
                </button>
              )}
              {typeof step === 'number' && (
                <div className="entry-progress" role="img" aria-label={`Step ${step + 1} of ${questions.length}`}>
                  {questions.map(({ field }, i) => <span key={field} className={i <= step ? 'filled' : ''} />)}
                </div>
              )}
            </div>
            {question && (
              <form key={question.field} className="entry-page" onSubmit={submitQuestion} noValidate>
                <h1><label htmlFor="entry-input">{question.title}</label></h1>
                <div className="entry-field">
                  {question.field === 'handle' && <span aria-hidden="true">@</span>}
                  <input
                    ref={input}
                    id="entry-input"
                    required
                    type={question.field === 'email' || question.field === 'password' ? question.field : 'text'}
                    autoComplete={question.field === 'handle' ? 'username' : question.field === 'password' ? 'new-password' : question.field}
                    autoCapitalize={question.field === 'name' ? 'words' : 'none'}
                    spellCheck={false}
                    maxLength={question.max}
                    placeholder={question.hint}
                    value={draft[question.field]}
                    aria-invalid={!!error}
                    aria-describedby="entry-hint"
                    onChange={(e) => set(question.field, question.field === 'handle' ? e.target.value.replace(/^@/, '') : e.target.value)}
                  />
                  <SubmitButton label={step === questions.length - 1 ? 'Create account' : 'Continue'} busy={busy} />
                </div>
                <p id="entry-hint" aria-live="polite">{error || question.help}</p>
              </form>
            )}
            {step === 'login' && (
              <form className="entry-page" onSubmit={submitLogin} noValidate>
                <h1>Log in</h1>
                {emailField}
                <div className="entry-field">
                  <input
                    type="password"
                    required
                    aria-label="Password"
                    autoComplete="current-password"
                    maxLength={72}
                    placeholder="Password"
                    value={draft.password}
                    onChange={(e) => set('password', e.target.value)}
                  />
                  <SubmitButton label="Log in" busy={busy} />
                </div>
                {message}
                <div className="entry-links">
                  <button type="button" className="entry-link" onClick={() => go('forgot')}>Forgot password?</button>
                  <button type="button" className="entry-link" onClick={() => go(0)}>Sign up</button>
                </div>
                {demoOffered && (
                  <button
                    type="button"
                    className="entry-link is-quiet"
                    onClick={() => void run(async () => {
                      await apiDemo(true);
                      await onEnter();
                    })}
                  >
                    Open the Maya demo (testing only)
                  </button>
                )}
              </form>
            )}
            {step === 'forgot' && (
              <form className="entry-page" onSubmit={submitForgot} noValidate>
                <h1>Reset your password</h1>
                {emailField}
                <p aria-live="polite">{error || 'We’ll email you a link to pick a new one.'}</p>
              </form>
            )}
            {step === 'reset' && (
              <form className="entry-page" onSubmit={submitReset} noValidate>
                <h1><label htmlFor="entry-input">Pick a new password</label></h1>
                <div className="entry-field">
                  <input
                    ref={input}
                    id="entry-input"
                    type="password"
                    required
                    autoComplete="new-password"
                    maxLength={72}
                    placeholder="At least 8 characters"
                    value={draft.password}
                    onChange={(e) => set('password', e.target.value)}
                  />
                  <SubmitButton label="Save password" busy={busy} />
                </div>
                <p aria-live="polite">{error || 'You’ll use this next time you log in.'}</p>
              </form>
            )}
            {step === 'sent' && (
              <div className="entry-page">
                <h1>Check your email</h1>
                <p>
                  {sent === 'signup'
                    ? <>We sent a link to <strong>{draft.email}</strong>. Open it in this browser to enter your orbit.</>
                    : <>If <strong>{draft.email}</strong> has an account, a link to pick a new password is on its way. Open it in this browser.</>}
                </p>
                {message}
                <div className="entry-links">
                  <button type="button" className="entry-link" disabled={busy} onClick={sendAgain}>Send it again</button>
                  <button type="button" className="entry-link" onClick={() => go('login')}>Log in</button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
      {arriving && (
        <button
          ref={skip}
          className="entry-skip"
          aria-label="Skip animation"
          onClick={onFinish}
          onKeyDown={(event) => { if (event.key === 'Escape') onFinish(); }}
        />
      )}
    </main>
  );
}
