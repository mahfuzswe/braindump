import { describe, expect, it } from 'vitest';
import { normaliseCapture, validateCapture, wordCount, type CaptureDraft } from '../capture';

const valid: CaptureDraft = {
  kind: 'book',
  title: 'Make It Stick',
  cards: [
    { cue: 'Why does rereading feel effective?', recall: 'Familiarity is mistaken for mastery.' },
  ],
};

describe('validateCapture', () => {
  it('accepts a source with one well-formed card', () => {
    expect(validateCapture(valid)).toEqual([]);
  });

  it('refuses a blank title', () => {
    expect(validateCapture({ ...valid, title: '   ' })).toEqual([
      { field: 'title', problem: 'empty' },
    ]);
  });

  it('refuses a source with no cards — the card is the point', () => {
    expect(validateCapture({ ...valid, cards: [] })).toEqual([{ field: 'cards', problem: 'none' }]);
  });

  it('refuses a blank cue', () => {
    expect(validateCapture({ ...valid, cards: [{ cue: ' ', recall: 'one two three' }] })).toEqual([
      { field: 'cue', index: 0, problem: 'empty' },
    ]);
  });

  it('refuses an empty recall', () => {
    expect(validateCapture({ ...valid, cards: [{ cue: 'q', recall: ' \n ' }] })).toEqual([
      { field: 'recall', index: 0, problem: 'empty' },
    ]);
  });

  it('refuses a near-empty recall of fewer than three words', () => {
    expect(validateCapture({ ...valid, cards: [{ cue: 'q', recall: 'spacing works' }] })).toEqual([
      { field: 'recall', index: 0, problem: 'too_short' },
    ]);
  });

  it('reports every problem, with the index of the card it belongs to', () => {
    const issues = validateCapture({
      kind: 'video',
      title: '',
      cards: [
        { cue: 'fine', recall: 'this one is fine' },
        { cue: '', recall: 'ok' },
      ],
    });
    expect(issues).toEqual([
      { field: 'title', problem: 'empty' },
      { field: 'cue', index: 1, problem: 'empty' },
      { field: 'recall', index: 1, problem: 'too_short' },
    ]);
  });
});

describe('wordCount', () => {
  it.each([
    ['', 0],
    ['   ', 0],
    ['one', 1],
    ['  two   words ', 2],
    ['line\nbreaks\tand tabs', 4],
    ['যা পড়েন বা দেখেন', 4],
  ])('counts %j as %i words', (text, n) => {
    expect(wordCount(text)).toBe(n);
  });
});

describe('normaliseCapture', () => {
  it('trims the title, cues and recalls', () => {
    expect(
      normaliseCapture({
        kind: 'article',
        title: '  T ',
        cards: [{ cue: ' q ', recall: '\n a b c \n' }],
      }),
    ).toEqual({ kind: 'article', title: 'T', cards: [{ cue: 'q', recall: 'a b c' }] });
  });
});
