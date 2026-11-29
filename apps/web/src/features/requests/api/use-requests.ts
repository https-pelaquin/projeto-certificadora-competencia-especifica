import { useQuery } from '@tanstack/react-query';
import { fetchRequests } from './requests-api';

/** Chaves de cache padronizadas do TanStack Query para solicitações */
export const requestsQueryKeys = {
  all: ['requests'] as const,
  list: (requesterId?: number) => [...requestsQueryKeys.all, 'list', requesterId] as const,
};

/** Hook das solicitações do próprio usuário logado (`GET /api/requests?requesterId=`). */
export function useRequests(requesterId: number | undefined) {
  return useQuery({
    queryKey: requestsQueryKeys.list(requesterId),
    queryFn: () => fetchRequests(requesterId as number),
    enabled: requesterId !== undefined,
  });
}

