import { createContext, useContext } from 'react';
import type { ExportLibrary, ImportLibrary } from '../../application/useCases/backup';
import type { CaptureSource } from '../../application/useCases/captureSource';
import type { GetDueQueue } from '../../application/useCases/getDueQueue';
import type { GetLibrary } from '../../application/useCases/getLibrary';
import type { GetRetentionSeries } from '../../application/useCases/getRetentionSeries';
import type { GradeCard } from '../../application/useCases/gradeCard';

/** What the UI may call. Supplied by the composition root (or by fakes in tests). */
export interface UseCases {
  readonly captureSource: CaptureSource;
  readonly gradeCard: GradeCard;
  readonly getDueQueue: GetDueQueue;
  readonly getLibrary: GetLibrary;
  readonly getRetentionSeries: GetRetentionSeries;
  readonly exportLibrary: ExportLibrary;
  readonly importLibrary: ImportLibrary;
}

export const UseCasesContext = createContext<UseCases | null>(null);

export function useUseCases(): UseCases {
  const useCases = useContext(UseCasesContext);
  if (!useCases) throw new Error('UseCasesContext is missing: wrap the app in <UseCasesContext>');
  return useCases;
}
