import { useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

function initial(): Theme {
  try {
    const saved = localStorage.getItem('crm-tema');
    if (saved === 'light' || saved === 'dark') return saved;
  } catch { /* sem armazenamento: usa o padrão */ }
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(initial);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('crm-tema', theme); } catch { /* ignora */ }
  }, [theme]);
  return { theme, toggle: () => setTheme((t) => (t === 'dark' ? 'light' : 'dark')) };
}

document.documentElement.dataset.theme = initial();
