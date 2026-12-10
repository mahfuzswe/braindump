import { useAsync } from '../hooks/useAsync';
import { useUseCases } from '../hooks/useCases';
import { describeWhen, plural } from '../format';
import { buttonClasses } from '../primitives/Button';
import { Link } from '../primitives/Link';
import { ScreenTitle } from '../primitives/ScreenTitle';

/** Phase 3: the empty states only. The due queue and review arrive in Phase 4. */
export function TodayScreen() {
  const { getDueQueue } = useUseCases();
  const queue = useAsync(getDueQueue);

  if (queue.status !== 'ready') return <ScreenTitle>Today</ScreenTitle>;
  const { due, nextDueAt } = queue.value;

  if (due.length === 0 && nextDueAt === null) {
    return (
      <>
        <ScreenTitle>Today</ScreenTitle>
        <div className="max-w-[62ch]">
          <p className="font-serif text-xl">Nothing to recall yet.</p>
          <p className="mt-2 text-ink-muted">
            Ebb asks you what you learned, again and again, at widening intervals, until it sticks.
            Start by capturing something you read or watched.
          </p>
          <Link to="capture" className={`${buttonClasses.primary} mt-6`}>
            Capture something
          </Link>
        </div>
      </>
    );
  }

  return (
    <>
      <ScreenTitle>Today</ScreenTitle>
      <div className="max-w-[62ch]">
        {due.length > 0 ? (
          <p className="font-serif text-xl">{plural(due.length, 'card')} waiting for you.</p>
        ) : (
          <>
            <p className="font-serif text-xl">Nothing due. Rest is part of it.</p>
            {nextDueAt ? (
              <p className="mt-2 text-ink-muted">
                The next card returns {describeWhen(nextDueAt, new Date())}.
              </p>
            ) : null}
          </>
        )}
      </div>
    </>
  );
}
