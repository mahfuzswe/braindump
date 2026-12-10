import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import '../ui/styles/index.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { UseCasesContext } from '../ui/hooks/useCases';
import { App } from '../ui/App';
import { createContainer } from './container';

const root = document.getElementById('root');
if (!root) throw new Error('Missing #root element');

const useCases = createContainer();

// Offline after the first load (ADR 0008). Production only, so dev never serves stale code.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      // Not fatal: the app still works online; it just won't be available offline.
    });
  });
}

createRoot(root).render(
  <StrictMode>
    <UseCasesContext value={useCases}>
      <App />
    </UseCasesContext>
  </StrictMode>,
);
