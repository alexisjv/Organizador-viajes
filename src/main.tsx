import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import './lib/theme-mode';
import { ConfettiLayer } from './components/Confetti';
import { usePath } from './lib/router';
import { Home } from './pages/Home';
import { TripPage } from './pages/TripPage';

function App() {
  const path = usePath();
  const m = /^\/t\/([a-z0-9]+)/i.exec(path);
  return m ? <TripPage key={m[1]} id={m[1]} /> : <Home />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ConfettiLayer />
  </StrictMode>,
);
