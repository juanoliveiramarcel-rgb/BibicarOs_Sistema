import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { SecretPromptHost } from './components/SecretPromptModal.tsx';
import { VaultGate } from './components/VaultGate.tsx';
import { UnsavedDataBanner } from './components/UnsavedDataBanner.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <>
    <SecretPromptHost />
    <UnsavedDataBanner />
    <ErrorBoundary>
      <VaultGate>
        <App />
      </VaultGate>
    </ErrorBoundary>
  </>
);
