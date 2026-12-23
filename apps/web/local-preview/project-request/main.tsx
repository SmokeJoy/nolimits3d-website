import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

// Same prebuilt design-system stylesheet used by the production entry point;
// the preview adds only its own token-based layout rules.
import '@atlas/ui/styles.css';

import { ProjectRequestPreviewApp } from './ProjectRequestPreviewApp';
import './project-request-preview.css';

const container = document.getElementById('root');

if (container === null) {
  throw new Error('Root container "#root" not found');
}

createRoot(container).render(
  <StrictMode>
    <ProjectRequestPreviewApp />
  </StrictMode>,
);
