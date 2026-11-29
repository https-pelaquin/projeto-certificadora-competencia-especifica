import { QueryClient } from '@tanstack/react-query';

// Erros 4xx (404 de ano sem orçamento, 403, 422...) não mudam ao repetir:
// falham na hora. Rede e 5xx ainda têm uma nova tentativa.
// Lê `status` sem importar ApiError para não criar ciclo com api-client.ts.
function shouldRetry(failureCount: number, error: Error) {
  const status = (error as { status?: unknown }).status;
  if (typeof status === 'number' && status >= 400 && status < 500) return false;
  return failureCount < 1;
}

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      staleTime: 1000 * 60 * 3, // 3 minutos
      retry: shouldRetry,
    },
  },
});
