import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import { MIN_RECALL_WORDS, validateCapture, type CaptureIssue } from '../../domain/capture';
import type { SourceKind } from '../../domain/types';
import { useNotify } from '../hooks/notice';
import { useUseCases } from '../hooks/useCases';
import { plural } from '../format';
import { Button } from '../primitives/Button';
import { ChoiceGroup, type Choice } from '../primitives/ChoiceGroup';
import { TextArea, TextField } from '../primitives/Field';
import { ScreenTitle } from '../primitives/ScreenTitle';
import { navigate } from '../router';

const KINDS: readonly Choice<SourceKind>[] = [
  { value: 'book', label: 'Book' },
  { value: 'course', label: 'Course' },
  { value: 'video', label: 'Video' },
  { value: 'article', label: 'Article' },
  { value: 'other', label: 'Other' },
];

const RECALL_PROMPT = 'In your own words — what is the one idea you want to keep?';

interface DraftCard {
  readonly key: number;
  readonly cue: string;
  readonly recall: string;
}

function messageFor(issues: readonly CaptureIssue[], field: CaptureIssue['field'], index?: number) {
  const issue = issues.find((i) => i.field === field && (!('index' in i) || i.index === index));
  if (!issue) return undefined;
  switch (issue.field) {
    case 'title':
      return 'Give it a title, so you can find it again.';
    case 'cards':
      return 'Write at least one card.';
    case 'cue':
      return 'Write the question you will be asked.';
    case 'recall':
      return issue.problem === 'empty'
        ? 'Write the idea in your own words. Writing it is the part that makes it stick.'
        : `A few more words, please: at least ${String(MIN_RECALL_WORDS)}. Writing it out is the remembering.`;
  }
}

export function CaptureScreen() {
  const { captureSource } = useUseCases();
  const notify = useNotify();
  const form = useRef<HTMLFormElement>(null);
  const nextKey = useRef(1);

  const [kind, setKind] = useState<SourceKind>('book');
  const [title, setTitle] = useState('');
  const [cards, setCards] = useState<DraftCard[]>([{ key: 0, cue: '', recall: '' }]);
  const [attempts, setAttempts] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [focusCue, setFocusCue] = useState<number | null>(null);

  const draft = { kind, title, cards: cards.map(({ cue, recall }) => ({ cue, recall })) };
  // Quiet while writing; once a save has been attempted, keep the messages current.
  const issues = attempts > 0 ? validateCapture(draft) : [];

  useEffect(() => {
    if (attempts > 0) form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
  }, [attempts]);

  useEffect(() => {
    if (focusCue !== null)
      form.current?.querySelector<HTMLElement>(`[data-cue="${String(focusCue)}"]`)?.focus();
  }, [focusCue]);

  const updateCard = (key: number, patch: Partial<Omit<DraftCard, 'key'>>) => {
    setCards((cs) => cs.map((c) => (c.key === key ? { ...c, ...patch } : c)));
  };

  const addCard = () => {
    const key = nextKey.current++;
    setCards((cs) => [...cs, { key, cue: '', recall: '' }]);
    setFocusCue(key);
  };

  const removeCard = (key: number) => {
    setCards((cs) => cs.filter((c) => c.key !== key));
  };

  const save = async () => {
    setAttempts((n) => n + 1);
    if (validateCapture(draft).length > 0) return;
    setSaving(true);
    setSaveError(null);
    try {
      const result = await captureSource(draft);
      if (!result.ok) return; // the same rules ran above; nothing to add
      notify({
        route: 'library',
        text: `Saved ${plural(result.cards.length, 'card')} from “${result.source.title}”. They return tomorrow.`,
      });
      navigate('library');
    } catch {
      setSaveError('That did not save. Your writing is still here — please try again.');
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save();
  };

  return (
    <>
      <ScreenTitle lede="Close the book first. Then write down what you want to keep, as a question and an answer in your own words.">
        Capture
      </ScreenTitle>

      <form ref={form} onSubmit={onSubmit} noValidate className="flex flex-col gap-10">
        <section className="flex flex-col gap-6">
          <ChoiceGroup
            legend="What was it?"
            name="kind"
            choices={KINDS}
            value={kind}
            onChange={setKind}
          />
          <TextField
            label="Title"
            placeholder="Make It Stick"
            autoComplete="off"
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
            }}
            error={messageFor(issues, 'title')}
          />
        </section>

        <ol className="flex flex-col gap-10">
          {cards.map((card, index) => (
            <li key={card.key}>
              <fieldset className="flex flex-col gap-5 border-t border-hairline pt-6">
                <legend className="float-left mb-1 flex w-full items-baseline justify-between text-sm font-medium text-ink-muted">
                  <span>Card {index + 1}</span>
                  {cards.length > 1 ? (
                    <Button
                      variant="quiet"
                      aria-label={`Remove card ${String(index + 1)}`}
                      onClick={() => {
                        removeCard(card.key);
                      }}
                    >
                      Remove
                    </Button>
                  ) : null}
                </legend>
                <TextArea
                  label="Cue"
                  hint="The question you will be asked. Only this is shown at first."
                  placeholder="Why does rereading feel like learning?"
                  rows={2}
                  data-cue={card.key}
                  className="font-serif text-lg"
                  value={card.cue}
                  onChange={(e) => {
                    updateCard(card.key, { cue: e.target.value });
                  }}
                  error={messageFor(issues, 'cue', index)}
                />
                <TextArea
                  label="Recall"
                  hint="The answer, from memory. Revealed after you have tried."
                  placeholder={RECALL_PROMPT}
                  rows={4}
                  className="font-serif text-lg"
                  value={card.recall}
                  onChange={(e) => {
                    updateCard(card.key, { recall: e.target.value });
                  }}
                  error={messageFor(issues, 'recall', index)}
                />
              </fieldset>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-hairline pt-6">
          <Button onClick={addCard}>Add another card</Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving…' : 'Save to library'}
          </Button>
        </div>
        {saveError ? (
          <p role="alert" className="text-sm text-danger">
            {saveError}
          </p>
        ) : null}
      </form>
    </>
  );
}
