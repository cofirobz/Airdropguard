import { createRoot } from 'react-dom/client';
import { HelmetProvider } from 'react-helmet-async';
import App from './App.tsx';
import './index.css';

// Critical #5, Finding 1, Phase 2A: the homepage and the 4 known article
// routes are served with build-time-prerendered SEO tags (see
// vite.config.ts's staticSeoGeneratorPlugin) so non-JS crawlers/social
// previews see correct metadata. react-helmet-async has no awareness of
// tags it did not itself render, so without removing the prerendered ones
// first, its own (also correct) tags would coexist as duplicate DOM nodes
// once hydrated — the same class of bug Stage A fixed, just with matching
// rather than mismatched values. Routes without prerendered tags (every
// other page) are unaffected — this is a no-op there.
document.querySelectorAll('[data-seo-prerendered]').forEach((el) => el.remove());

createRoot(document.getElementById('root')!).render(
  <HelmetProvider>
    <App />
  </HelmetProvider>
);