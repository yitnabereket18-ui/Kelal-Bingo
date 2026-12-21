import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register offline-first service worker (auto updates when new build available)
registerSW({ immediate: true });

createRoot(document.getElementById('root')!).render(<App />);
