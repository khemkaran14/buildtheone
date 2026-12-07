import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from './api';
import type { User, BrandDoc, Project, ProjectSummary } from './types';

export const useMe = () => useQuery({ queryKey: ['me'], queryFn: () => api.get<{ user: User }>('/api/auth/me').then((r) => r.user), retry: false, staleTime: 60_000 });
export const useAuthStatus = () => useQuery({ queryKey: ['auth-status'], queryFn: () => api.get<{ needsSetup: boolean; registrationOpen: boolean; storage: string }>('/api/auth/status') });
export const useBrands = () => useQuery({ queryKey: ['brands'], queryFn: () => api.get<{ brands: BrandDoc[]; activeBrandId?: string }>('/api/brands') });
export function useActiveBrand() {
  const q = useBrands();
  const brand = q.data?.brands.find((b) => b._id === q.data?.activeBrandId) ?? q.data?.brands[0];
  return { ...q, brand };
}
export const useProject = (id?: string) => useQuery({ queryKey: ['project', id], queryFn: () => api.get<{ project: Project }>(`/api/projects/${id}`).then((r) => r.project), enabled: !!id, staleTime: Infinity, refetchOnWindowFocus: false });
export const useProjects = (params: Record<string, string | undefined>) => {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return useQuery({ queryKey: ['projects', qs], queryFn: () => api.get<{ items: ProjectSummary[]; total: number; page: number; pages: number }>(`/api/projects?${qs}`), placeholderData: (p) => p });
};
export function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}
export function useLogout() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => api.post('/api/auth/logout'), onSuccess: () => { qc.clear(); window.location.href = '/login'; } });
}
