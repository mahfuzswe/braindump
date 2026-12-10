// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeFakes } from '../../application/__tests__/fakes';
import { makeCaptureSource } from '../../application/useCases/captureSource';
import { makeGetDueQueue } from '../../application/useCases/getDueQueue';
import { makeGetLibrary } from '../../application/useCases/getLibrary';
import { makeGetRetentionSeries } from '../../application/useCases/getRetentionSeries';
import { makeGradeCard } from '../../application/useCases/gradeCard';
import { App } from '../App';
import { UseCasesContext, type UseCases } from '../hooks/useCases';

const NOW = new Date('2026-12-10T09:00:00.000Z');
let fakes: ReturnType<typeof makeFakes>;

function renderApp(hash: string) {
  window.location.hash = hash;
  fakes = makeFakes(NOW);
  const useCases: UseCases = {
    captureSource: makeCaptureSource(fakes),
    gradeCard: makeGradeCard(fakes),
    getDueQueue: makeGetDueQueue(fakes),
    getLibrary: makeGetLibrary(fakes),
    getRetentionSeries: makeGetRetentionSeries(fakes),
  };
  render(
    <UseCasesContext value={useCases}>
      <App />
    </UseCasesContext>,
  );
  return userEvent.setup();
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('capture flow', () => {
  it('invites a first capture when the library is empty', async () => {
    renderApp('#/library');
    expect(await screen.findByText('Nothing captured yet.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Capture your first card' })).toHaveAttribute(
      'href',
      '#/capture',
    );
  });

  it('nudges for the recall in the user’s own words', () => {
    renderApp('#/capture');
    expect(screen.getByLabelText('Recall')).toHaveAttribute(
      'placeholder',
      'In your own words — what is the one idea you want to keep?',
    );
  });

  it('refuses an empty recall, says why, focuses it, and saves nothing', async () => {
    const user = renderApp('#/capture');
    await user.type(screen.getByLabelText('Title'), 'Make It Stick');
    await user.type(screen.getByLabelText('Cue'), 'Why does rereading mislead?');
    await user.click(screen.getByRole('button', { name: 'Save to library' }));

    const recall = screen.getByLabelText('Recall');
    expect(recall).toHaveAttribute('aria-invalid', 'true');
    expect(recall).toHaveAccessibleDescription(/in your own words/i);
    expect(recall).toHaveFocus();
    expect(fakes.store.sources.size + fakes.store.cards.size).toBe(0);
    expect(window.location.hash).toBe('#/capture');
  });

  it('refuses a near-empty recall', async () => {
    const user = renderApp('#/capture');
    await user.type(screen.getByLabelText('Title'), 'T');
    await user.type(screen.getByLabelText('Cue'), 'Q?');
    await user.type(screen.getByLabelText('Recall'), 'it fades');
    await user.click(screen.getByRole('button', { name: 'Save to library' }));
    expect(screen.getByLabelText('Recall')).toHaveAccessibleDescription(/at least 3/);
    expect(fakes.store.cards.size).toBe(0);
  });

  it('flags every missing field at once and clears each as it is fixed', async () => {
    const user = renderApp('#/capture');
    await user.click(screen.getByRole('button', { name: 'Save to library' }));
    expect(screen.getByLabelText('Title')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Cue')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Title')).toHaveFocus();

    await user.type(screen.getByLabelText('Title'), 'Fixed');
    expect(screen.getByLabelText('Title')).not.toHaveAttribute('aria-invalid');
    expect(screen.getByLabelText('Cue')).toHaveAttribute('aria-invalid', 'true');
  });

  it('saves a source with two cards and shows them in the Library', async () => {
    const user = renderApp('#/capture');
    await user.click(screen.getByLabelText('Video'));
    await user.type(screen.getByLabelText('Title'), 'Why we forget');
    await user.type(screen.getByLabelText('Cue'), 'What is the forgetting curve?');
    await user.type(screen.getByLabelText('Recall'), 'Most of what we learn fades within a day.');

    await user.click(screen.getByRole('button', { name: 'Add another card' }));
    const [, cue2] = screen.getAllByLabelText('Cue');
    const [, recall2] = screen.getAllByLabelText('Recall');
    expect(cue2).toHaveFocus();
    await user.type(cue2!, 'What does review mean?');
    await user.type(recall2!, 'Closing the book and asking yourself, not rereading.');

    await user.click(screen.getByRole('button', { name: 'Save to library' }));

    const section = await screen.findByRole('region', { name: 'Why we forget' });
    expect(window.location.hash).toBe('#/library');
    expect(within(section).getByText('Video')).toBeInTheDocument();
    expect(within(section).getByText('What is the forgetting curve?')).toBeInTheDocument();
    expect(within(section).getByText('What does review mean?')).toBeInTheDocument();
    expect(within(section).getAllByText('Returns tomorrow')).toHaveLength(2);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Saved 2 cards from “Why we forget”. They return tomorrow.',
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Library' })).toHaveFocus();
  });

  it('keeps the recall hidden in the Library until asked for', async () => {
    const user = renderApp('#/capture');
    await user.type(screen.getByLabelText('Title'), 'T');
    await user.type(screen.getByLabelText('Cue'), 'Q?');
    await user.type(screen.getByLabelText('Recall'), 'a secret answer here');
    await user.click(screen.getByRole('button', { name: 'Save to library' }));

    const answer = await screen.findByText('a secret answer here');
    expect(answer).not.toBeVisible();
    await user.click(screen.getByText('Show recall'));
    expect(answer).toBeVisible();
  });

  it('removes a card from the draft', async () => {
    const user = renderApp('#/capture');
    await user.click(screen.getByRole('button', { name: 'Add another card' }));
    expect(screen.getAllByLabelText('Cue')).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Remove card 2' }));
    expect(screen.getAllByLabelText('Cue')).toHaveLength(1);
    expect(screen.queryByRole('button', { name: /Remove card/ })).not.toBeInTheDocument();
  });
});
