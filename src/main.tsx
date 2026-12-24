import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
// In the public demo, vite.config.ts puts browser/DemoBar.tsx here, which also starts the server in the browser
import {ServerNotice} from './components/ServerNotice.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ServerNotice />
    <App />
  </StrictMode>,
);
