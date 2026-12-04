import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register offline Service Worker (fails silently in unsupported environments)
try {
  registerSW({ immediate: true });
} catch {
  // Ignore SW registration failure inside restricted iframes
}

createRoot(document.getElementById('root')!).render(<App />);
