import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@appica/ui-react/providers/theme-provider';
import { ReducedMotionProvider } from '@appica/ui-react/providers/reduced-motion-provider';
import { ToastProvider, Toaster } from '@appica/ui-react/toast';
import { toastManager } from '@/lib/toast';
import './index.css';
import App from './App.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider defaultTheme="dark" enableSystem>
      <ReducedMotionProvider>
        <ToastProvider toastManager={toastManager} timeout={5000}>
          <App />
          <Toaster position="bottom-right" />
        </ToastProvider>
      </ReducedMotionProvider>
    </ThemeProvider>
  </StrictMode>
);
