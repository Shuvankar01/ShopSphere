import { api } from "./client";
import { num } from "./normalize";
import type { ShippingMethod } from "@/lib/types";

type ShippingMethodRaw = Record<string, unknown>;

function mapMethod(m: ShippingMethodRaw | ShippingMethod): ShippingMethod {
  const method = m as ShippingMethodRaw;
  return {
    ...(m as ShippingMethod),
    charge: num(method.charge) ?? 0,
    estimated_days_min: (method.estimated_days_min as number) ?? 0,
    estimated_days_max: (method.estimated_days_max as number) ?? 0,
  };
}

export const shippingApi = {
  list: () =>
    api.get<ShippingMethod[]>("/api/shipping/methods").then((list) => list.map(mapMethod)),
};
