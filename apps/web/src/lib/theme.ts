import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useMe } from './queries';
import { api } from './api';

const media = () => window.matchMedia('(prefers-color-scheme: dark)');
export function applyTheme(mode: 'light' | 'dark' | 'system') {
  const dark = mode === 'dark' || (mode === 'system' && media().matches);
  document.documentElement.classList.toggle('dark', dark);
  localStorage.setItem('studio-theme', mode);
  return dark ? 'dark' : 'light';
}
export function useThemeMode() {
  const me = useMe();
  const qc = useQueryClient();
  const mode = me.data?.settings.themeMode ?? ((localStorage.getItem('studio-theme') as 'light' | 'dark' | 'system') || 'dark');
  const [resolved, setResolved] = useState<'light' | 'dark'>(() => applyTheme(mode));
  useEffect(() => { setResolved(applyTheme(mode)); }, [mode]);
  const m = useMutation({ mutationFn: (themeMode: string) => api.put('/api/auth/me', { themeMode }), onSuccess: () => qc.invalidateQueries({ queryKey: ['me'] }) });
  return { mode, resolved, setMode: (x: 'light' | 'dark' | 'system') => { setResolved(applyTheme(x)); m.mutate(x); }, toggle: () => { const n = resolved === 'dark' ? 'light' : 'dark'; setResolved(applyTheme(n)); m.mutate(n); } };
}
