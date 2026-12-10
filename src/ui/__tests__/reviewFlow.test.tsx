// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakes } from '../../application/__tests__/fakes';
import { makeCaptureSource } from '../../application/useCases/captureSource';
import { renderApp, type Fakes } from './renderApp';

// Captured Thursday 10 Dec 09:00 UTC; reviewed Friday 11 Dec at 12:00 UTC, when both are due.
const CAPTURED = new Date('2026-12-10T09:00:00.000Z');
const REVIEW_DAY = new Date('2026-12-11T12:00:00.000Z');

let fakes: Fakes;

async function seed(...cards: Array<[cue: string, recall: string]>) {
  fakes = makeFakes(CAPTURED);
  const result = await makeCaptureSource(fakes)({
    kind: 'book',
    title: 'Make It Stick',
    cards: cards.map(([cue, recall]) => ({ cue, recall })),
  });
  if (!result.ok) throw new Error('seed failed');
  fakes.clock.set(REVIEW_DAY);
  vi.setSystemTime(REVIEW_DAY);
  return result.cards;
}

/** The answer region, found by id because a hidden element has no accessible name to query by. */
const answer = () => document.getElementById('answer')!;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('review flow', () => {
  it('Today shows what is due and starts a review', async () => {
    await seed(['Why space reviews?', 'Spacing flattens the forgetting curve.']);
    const user = renderApp('#/', fakes);
    expect(await screen.findByText('1 card to come back to.')).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Begin review' }));
    expect(await screen.findByRole('heading', { name: 'Why space reviews?' })).toBeInTheDocument();
  });

  it('shows the cue alone; the recall stays hidden until revealed', async () => {
    await seed(['Why space reviews?', 'Spacing flattens the forgetting curve.']);
    renderApp('#/review', fakes);
    expect(await screen.findByRole('heading', { name: 'Why space reviews?' })).toBeInTheDocument();
    expect(screen.getByText('From Make It Stick')).toBeInTheDocument();
    expect(answer()).not.toBeVisible();
    expect(screen.getByRole('button', { name: 'Reveal the answer' })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.queryByRole('button', { name: /Got it/ })).not.toBeInTheDocument();
  });

  it('Space reveals the answer and moves focus to it', async () => {
    await seed(['Q?', 'The answer in my own words.']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'Q?' });
    await user.keyboard(' ');
    expect(screen.getByRole('region', { name: 'Answer' })).toBe(answer());
    expect(answer()).toBeVisible();
    expect(answer()).toHaveFocus();
    expect(within(answer()).getByText('The answer in my own words.')).toBeInTheDocument();
  });

  it('shows what each grade will do before you choose', async () => {
    await seed(['Q?', 'The answer in my own words.']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'Q?' });
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: /Forgot.*Returns tomorrow/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hazy.*Returns tomorrow/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Got it.*Returns Monday/ })).toBeInTheDocument();
  });

  it('ignores 1, 2 and 3 until the answer is revealed', async () => {
    const [card] = await seed(['Q?', 'The answer in my own words.']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'Q?' });
    await user.keyboard('3');
    expect((await fakes.cards.get(card!.id))?.history).toEqual([]);
  });

  it('grading with a key saves the schedule and advances to the next card', async () => {
    const [first] = await seed(['First?', 'one two three'], ['Second?', 'four five six']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'First?' });
    expect(screen.getByText('Card 1 of 2')).toBeInTheDocument();

    await user.keyboard(' ');
    await user.keyboard('3');

    const second = await screen.findByRole('heading', { name: 'Second?' });
    expect(second).toHaveFocus();
    expect(screen.getByText('Card 2 of 2')).toBeInTheDocument();
    expect(answer()).not.toBeVisible();

    const saved = await fakes.cards.get(first!.id);
    expect(saved?.step).toBe(1);
    expect(saved?.nextReviewAt).toBe('2026-12-14T12:00:00.000Z');
    expect(saved?.history.map((r) => r.grade)).toEqual(['got_it']);
  });

  it('works a queue to empty and says what happened, without keeping score', async () => {
    await seed(['A?', 'one two three'], ['B?', 'four five six'], ['C?', 'seven eight nine']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'A?' });

    await user.keyboard(' ');
    await user.click(screen.getByRole('button', { name: /Got it/ }));
    await screen.findByRole('heading', { name: 'B?' });
    await user.keyboard(' ');
    await user.keyboard('2');
    await screen.findByRole('heading', { name: 'C?' });
    await user.keyboard(' ');
    await user.keyboard('1');

    expect(await screen.findByText('Queue clear.')).toBeInTheDocument();
    expect(
      screen.getByText(/You came back to 3 cards: 1 got it, 1 hazy, 1 forgot/),
    ).toBeInTheDocument();
    expect(await screen.findByText('The next card returns tomorrow.')).toBeInTheDocument();

    const steps = (await fakes.cards.list()).map((c) => [c.cue, c.step]);
    expect(steps).toEqual([
      ['A?', 1],
      ['B?', 0],
      ['C?', 0],
    ]);
  });

  it('lets you write an attempt first, without Space revealing, and shows it beside the answer', async () => {
    await seed(['Q?', 'The real answer here.']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'Q?' });

    await user.type(screen.getByLabelText('Your recall (optional)'), 'my best guess');
    expect(answer()).not.toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Reveal the answer' }));
    expect(within(answer()).getByText('my best guess')).toBeInTheDocument();
    expect(within(answer()).getByText('The real answer here.')).toBeInTheDocument();
  });

  it('Esc leaves review for Today (the first Esc only leaves the text box)', async () => {
    await seed(['Q?', 'The answer in my own words.']);
    const user = renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'Q?' });

    await user.click(screen.getByLabelText('Your recall (optional)'));
    await user.keyboard('{Escape}');
    expect(window.location.hash).toBe('#/review');
    await user.keyboard('{Escape}');
    expect(await screen.findByRole('heading', { level: 1, name: 'Today' })).toBeInTheDocument();
  });

  it('shows the keyboard shortcuts on screen', async () => {
    await seed(['Q?', 'The answer in my own words.']);
    renderApp('#/review', fakes);
    await screen.findByRole('heading', { name: 'Q?' });
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByText('Space')).toBeInTheDocument();
    expect(within(footer).getByText('Esc')).toBeInTheDocument();
  });

  it('says so when nothing is due', async () => {
    fakes = makeFakes(CAPTURED);
    renderApp('#/review', fakes);
    expect(await screen.findByText('Nothing is due right now.')).toBeInTheDocument();
  });
});
