import type { DueItem } from '../../application/useCases/getDueQueue';
import { describeWhen, plural } from '../format';
import { useAsync } from '../hooks/useAsync';
import { useUseCases } from '../hooks/useCases';
import { buttonClasses } from '../primitives/Button';
import { Kbd } from '../primitives/Kbd';
import { Link } from '../primitives/Link';
import { ScreenTitle } from '../primitives/ScreenTitle';

/** Due cards counted per source, in queue order. */
function bySource(items: readonly DueItem[]): Array<{ title: string; count: number }> {
  const counts = new Map<string, { title: string; count: number }>();
  for (const { card, source } of items) {
    const entry = counts.get(card.sourceId);
    if (entry) entry.count += 1;
    else counts.set(card.sourceId, { title: source?.title ?? 'Untitled', count: 1 });
  }
  return [...counts.values()];
}

export function TodayScreen() {
  const { getDueQueue } = useUseCases();
  const queue = useAsync(getDueQueue);

  if (queue.status === 'loading') return <ScreenTitle>Today</ScreenTitle>;
  if (queue.status === 'error') {
    return (
      <>
        <ScreenTitle>Today</ScreenTitle>
        <p role="alert">Your cards could not be read. Reloading the page usually fixes this.</p>
      </>
    );
  }
  const { due, nextDueAt } = queue.value;

  if (due.length === 0 && nextDueAt === null) {
    return (
      <>
        <ScreenTitle>Today</ScreenTitle>
        <div className="max-w-[62ch]">
          <p className="font-serif text-xl">Nothing to recall yet.</p>
          <p className="mt-2 text-ink-muted">
            BrainDump asks you what you learned, again and again, at widening intervals, until it
            sticks. Start by capturing something you read or watched.
          </p>
          <Link to="capture" className={`${buttonClasses.primary} mt-6`}>
            Capture something
          </Link>
        </div>
      </>
    );
  }

  if (due.length === 0) {
    return (
      <>
        <ScreenTitle>Today</ScreenTitle>
        <div className="max-w-[62ch]">
          <p className="font-serif text-xl">Nothing due today. Rest is part of it.</p>
          {nextDueAt ? (
            <p className="mt-2 text-ink-muted">
              The next card returns {describeWhen(nextDueAt, new Date())}.
            </p>
          ) : null}
        </div>
      </>
    );
  }

  return (
    <>
      <ScreenTitle>Today</ScreenTitle>
      <div className="max-w-[62ch]">
        <p className="font-serif text-2xl">{plural(due.length, 'card')} to come back to.</p>
        <ul className="mt-4 text-ink-muted">
          {bySource(due).map(({ title, count }) => (
            <li key={title} className="flex justify-between gap-6 border-t border-hairline py-2">
              <span className="font-serif">{title}</span>
              <span className="text-sm">{count}</span>
            </li>
          ))}
        </ul>
        <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Link to="review" className={buttonClasses.primary}>
            Begin review
          </Link>
          <p className="text-sm text-ink-muted">
            <Kbd>Space</Kbd> reveals, <Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd> grade.
          </p>
        </div>
      </div>
    </>
  );
}
