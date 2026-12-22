'use client';

import { ArrowLeft, ArrowRight } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { cn, initials } from '@/lib/format';
import type { Profile } from '@/lib/profiles';
import { Logo } from './Logo';
import { SpaceBackdrop } from './views/SpaceBackdrop';

type Props = {
  saved: Profile[];
  demo: Profile;
  arriving: boolean;
  onEnter: (profile: Profile, signingUp: boolean) => void;
  onFinish: () => void;
};

const questions = [
  {
    field: 'name', title: 'What’s your name?', hint: 'Your name or artist name', max: 48,
    help: 'Your profile stays in this browser.',
  },
  {
    field: 'email', title: 'What’s your email?', hint: 'you@example.com', max: 254,
    help: 'A sample address is fine. We won’t send email.',
  },
  {
    field: 'handle', title: 'Pick a username', hint: 'username', max: 24,
    help: 'All profiles share the same demo library.',
  },
] as const;

type Step = 'welcome' | 'login' | number;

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

export function Onboarding({ saved, demo, arriving, onEnter, onFinish }: Props) {
  const [step, setStep] = useState<Step>('welcome');
  const [draft, setDraft] = useState<Profile>({ name: '', email: '', handle: '' });
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const question = typeof step === 'number' ? questions[step] : null;
  const welcome = step === 'welcome';
  const profiles = [...saved.filter((user) => user.handle !== demo.handle), demo];

  useEffect(() => {
    if (arriving) skip.current?.focus({ preventScroll: true });
    else input.current?.focus();
  }, [step, arriving]);

  function go(next: Step) {
    setError('');
    setStep(next);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!question || typeof step !== 'number') return;
    const { field } = question;
    const value = draft[field].trim();
    if (!value) return setError('Fill this in to continue.');
    if (field === 'email' && !input.current?.validity.valid) return setError('Enter a valid email address.');
    if (field === 'handle' && !/^[a-z0-9_]{2,24}$/i.test(value)) {
      return setError('Use 2–24 letters, numbers or underscores.');
    }
    if (field !== 'name' && profiles.some((p) => p[field].toLowerCase() === value.toLowerCase())) {
      return setError(field === 'email' ? 'This email already has a profile. Go back to log in.' : 'That username is taken.');
    }
    const next = { ...draft, [field]: value };
    setDraft(next);
    if (step === questions.length - 1) onEnter(next, true);
    else go(step + 1);
  }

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
            <Logo light onClick={() => go('welcome')} />
          </div>
        </header>
      )}
      <div className="entry-scroll" inert={arriving}>
        {welcome ? (
          <div className="entry-welcome">
            <h1>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/orbit-logo.png" alt="orbit" width="873" height="341" draggable={false} />
            </h1>
            <div className="entry-actions">
              <button className="entry-button primary" onClick={() => go(0)}>Sign up</button>
              <button className="entry-button" onClick={() => go('login')}>Log in</button>
            </div>
          </div>
        ) : (
          <div className="entry-panel">
            <div className="entry-nav">
              <button className="entry-back" aria-label="Back" onClick={() => go(typeof step === 'number' && step > 0 ? step - 1 : 'welcome')}>
                <ArrowLeft size={19} />
              </button>
              {typeof step === 'number' && (
                <div className="entry-progress" role="img" aria-label={`Step ${step + 1} of ${questions.length}`}>
                  {questions.map(({ field }, i) => <span key={field} className={i <= step ? 'filled' : ''} />)}
                </div>
              )}
            </div>
            {question && (
              <form key={question.field} className="entry-page" onSubmit={submit} noValidate>
                <h1><label htmlFor="entry-input">{question.title}</label></h1>
                <div className="entry-field">
                  {question.field === 'handle' && <span aria-hidden="true">@</span>}
                  <input
                    ref={input}
                    id="entry-input"
                    required
                    type={question.field === 'email' ? 'email' : 'text'}
                    autoComplete={question.field === 'handle' ? 'username' : question.field}
                    autoCapitalize={question.field === 'name' ? 'words' : 'none'}
                    spellCheck={false}
                    maxLength={question.max}
                    placeholder={question.hint}
                    value={draft[question.field]}
                    aria-invalid={!!error}
                    aria-describedby="entry-hint"
                    onChange={(e) => {
                      const value = e.target.value;
                      setDraft({ ...draft, [question.field]: question.field === 'handle' ? value.replace(/^@/, '') : value });
                      setError('');
                    }}
                  />
                  <button type="submit" aria-label={step === questions.length - 1 ? 'Create profile' : 'Continue'}>
                    <ArrowRight size={20} />
                  </button>
                </div>
                <p id="entry-hint" aria-live="polite">{error || question.help}</p>
              </form>
            )}
            {step === 'login' && (
              <div className="entry-page">
                <h1>Log in</h1>
                <p>Choose a profile on this browser. All profiles use the same demo library.</p>
                {profiles.map((user) => (
                  <button key={user.handle} className="entry-account" onClick={() => onEnter(user, false)}>
                    <span>{initials(user.name)}</span>
                    <strong>{user.name}<small>@{user.handle}{user.handle === demo.handle && ' · Demo'}</small></strong>
                    <ArrowRight size={18} />
                  </button>
                ))}
                <button className="entry-link" onClick={() => go(0)}>Sign up</button>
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
