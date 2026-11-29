import { useQuery } from '@tanstack/react-query';
import { fetchMyApprovalLimit, fetchRequests } from './requests-api';

/** Chaves de cache padronizadas do TanStack Query para solicitações */
export const requestsQueryKeys = {
  all: ['requests'] as const,
  list: (requesterId?: number) => [...requestsQueryKeys.all, 'list', requesterId] as const,
  // Sob 'requests' para ser invalidado junto quando uma solicitação muda.
  myLimit: () => [...requestsQueryKeys.all, 'my-limit'] as const,
};

/** Hook das solicitações do próprio usuário logado (`GET /api/requests?requesterId=`). */
export function useRequests(requesterId: number | undefined) {
  return useQuery({
    queryKey: requestsQueryKeys.list(requesterId),
    queryFn: () => fetchRequests(requesterId as number),
    enabled: requesterId !== undefined,
  });
}


/** Limite acumulado do próprio solicitante (`GET /api/approval-limits/me`). */
export function useMyApprovalLimit() {
  return useQuery({
    queryKey: requestsQueryKeys.myLimit(),
    queryFn: fetchMyApprovalLimit,
  });
}
