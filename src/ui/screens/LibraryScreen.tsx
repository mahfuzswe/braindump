import { useEffect, useState } from 'react';
import { isKept } from '../../domain/schedule';
import { BackupPanel } from './BackupPanel';
import type { SourceKind } from '../../domain/types';
import type { LibraryEntry } from '../../application/useCases/getLibrary';
import { useAsync } from '../hooks/useAsync';
import { useUseCases } from '../hooks/useCases';
import { describeReturn, formatDate, plural } from '../format';
import { buttonClasses } from '../primitives/Button';
import { Link } from '../primitives/Link';
import { ScreenTitle } from '../primitives/ScreenTitle';

const KIND_LABEL: Record<SourceKind, string> = {
  book: 'Book',
  course: 'Course',
  video: 'Video',
  article: 'Article',
  other: 'Other',
};

export function LibraryScreen() {
  // Bumped after an import: remounting the list re-reads the library.
  const [version, setVersion] = useState(0);
  // The panel waits for the first load, so it does not appear at the top and then jump down.
  // Hidden rather than unmounted, so its message survives the reload after an import.
  const [settled, setSettled] = useState(false);
  return (
    <>
      <LibraryList
        key={version}
        onSettled={() => {
          setSettled(true);
        }}
      />
      <div hidden={!settled}>
        <BackupPanel
          onImported={() => {
            setVersion((v) => v + 1);
          }}
        />
      </div>
    </>
  );
}

function LibraryList({ onSettled }: { onSettled: () => void }) {
  const { getLibrary } = useUseCases();
  const library = useAsync(getLibrary);
  const settled = library.status !== 'loading';
  useEffect(() => {
    if (settled) onSettled();
  }, [settled, onSettled]);

  if (library.status === 'loading') return <ScreenTitle>Library</ScreenTitle>;
  if (library.status === 'error') {
    return (
      <>
        <ScreenTitle>Library</ScreenTitle>
        <p role="alert">Your library could not be read. Reloading the page usually fixes this.</p>
      </>
    );
  }

  const entries = library.value;
  const cardCount = entries.reduce((n, e) => n + e.cards.length, 0);

  if (entries.length === 0) {
    return (
      <>
        <ScreenTitle>Library</ScreenTitle>
        <div className="max-w-[62ch]">
          <p className="font-serif text-xl">Nothing captured yet.</p>
          <p className="mt-2 text-ink-muted">
            When you finish something worth keeping, close it and write down what you learned.
          </p>
          <Link to="capture" className={`${buttonClasses.primary} mt-6`}>
            Capture your first card
          </Link>
        </div>
      </>
    );
  }

  const now = new Date();
  return (
    <>
      <ScreenTitle lede={`${plural(entries.length, 'source')} · ${plural(cardCount, 'card')}`}>
        Library
      </ScreenTitle>
      <div className="flex flex-col gap-14">
        {entries.map((entry) => (
          <SourceSection key={entry.source.id} entry={entry} now={now} />
        ))}
      </div>
    </>
  );
}

function SourceSection({ entry: { source, cards }, now }: { entry: LibraryEntry; now: Date }) {
  const headingId = `source-${source.id}`;
  return (
    <section aria-labelledby={headingId}>
      <p className="text-xs font-medium uppercase tracking-[0.14em] text-ink-muted">
        {KIND_LABEL[source.kind]}
      </p>
      <h2 id={headingId} className="mt-1 font-serif text-2xl font-medium tracking-tight">
        {source.title}
      </h2>
      <p className="mt-1 text-sm text-ink-muted">
        Captured {formatDate(source.createdAt)} · {plural(cards.length, 'card')}
      </p>

      <ul className="mt-5">
        {cards.map((card) => (
          <li key={card.id} className="border-t border-hairline py-5">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-8">
              <p className="max-w-[62ch] font-serif text-lg leading-snug">{card.cue}</p>
              <p className="shrink-0 text-sm text-ink-muted">
                {isKept(card) ? <span className="text-accent">Kept · </span> : null}
                {describeReturn(card, now)}
              </p>
            </div>
            <details className="mt-2 group">
              <summary className="w-fit cursor-pointer text-sm text-ink-muted hover:text-ink">
                Show recall
              </summary>
              <p className="mt-2 max-w-[62ch] whitespace-pre-wrap font-serif text-ink-muted">
                {card.recall}
              </p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}
