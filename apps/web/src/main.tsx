import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, HashRouter } from 'react-router-dom';
import App from './App';
import { STATIC_SNAPSHOT } from './lib/api';
import './index.css';

const root = document.getElementById('root');
if (!root) throw new Error('missing #root');

// Static GitHub Pages build has no server-side rewrites, so deep links use hash routes.
const Router = STATIC_SNAPSHOT ? HashRouter : BrowserRouter;

createRoot(root).render(
  <StrictMode>
    <Router>
      <App />
    </Router>
  </StrictMode>,
);