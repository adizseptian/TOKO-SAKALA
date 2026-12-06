import { QueryClient } from '@tanstack/react-query';

export const TOKO_LEDGER_QUERY_KEY = ['toko-ledger-snapshot'] as const;

export const appQueryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
    mutations: {
      retry: 0,
    },
  },
});
