import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

// A new version of the site deletes the old page files, so a tab left open asks
// for files that are gone. Reload once to get the new ones, but never in a loop.
window.addEventListener('vite:preloadError', () => {
  const key = 'reloaded-for-new-version';
  try {
    if (Date.now() - Number(sessionStorage.getItem(key)) < 60000) return;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    return; // without storage a loop could not be stopped
  }
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
