import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { makeFakes } from '../../application/__tests__/fakes';
import { makeExportLibrary, makeImportLibrary } from '../../application/useCases/backup';
import { makeCaptureSource } from '../../application/useCases/captureSource';
import { makeGetDueQueue } from '../../application/useCases/getDueQueue';
import { makeGetLibrary } from '../../application/useCases/getLibrary';
import { makeGetRetentionSeries } from '../../application/useCases/getRetentionSeries';
import { makeGradeCard } from '../../application/useCases/gradeCard';
import { App } from '../App';
import { UseCasesContext, type UseCases } from '../hooks/useCases';

export type Fakes = ReturnType<typeof makeFakes>;

/** Real use cases over in-memory fakes, so UI tests exercise behaviour, not mocks. */
export function makeUseCases(fakes: Fakes): UseCases {
  return {
    captureSource: makeCaptureSource(fakes),
    gradeCard: makeGradeCard(fakes),
    getDueQueue: makeGetDueQueue(fakes),
    getLibrary: makeGetLibrary(fakes),
    getRetentionSeries: makeGetRetentionSeries(fakes),
    exportLibrary: makeExportLibrary(fakes),
    importLibrary: makeImportLibrary(fakes),
  };
}

/** Renders the whole app at `hash` against the given fakes. */
export function renderApp(hash: string, fakes: Fakes) {
  window.location.hash = hash;
  render(
    <UseCasesContext value={makeUseCases(fakes)}>
      <App />
    </UseCasesContext>,
  );
  return userEvent.setup();
}
