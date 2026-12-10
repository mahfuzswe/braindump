import { useId } from 'react';
import type { RetentionSeries } from '../../application/useCases/getRetentionSeries';
import { toMs } from '../../domain/time';
import {
  describeDuration,
  formatDayKey,
  formatDayMonth,
  formatDayMonthTime,
  formatPercent,
  plural,
} from '../format';
import { useAsync } from '../hooks/useAsync';
import { useUseCases } from '../hooks/useCases';
import { buttonClasses } from '../primitives/Button';
import { LineChart } from '../primitives/LineChart';
import { Link } from '../primitives/Link';
import { ScreenTitle } from '../primitives/ScreenTitle';

const LEDE =
  'How much of what you have captured you would likely still recall, across every card. ' +
  'This is an estimate from a simple model, not a measurement of your memory.';

const GRADE_WORDS = { forgot: 'Forgot', hazy: 'Hazy', got_it: 'Got it' } as const;

function Summary({ series, id }: { series: RetentionSeries; id: string }) {
  const s = series.summary;
  if (!s) return null;
  const grew = s.halfLifeNowDays > s.halfLifeAtCaptureDays * 1.05;
  return (
    <div id={id} className="max-w-[62ch]">
      <p className="font-serif text-2xl">
        Estimated recall today: about {formatPercent(s.retentionNow)} of{' '}
        {plural(s.cardCount, 'card')}.
      </p>
      <p className="mt-2 text-ink-muted">
        {grew
          ? `A typical card now takes ${describeDuration(s.halfLifeNowDays)} to fade by half, up from ${describeDuration(s.halfLifeAtCaptureDays)} when it was captured. That flattening is what the reviews are for.`
          : `A new card fades by half in ${describeDuration(s.halfLifeAtCaptureDays)}. Each honest review on time slows that down, so the curve flattens.`}
      </p>
    </div>
  );
}

function Legend() {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-ink-muted" aria-hidden="true">
      <li className="flex items-center gap-2">
        <svg width="22" height="8">
          <line x1="1" x2="21" y1="4" y2="4" strokeWidth="2" className="stroke-accent" />
        </svg>
        Estimated so far
      </li>
      <li className="flex items-center gap-2">
        <svg width="22" height="8">
          <line
            x1="1"
            x2="21"
            y1="4"
            y2="4"
            strokeWidth="2"
            strokeDasharray="5 5"
            opacity="0.55"
            className="stroke-accent"
          />
        </svg>
        If you stopped reviewing
      </li>
      <li className="flex items-center gap-2">
        <svg width="12" height="12">
          <circle cx="6" cy="6" r="4" strokeWidth="2" className="fill-accent stroke-paper" />
        </svg>
        A review
      </li>
      <li className="flex items-center gap-2">
        <svg width="12" height="12">
          <circle cx="6" cy="6" r="4" strokeWidth="1.5" className="fill-paper stroke-accent" />
        </svg>
        New cards captured
      </li>
    </ul>
  );
}

function DataTable({ series }: { series: RetentionSeries }) {
  return (
    <details className="mt-10 max-w-[62ch]">
      <summary className="cursor-pointer text-sm text-ink-muted hover:text-ink">
        Show the numbers
      </summary>
      <table className="mt-4 w-full text-sm">
        <caption className="sr-only">Estimated retention at the end of each day</caption>
        <thead>
          <tr className="border-b border-hairline text-left text-ink-muted">
            <th scope="col" className="py-2 font-normal">
              Day
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              Estimated recall
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              Cards
            </th>
          </tr>
        </thead>
        <tbody>
          {[...series.daily].reverse().map((row, i) => (
            <tr key={row.day} className="border-b border-hairline">
              <th scope="row" className="py-2 text-left font-normal">
                {formatDayKey(row.day)}
                {i === 0 ? <span className="text-ink-muted"> (now)</span> : null}
              </th>
              <td className="py-2 text-right">
                {row.retention === null ? '—' : formatPercent(row.retention)}
              </td>
              <td className="py-2 text-right">{row.cardCount}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {series.events.length > 0 ? (
        <>
          <h3 className="mt-8 text-sm text-ink-muted">Reviews</h3>
          <ul className="mt-2 text-sm">
            {[...series.events].reverse().map((e) => (
              <li
                key={`${e.cardId}-${e.at}`}
                className="flex justify-between border-b border-hairline py-2"
              >
                <span>{formatDayMonthTime(toMs(e.at))}</span>
                <span className="text-ink-muted">{GRADE_WORDS[e.grade]}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </details>
  );
}

function HowEstimated() {
  return (
    <details className="mt-4 max-w-[62ch]">
      <summary className="cursor-pointer text-sm text-ink-muted hover:text-ink">
        How this is estimated
      </summary>
      <div className="mt-3 space-y-2 text-sm text-ink-muted">
        <p>
          Each card is modelled as fading exponentially from the moment you last saw it. A new card
          starts with a stability of one day. A review on time makes it more stable: “Got it” by
          2.5×, “Hazy” by 1.3×. “Forgot” starts it over. Early reviews change nothing.
        </p>
        <p>
          The line is the average across all your cards. BrainDump never tests you, so it cannot
          measure what you remember; it can only estimate it from how you graded yourself.
        </p>
      </div>
    </details>
  );
}

export function CurveScreen() {
  const { getRetentionSeries } = useUseCases();
  const series = useAsync(getRetentionSeries);
  const summaryId = useId();

  if (series.status === 'loading') return <ScreenTitle lede={LEDE}>Curve</ScreenTitle>;
  if (series.status === 'error') {
    return (
      <>
        <ScreenTitle lede={LEDE}>Curve</ScreenTitle>
        <p role="alert">Your cards could not be read. Reloading the page usually fixes this.</p>
      </>
    );
  }
  const value = series.value;

  if (!value.summary) {
    return (
      <>
        <ScreenTitle lede={LEDE}>Curve</ScreenTitle>
        <div className="max-w-[62ch]">
          <p className="font-serif text-xl">No curve yet.</p>
          <p className="mt-2 text-ink-muted">
            The curve starts with your first card. Capture something, then come back after a few
            reviews to watch it flatten.
          </p>
          <Link to="capture" className={`${buttonClasses.primary} mt-6`}>
            Capture something
          </Link>
        </div>
      </>
    );
  }

  const points = value.points.map((p) => ({ t: toMs(p.at), v: p.retention }));
  const markers = [
    ...value.captures.map((at) => ({ t: toMs(at), label: 'Captured', hollow: true })),
    ...value.events.map((e) => ({ t: toMs(e.at), label: GRADE_WORDS[e.grade] })),
  ];

  return (
    <>
      <ScreenTitle lede={LEDE}>Curve</ScreenTitle>
      <Summary series={value} id={summaryId} />
      <figure className="mt-8">
        <figcaption className="mb-3 text-sm font-medium">
          Estimated retention, all cards{' '}
          <span className="font-normal text-ink-muted">· model, not measurement</span>
        </figcaption>
        <LineChart
          points={points}
          markers={markers}
          nowT={toMs(value.now)}
          formatTick={formatDayMonth}
          formatValue={formatPercent}
          formatTime={formatDayMonthTime}
          label="Estimated retention across all cards over time"
          describedBy={summaryId}
        />
        <Legend />
      </figure>
      <DataTable series={value} />
      <HowEstimated />
    </>
  );
}
