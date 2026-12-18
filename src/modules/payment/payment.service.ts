import { z } from "zod";
import type { AuthUser } from "../../types/auth";
import { BatchModel } from "../batch/batch.model";
import { OrderModel } from "../order/order.model";
import { PaymentModel } from "./payment.model";
import { validateSslPayment } from "./sslcommerz.service";

const callbackSchema = z
  .object({
    tran_id: z.string().optional(),
    tranId: z.string().optional(),
    val_id: z.string().optional(),
    valId: z.string().optional(),
    card_type: z.string().optional(),
    cardType: z.string().optional(),
  })
  .passthrough();

export type CallbackOutcome = {
  result: "confirmed" | "refund_pending" | "duplicate" | "failed";
  tranId: string;
  orderId?: string;
  batchId?: string;
};

export type PaymentDto = {
  id: string;
  orderId: string;
  batchId: string;
  tranId: string;
  valId: string | null;
  amount: number;
  currency: string;
  status: string;
  cardType: string | null;
  buyerEmail: string;
  operatorEmail: string;
  cropName: string;
  createdAt: string | null;
};

type OrderLike = Record<string, unknown>;

function serializeDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

export function toPaymentDto(doc: OrderLike): PaymentDto {
  return {
    id: String(doc._id ?? ""),
    orderId: String(doc.orderId ?? ""),
    batchId: String(doc.batchId ?? ""),
    tranId: String(doc.tranId ?? ""),
    valId: doc.valId ? String(doc.valId) : null,
    amount: Number(doc.amount ?? 0),
    currency: String(doc.currency ?? "BDT"),
    status: String(doc.status ?? ""),
    cardType: doc.cardType ? String(doc.cardType) : null,
    buyerEmail: String(doc.buyerEmail ?? ""),
    operatorEmail: String(doc.operatorEmail ?? ""),
    cropName: String(doc.cropName ?? ""),
    createdAt: serializeDate(doc.createdAt),
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function parseCallback(body: unknown) {
  const parsed = callbackSchema.parse(body ?? {});
  return {
    tranId: (parsed.tran_id || parsed.tranId || "").trim(),
    valId: (parsed.val_id || parsed.valId || "").trim() || undefined,
    cardType: (parsed.card_type || parsed.cardType || "").trim() || undefined,
  };
}

async function recordPayment(
  order: OrderLike,
  status: "VALID" | "FAILED" | "CANCELLED",
  details: { valId?: string; cardType?: string } = {},
): Promise<void> {
  const tranId = String(order.tranId);
  if (await PaymentModel.exists({ tranId, status })) return;

  try {
    await PaymentModel.create({
      orderId: order._id,
      batchId: order.batchId,
      tranId,
      valId: status === "VALID" ? details.valId : undefined,
      amount: Number(order.totalAmount),
      currency: "BDT",
      status,
      cardType: details.cardType,
      buyerEmail: order.buyerEmail,
      operatorEmail: order.operatorEmail,
      cropName: order.cropName,
    });
  } catch (error) {
    // A concurrent callback may have inserted the same attempt first.
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) {
      throw error;
    }
  }
}

async function markFailed(
  order: OrderLike,
  status: "FAILED" | "CANCELLED",
  cardType?: string,
): Promise<CallbackOutcome> {
  await OrderModel.updateOne(
    { _id: order._id, status: "pending", paymentStatus: "unpaid" },
    { $set: { status: "failed" } },
  );
  await recordPayment(order, status, { cardType });
  return {
    result: "failed",
    tranId: String(order.tranId),
    orderId: String(order._id),
    batchId: String(order.batchId),
  };
}

async function markRefundPending(
  order: OrderLike,
  details: { valId?: string; cardType?: string },
): Promise<CallbackOutcome> {
  await OrderModel.updateOne(
    { _id: order._id },
    { $set: { status: "cancelled", paymentStatus: "refund_pending" } },
  );
  await recordPayment(order, "VALID", details);
  return {
    result: "refund_pending",
    tranId: String(order.tranId),
    orderId: String(order._id),
    batchId: String(order.batchId),
  };
}

/**
 * Success callbacks are never trusted: the transaction is validated with SSLCommerz,
 * amount/tranId are checked against the local order, and stock is reserved atomically.
 */
export async function handleSuccessCallback(body: unknown): Promise<CallbackOutcome> {
  const { tranId, valId, cardType } = parseCallback(body);
  if (!tranId) {
    return { result: "failed", tranId };
  }

  const order = await OrderModel.findOne({ tranId }).lean();
  if (!order) {
    return { result: "failed", tranId };
  }

  const currentStatus = String(order.status);
  const currentPaymentStatus = String(order.paymentStatus);
  if (currentPaymentStatus === "paid" || ["confirmed", "dispatched", "delivered"].includes(currentStatus)) {
    await recordPayment(order, "VALID", { valId, cardType });
    return {
      result: currentPaymentStatus === "refund_pending" ? "refund_pending" : "duplicate",
      tranId,
      orderId: String(order._id),
      batchId: String(order.batchId),
    };
  }

  if (currentPaymentStatus === "refund_pending") {
    await recordPayment(order, "VALID", { valId, cardType });
    return {
      result: "refund_pending",
      tranId,
      orderId: String(order._id),
      batchId: String(order.batchId),
    };
  }

  const validation = valId ? await validateSslPayment(valId) : null;
  if (
    !validation ||
    validation.tranId !== tranId ||
    !Number.isFinite(validation.amount) ||
    Math.abs(validation.amount - Number(order.totalAmount)) > 0.01 ||
    validation.currency !== "BDT"
  ) {
    return markFailed(order, "FAILED", cardType || validation?.cardType);
  }

  // Claim the order first so duplicate callbacks cannot decrement stock twice.
  const claimed = await OrderModel.findOneAndUpdate(
    {
      _id: order._id,
      status: { $in: ["pending", "failed"] },
      paymentStatus: "unpaid",
    },
    { $set: { status: "confirmed", paymentStatus: "paid" } },
    { new: true },
  ).lean();

  if (!claimed) {
    const latest = await OrderModel.findById(order._id).lean();
    if (latest?.paymentStatus === "refund_pending") {
      await recordPayment(order, "VALID", { valId: validation.valId, cardType: validation.cardType });
      return {
        result: "refund_pending",
        tranId,
        orderId: String(order._id),
        batchId: String(order.batchId),
      };
    }
    return {
      result: "duplicate",
      tranId,
      orderId: String(order._id),
      batchId: String(order.batchId),
    };
  }

  const batch = await BatchModel.findById(order.batchId).lean();
  // A pending unpaid order must never become normal fulfilment if its batch was closed.
  if (!batch || batch.status !== "open") {
    return markRefundPending(order, { valId: validation.valId, cardType: validation.cardType });
  }

  // Challenge 4: one atomic conditional update; availableKg can never go below zero.
  const reserved = await BatchModel.findOneAndUpdate(
    {
      _id: order.batchId,
      status: "open",
      availableKg: { $gte: Number(order.quantityKg) },
    },
    { $inc: { availableKg: -Number(order.quantityKg) } },
    { new: true },
  ).lean();

  if (!reserved) {
    return markRefundPending(order, { valId: validation.valId, cardType: validation.cardType });
  }

  await recordPayment(order, "VALID", {
    valId: validation.valId,
    cardType: validation.cardType || cardType,
  });

  return {
    result: "confirmed",
    tranId,
    orderId: String(order._id),
    batchId: String(order.batchId),
  };
}

export async function handleFailCallback(body: unknown): Promise<CallbackOutcome> {
  const { tranId, cardType } = parseCallback(body);
  if (!tranId) return { result: "failed", tranId };
  const order = await OrderModel.findOne({ tranId }).lean();
  if (!order) return { result: "failed", tranId };
  if (
    !["pending", "failed"].includes(String(order.status)) ||
    (await PaymentModel.exists({ tranId, status: "FAILED" })) ||
    (await PaymentModel.exists({ tranId, status: "CANCELLED" }))
  ) {
    return {
      result: "duplicate",
      tranId,
      orderId: String(order._id),
      batchId: String(order.batchId),
    };
  }
  return markFailed(order, "FAILED", cardType);
}

export async function handleCancelCallback(body: unknown): Promise<CallbackOutcome> {
  const { tranId, cardType } = parseCallback(body);
  if (!tranId) return { result: "failed", tranId };
  const order = await OrderModel.findOne({ tranId }).lean();
  if (!order) return { result: "failed", tranId };
  if (
    !["pending", "failed"].includes(String(order.status)) ||
    (await PaymentModel.exists({ tranId, status: "CANCELLED" })) ||
    (await PaymentModel.exists({ tranId, status: "FAILED" }))
  ) {
    return {
      result: "duplicate",
      tranId,
      orderId: String(order._id),
      batchId: String(order.batchId),
    };
  }
  return markFailed(order, "CANCELLED", cardType);
}

/** Server-to-server IPN backup: uses the same guarded handlers, but never redirects. */
export async function handleIpn(body: unknown) {
  const raw = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const status = String(raw.status || raw.payment_status || "").toUpperCase();
  if (status === "VALID") return handleSuccessCallback(body);
  if (status === "CANCELLED") return handleCancelCallback(body);
  if (status === "FAILED") return handleFailCallback(body);
  return { result: "failed", tranId: String(raw.tran_id || raw.tranId || "") };
}

export async function listMyPayments(user: AuthUser): Promise<PaymentDto[]> {
  const docs = await PaymentModel.find({ buyerEmail: normalizeEmail(user.email) })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((doc) => toPaymentDto(doc));
}

