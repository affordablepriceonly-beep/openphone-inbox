import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

export function usePhoneNumbers(enabled = true) {
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['phoneNumbers'],
    queryFn: async () => {
      const all = [];
      let cursor: string | null = null;
      do {
        const page = await api.phoneNumbers.list({
          limit: 50,
          ...(cursor ? { after: cursor } : {}),
        });
        all.push(...page.data);
        cursor = page.nextCursor;
      } while (cursor);
      return all;
    },
    staleTime: 5 * 60 * 1000,
    enabled,
  });

  return { phoneNumbers: data ?? [], isLoading, error, refetch };
}