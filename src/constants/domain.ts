export const CROP_CATEGORIES = [
  "Fruit",
  "Vegetable",
  "Rice & Grain",
  "Fish",
  "Honey & Dairy",
  "Spice",
] as const;

export type CropCategory = (typeof CROP_CATEGORIES)[number];

export const BATCH_STATUSES = ["open", "dispatched", "delivered", "cancelled"] as const;

export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const BATCH_SORTS = ["latest", "price-asc", "price-desc", "harvest-soonest"] as const;

export type BatchSort = (typeof BATCH_SORTS)[number];

export const ORDER_STATUSES = [
  "pending",
  "confirmed",
  "dispatched",
  "delivered",
  "failed",
  "cancelled",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = ["unpaid", "paid", "refund_pending"] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const GATEWAY_PAYMENT_STATUSES = ["VALID", "FAILED", "CANCELLED"] as const;

export type GatewayPaymentStatus = (typeof GATEWAY_PAYMENT_STATUSES)[number];
