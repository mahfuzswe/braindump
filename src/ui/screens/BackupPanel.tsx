import { useId, useState, type ChangeEvent } from 'react';
import type { ImportResult } from '../../application/useCases/backup';
import { localDayKey } from '../../domain/time';
import { browserZone, plural } from '../format';
import { useUseCases } from '../hooks/useCases';
import { Button, buttonClasses } from '../primitives/Button';

type Message = { tone: 'ok' | 'problem'; text: string } | null;

function describeImport(result: Extract<ImportResult, { ok: true }>): string {
  const added =
    result.addedCards === 0 && result.addedSources === 0
      ? 'Nothing new to add.'
      : `Added ${plural(result.addedCards, 'card')} from ${plural(result.addedSources, 'source')}.`;
  return result.skippedCards === 0
    ? added
    : `${added} ${plural(result.skippedCards, 'card')} ${result.skippedCards === 1 ? 'was already here and was' : 'were already here and were'} left untouched.`;
}

/** Export and import (ADR 0007). Lives at the foot of the Library, where the cards are. */
export function BackupPanel({ onImported }: { onImported: () => void }) {
  const { exportLibrary, importLibrary } = useUseCases();
  const [message, setMessage] = useState<Message>(null);
  const [busy, setBusy] = useState(false);
  const headingId = useId();

  const download = async () => {
    setBusy(true);
    try {
      const backup = await exportLibrary();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `braindump-backup-${localDayKey(new Date(backup.exportedAt), browserZone)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMessage({
        tone: 'ok',
        text: `Backup downloaded: ${plural(backup.cards.length, 'card')}, with every review.`,
      });
    } catch {
      setMessage({ tone: 'problem', text: 'The backup could not be made. Nothing was changed.' });
    } finally {
      setBusy(false);
    }
  };

  const restore = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = ''; // so choosing the same file again still fires
    if (!file) return;
    setBusy(true);
    try {
      let parsed: unknown;
      try {
        parsed = JSON.parse(await file.text());
      } catch {
        setMessage({ tone: 'problem', text: 'That file is not a backup: it is not valid JSON.' });
        return;
      }
      const result = await importLibrary(parsed);
      if (!result.ok) {
        setMessage({ tone: 'problem', text: `Nothing was imported. ${result.problem}` });
        return;
      }
      setMessage({ tone: 'ok', text: describeImport(result) });
      if (result.addedCards > 0 || result.addedSources > 0) onImported();
    } catch {
      setMessage({ tone: 'problem', text: 'The import failed part-way, so nothing was saved.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby={headingId}
      className="mt-20 max-w-[62ch] border-t border-hairline pt-8"
    >
      <h2 id={headingId} className="font-serif text-xl font-medium">
        Keep a copy
      </h2>
      <p className="mt-2 text-sm text-ink-muted">
        Your library lives only in this browser. Clearing site data or moving to another computer
        loses it. Download a backup now and then. Restoring one adds whatever is missing and never
        changes cards you already have.
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button onClick={() => void download()} disabled={busy}>
          Download a backup
        </Button>
        <label
          className={`${buttonClasses.secondary} cursor-pointer has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent ${busy ? 'pointer-events-none opacity-50' : ''}`}
        >
          <input
            type="file"
            accept="application/json,.json"
            className="sr-only"
            disabled={busy}
            onChange={(e) => void restore(e)}
          />
          Restore from a backup
        </label>
      </div>
      <p
        role={message?.tone === 'problem' ? 'alert' : undefined}
        aria-live="polite"
        className={`mt-4 min-h-6 text-sm ${message?.tone === 'problem' ? 'text-danger' : 'text-ink'}`}
      >
        {message?.text}
      </p>
    </section>
  );
}
