import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource-variable/instrument-sans/standard.css';
import '@fontsource/dm-mono/400.css';
import '@fontsource/dm-mono/500.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/landing.css';
import './styles/flow.css';
import './styles/story.css';
import './styles/summary.css';
import './styles/share.css';
import './styles/themes.css';
import './styles/theme-picker.css';
import './styles/music.css';
import './styles/feedback.css';
import { App } from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
