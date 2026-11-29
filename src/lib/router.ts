import { useEffect, useState } from 'react';
import { STANDALONE } from './env';

// En la vista previa (página publicada) no se puede cambiar la ruta del navegador:
// la navegación queda en memoria.
let memPath = '/';

export function navigate(path: string) {
  if (STANDALONE) memPath = path.split('?')[0];
  else history.pushState(null, '', path);
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}

const current = () => (STANDALONE ? memPath : location.pathname);

export function usePath() {
  const [path, setPath] = useState(current);
  useEffect(() => {
    const on = () => setPath(current());
    window.addEventListener('popstate', on);
    return () => window.removeEventListener('popstate', on);
  }, []);
  return path;
}
