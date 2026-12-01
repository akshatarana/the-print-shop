import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/services/api';
import { setCurrency } from '@/utils/format';

export interface StaffUser { _id: string; name: string; role: string; title?: string; email?: string; phone?: string; active?: boolean; lastLoginAt?: string }

export function useStaff(roles?: string[]) {
  return useQuery({
    queryKey: ['users', roles?.join(',') ?? 'all'],
    queryFn: () => api.get<StaffUser[]>('/users', { role: roles?.join(',') }),
    staleTime: 5 * 60_000,
  });
}

export function useSettings() {
  const q = useQuery({ queryKey: ['settings'], queryFn: () => api.get('/settings'), staleTime: 10 * 60_000 });
  if (q.data?.currency) setCurrency(q.data.currency);
  return q;
}

export function useDebounce<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}
