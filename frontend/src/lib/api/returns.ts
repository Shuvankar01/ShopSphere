import { api } from "./client";
import { num } from "./normalize";
import type { ReturnRequest, ReturnStatus } from "@/lib/types";

type ReturnRaw = Record<string, unknown>;

export function mapReturn(r: ReturnRaw): ReturnRequest {
  return {
    ...(r as unknown as ReturnRequest),
    refund_amount: num(r.refund_amount),
  };
}

const mapReturns = (items: ReturnRaw[]) => items.map(mapReturn);

export const returnsApi = {
  create: (data: {
    order_id: string;
    reason: string;
    description?: string;
    images?: string[];
    items: { order_item_id: string; quantity: number; reason?: string }[];
  }) =>
    api.post<ReturnRequest>("/api/returns", data).then((r) => mapReturn(r as unknown as ReturnRaw)),
  listMine: () =>
    api.get<ReturnRequest[]>("/api/returns").then((r) => mapReturns(r as unknown as ReturnRaw[])),
  get: (id: string) =>
    api.get<ReturnRequest>(`/api/returns/${id}`).then((r) => mapReturn(r as unknown as ReturnRaw)),
  cancel: (id: string) =>
    api
      .post<ReturnRequest>(`/api/returns/${id}/cancel`, {})
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
};

export const adminReturnsApi = {
  list: (order_id?: string) =>
    api
      .get<ReturnRequest[]>(`/api/admin/returns${order_id ? `?order_id=${order_id}` : ""}`)
      .then((r) => mapReturns(r as unknown as ReturnRaw[])),
  get: (id: string) =>
    api
      .get<ReturnRequest>(`/api/admin/returns/${id}`)
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
  approve: (id: string, reason?: string) =>
    api
      .post<ReturnRequest>(`/api/admin/returns/${id}/approve`, { reason })
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
  reject: (id: string, reason?: string) =>
    api
      .post<ReturnRequest>(`/api/admin/returns/${id}/reject`, { reason })
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
  pickup: (id: string) =>
    api
      .post<ReturnRequest>(`/api/admin/returns/${id}/pickup`, {})
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
  receive: (id: string) =>
    api
      .post<ReturnRequest>(`/api/admin/returns/${id}/receive`, {})
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
  complete: (id: string) =>
    api
      .post<ReturnRequest>(`/api/admin/returns/${id}/complete`, {})
      .then((r) => mapReturn(r as unknown as ReturnRaw)),
  refund: (id: string) =>
    api.post<{ refund: import("@/lib/types").Refund; return_status: ReturnStatus }>(
      `/api/admin/returns/${id}/refund`,
      {},
    ),
};
