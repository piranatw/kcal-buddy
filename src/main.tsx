import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './store/store';
import { MascotProvider } from './mascot';
import { ToastProvider } from './components/ui';
import './styles/index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <AppProvider>
        <MascotProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </MascotProvider>
      </AppProvider>
    </BrowserRouter>
  </StrictMode>,
);

// Service worker (public/sw.js) — only in production builds / secure contexts.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
}
