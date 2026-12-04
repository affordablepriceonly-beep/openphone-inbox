import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';
import type { Contact } from '../api/client';

export function useContacts(enabled = true) {
  const { data, isLoading, error } = useQuery({
    queryKey: ['contacts'],
    queryFn: () => api.contacts.list({ limit: 50 }),
    staleTime: 5 * 60 * 1000,
    gcTime: 30 * 60 * 1000,
    enabled,
  });

  return {
    contacts: data?.data ?? [],
    nextCursor: data?.nextCursor ?? null,
    isLoading,
    error,
  };
}

export function formatContactName(c: Contact): string | null {
  const parts = [c.firstName, c.lastName].filter(Boolean) as string[];
  if (parts.length) return parts.join(' ');
  if (c.company) return c.company;
  return null;
}
