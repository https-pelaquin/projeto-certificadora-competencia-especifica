import { apiClient } from '@/lib/api-client';
import { cancelOperationalRequest } from '@/features/operational-requests/api/operational-requests-api';
import type {
  CancelRequestPayload,
  CreateRequestPayload,
  OperationalRequest,
  RequestsListResponse,
  UpdateRequestPayload,
} from '@/types';

/**
 * Obtém as solicitações do próprio usuário (`GET /api/requests`).
 * O `requesterId` é necessário porque quem tem `requests:readAll` (chefe) receberia as do departamento inteiro.
 */
export function fetchRequests(requesterId: number): Promise<RequestsListResponse> {
  return apiClient.get<RequestsListResponse>(
    `/api/requests?page=1&pageSize=100&requesterId=${requesterId}`,
  );
}

/** Limite vigente do próprio solicitante: acumulado na janela móvel e saldo restante (null sem limite). */
export interface MyApprovalLimit {
  limit: string;
  periodMonths: number;
  periodStart: string;
  periodEnd: string;
  accumulated: string;
  remaining: string;
}

export function fetchMyApprovalLimit(): Promise<MyApprovalLimit | null> {
  return apiClient.get<MyApprovalLimit | null>('/api/approval-limits/me');
}

/** Cria uma nova solicitação financeira (`POST /api/requests`) */
export function createRequest(
  payload: CreateRequestPayload,
): Promise<OperationalRequest> {
  return apiClient.post<OperationalRequest>('/api/requests', payload);
}

/** Atualiza uma solicitação existente respeitando a imutabilidade de valor pós-aprovação */
export function updateRequest(
  id: number | string,
  payload: UpdateRequestPayload,
): Promise<OperationalRequest> {
  return apiClient.patch<OperationalRequest>(
    `/api/requests/${encodeURIComponent(String(id))}`,
    payload,
  );
}

/** Cancela uma solicitação financeira via `POST /api/requests/:id/cancel` */
export function cancelRequest(
  id: number | string,
  payload: CancelRequestPayload = {},
): Promise<OperationalRequest> {
  return cancelOperationalRequest(Number(id), payload);
}

