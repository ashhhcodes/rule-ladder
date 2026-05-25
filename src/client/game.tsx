import './index.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { RuleLadderDashboard } from './RuleLadderDashboard';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RuleLadderDashboard />
  </StrictMode>
);
