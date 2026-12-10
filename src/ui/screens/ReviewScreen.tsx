import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { DueItem } from '../../application/useCases/getDueQueue';
import { previewGrades, type GradeOutcome } from '../../domain/schedule';
import type { Grade } from '../../domain/types';
import { browserZone, describeWhen, plural } from '../format';
import { useAsync } from '../hooks/useAsync';
import { useUseCases } from '../hooks/useCases';
import { Button, buttonClasses } from '../primitives/Button';
import { TextArea } from '../primitives/Field';
import { Kbd } from '../primitives/Kbd';
import { Link } from '../primitives/Link';
import { ScreenTitle } from '../primitives/ScreenTitle';
import { navigate } from '../router';

const GRADES: ReadonlyArray<{
  grade: Grade;
  key: string;
  label: string;
  tint: string;
}> = [
  {
    grade: 'forgot',
    key: '1',
    label: 'Forgot',
    tint: 'border-l-forgot hover:bg-forgot-soft focus-visible:bg-forgot-soft',
  },
  {
    grade: 'hazy',
    key: '2',
    label: 'Hazy',
    tint: 'border-l-hazy hover:bg-hazy-soft focus-visible:bg-hazy-soft',
  },
  {
    grade: 'got_it',
    key: '3',
    label: 'Got it',
    tint: 'border-l-got hover:bg-got-soft focus-visible:bg-got-soft',
  },
];

type Tally = Record<Grade, number>;

export function ReviewScreen() {
  const { getDueQueue } = useUseCases();
  const queue = useAsync(getDueQueue);

  if (queue.status === 'loading') return <ScreenTitle>Review</ScreenTitle>;
  if (queue.status === 'error') {
    return (
      <>
        <ScreenTitle>Review</ScreenTitle>
        <p role="alert">Your cards could not be read. Reloading the page usually fixes this.</p>
      </>
    );
  }
  if (queue.value.due.length === 0) return <NothingDue />;
  // The queue is a snapshot: cards graded in this sitting do not come back in it.
  return <ReviewSession items={queue.value.due} />;
}

function ReviewSession({ items }: { items: readonly DueItem[] }) {
  const { gradeCard } = useUseCases();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [attempt, setAttempt] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tally, setTally] = useState<Tally>({ forgot: 0, hazy: 0, got_it: 0 });
  const cueRef = useRef<HTMLHeadingElement>(null);
  const answerRef = useRef<HTMLElement>(null);
  const first = useRef(true);

  const current = items[index];

  // Move focus with the work: to the new cue when a card advances, to the answer when revealed.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    cueRef.current?.focus();
  }, [index]);
  useEffect(() => {
    if (revealed) answerRef.current?.focus();
  }, [revealed]);

  const reveal = () => {
    setRevealed(true);
  };

  const grade = async (g: Grade) => {
    if (!current || !revealed || saving) return;
    setSaving(true);
    setError(null);
    try {
      await gradeCard(current.card.id, g);
      setTally((t) => ({ ...t, [g]: t[g] + 1 }));
      setRevealed(false);
      setAttempt('');
      setIndex((i) => i + 1);
    } catch {
      setError('That grade did not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target;
    const typing = target instanceof HTMLTextAreaElement || target instanceof HTMLInputElement;
    const onControl = target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement;

    if (event.key === 'Escape') {
      event.preventDefault();
      if (typing)
        target.blur(); // first Esc leaves the text box, the second leaves review
      else navigate('today');
      return;
    }
    if (typing) return;
    if (event.key === ' ' && !revealed && !onControl) {
      event.preventDefault();
      reveal();
      return;
    }
    const match = GRADES.find((g) => g.key === event.key);
    if (match && revealed) {
      event.preventDefault();
      void grade(match.grade);
    }
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      onKeyDown(event);
    };
    window.addEventListener('keydown', listener);
    return () => {
      window.removeEventListener('keydown', listener);
    };
  }, []);

  if (!current) return <SessionDone tally={tally} />;

  const preview = revealed ? previewGrades(current.card, new Date(), browserZone) : null;

  return (
    <>
      <ScreenTitle>Review</ScreenTitle>

      <Progress done={index} total={items.length} />

      <article key={current.card.id} className="mt-10 animate-reveal" aria-labelledby="cue">
        {current.source ? (
          <p className="text-sm text-ink-muted">From {current.source.title}</p>
        ) : null}
        <h2
          id="cue"
          ref={cueRef}
          tabIndex={-1}
          className="mt-2 max-w-[62ch] font-serif text-3xl leading-tight font-medium tracking-tight focus:outline-none"
        >
          {current.card.cue}
        </h2>

        {!revealed ? (
          <div className="mt-10 flex flex-col gap-6">
            <TextArea
              label="Your recall (optional)"
              hint="Close your eyes and say it, or write it here first. Then reveal."
              rows={3}
              className="font-serif text-lg"
              value={attempt}
              onChange={(e) => {
                setAttempt(e.target.value);
              }}
            />
            <div>
              <Button
                variant="primary"
                aria-expanded={false}
                aria-controls="answer"
                onClick={reveal}
              >
                Reveal the answer
              </Button>
            </div>
          </div>
        ) : null}

        <section
          id="answer"
          ref={answerRef}
          tabIndex={-1}
          hidden={!revealed}
          aria-label="Answer"
          className="mt-10 animate-reveal focus:outline-none"
        >
          {attempt.trim() ? (
            <div className="mb-6">
              <p className="text-sm text-ink-muted">You wrote</p>
              <p className="mt-1 max-w-[62ch] whitespace-pre-wrap font-serif text-lg text-ink-muted">
                {attempt}
              </p>
            </div>
          ) : null}
          <p className="text-sm text-ink-muted">Your recall</p>
          <p className="mt-1 max-w-[62ch] whitespace-pre-wrap border-l-2 border-accent pl-4 font-serif text-xl leading-relaxed">
            {current.card.recall}
          </p>
        </section>

        {preview ? <GradeChoices preview={preview} disabled={saving} onGrade={grade} /> : null}

        {error ? (
          <p role="alert" className="mt-4 text-sm text-danger">
            {error}
          </p>
        ) : null}
      </article>

      <ShortcutHint revealed={revealed} />
    </>
  );
}

function GradeChoices({
  preview,
  disabled,
  onGrade,
}: {
  preview: Record<Grade, GradeOutcome>;
  disabled: boolean;
  onGrade: (grade: Grade) => Promise<void>;
}) {
  const now = new Date();
  const consequence = (g: Grade): string => {
    const outcome = preview[g];
    const when = describeWhen(outcome.nextReviewAt, now);
    return outcome.kept ? `Kept · returns ${when}` : `Returns ${when}`;
  };

  return (
    <fieldset className="mt-10 animate-reveal">
      <legend className="text-sm text-ink-muted">
        How did that go? Be honest — “Forgot” is useful, not a failure.
      </legend>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        {GRADES.map(({ grade, key, label, tint }) => (
          <button
            key={grade}
            type="button"
            disabled={disabled}
            onClick={() => {
              void onGrade(grade);
            }}
            className={`flex items-start justify-between gap-3 rounded-md border border-l-4 border-hairline px-4 py-3 text-left transition-colors duration-150 ease-out disabled:opacity-50 ${tint}`}
          >
            <span>
              <span className="block font-medium">{label}</span>
              <span className="block text-sm text-ink-muted">{consequence(grade)}</span>
            </span>
            <Kbd>{key}</Kbd>
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function Progress({ done, total }: { done: number; total: number }) {
  return (
    <div className="-mt-6">
      <p className="text-sm text-ink-muted">
        Card {done + 1} of {total}
      </p>
      <div className="mt-2 h-px w-full bg-hairline" aria-hidden="true">
        <div
          className="h-px bg-accent transition-[width] duration-200 ease-out"
          style={{ width: `${String((done / total) * 100)}%` }}
        />
      </div>
    </div>
  );
}

function ShortcutHint({ revealed }: { revealed: boolean }) {
  return (
    <footer className="mt-16 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-hairline pt-4 text-sm text-ink-muted">
      {/* The keys that work now are in ink; the others stay readable (never faded below AA). */}
      <span className={revealed ? '' : 'text-ink'}>
        <Kbd>Space</Kbd> reveal
      </span>
      <span className={revealed ? 'text-ink' : ''}>
        <Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd> grade
      </span>
      <span>
        <Kbd>Esc</Kbd> leave
      </span>
      <Link to="today" className="ml-auto underline-offset-4 hover:text-ink hover:underline">
        Leave review
      </Link>
    </footer>
  );
}

function SessionDone({ tally }: { tally: Tally }) {
  const { getDueQueue } = useUseCases();
  const after = useAsync(getDueQueue);
  const total = tally.forgot + tally.hazy + tally.got_it;
  const nextDueAt = after.status === 'ready' ? after.value.nextDueAt : null;

  return (
    <>
      <ScreenTitle>Review</ScreenTitle>
      <div className="max-w-[62ch]">
        <p className="font-serif text-2xl">Queue clear.</p>
        <p className="mt-3 text-ink-muted">
          You came back to {plural(total, 'card')}: {tally.got_it} got it, {tally.hazy} hazy,{' '}
          {tally.forgot} forgot. Each one is now scheduled for its next return.
        </p>
        {nextDueAt ? (
          <p className="mt-2 text-ink-muted">
            The next card returns {describeWhen(nextDueAt, new Date())}.
          </p>
        ) : null}
        <Link to="today" className={`${buttonClasses.secondary} mt-8`}>
          Back to Today
        </Link>
      </div>
    </>
  );
}

function NothingDue() {
  // Esc leaves review from every review state, this one included.
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if (event.key === 'Escape') navigate('today');
    };
    window.addEventListener('keydown', listener);
    return () => {
      window.removeEventListener('keydown', listener);
    };
  }, []);

  return (
    <>
      <ScreenTitle>Review</ScreenTitle>
      <div className="max-w-[62ch]">
        <p className="font-serif text-xl">Nothing is due right now.</p>
        <p className="mt-2 text-ink-muted">Cards come back on their own schedule.</p>
        <Link to="today" className={`${buttonClasses.secondary} mt-6`}>
          Back to Today
        </Link>
      </div>
    </>
  );
}
