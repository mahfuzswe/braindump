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

createRoot(root).render(
  <StrictMode>
    <UseCasesContext value={useCases}>
      <App />
    </UseCasesContext>
  </StrictMode>,
);
