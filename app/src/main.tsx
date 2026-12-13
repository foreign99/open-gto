import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/index.css';
import './styles/learn.css';
import './styles/preflop-shell.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Missing #root mount element');
}
const root = rootElement;

async function start(): Promise<void> {
  // Development only: the browser tests can swap in fixture lessons. Removed from production builds.
  if (import.meta.env.DEV) {
    const { installDevFixtures } = await import('./dev/fixtures');
    installDevFixtures();
  }
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void start();
