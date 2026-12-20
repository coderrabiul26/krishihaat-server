import { z } from "zod";
import type { AuthUser } from "../../types/auth";
import { BatchModel } from "../batch/batch.model";
import { OrderModel } from "../order/order.model";
import { PaymentModel } from "./payment.model";
import { retrieveStripeCheckoutSession } from "./stripe.service";

const callbackSchema = z
  .object({
    tran_id: z.string().optional(),
    tranId: z.string().optional(),
    session_id: z.string().optional(),
    sessionId: z.string().optional(),
    orderId: z.string().optional(),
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
    sessionId: (parsed.session_id || parsed.sessionId || "").trim() || undefined,
    orderId: (parsed.orderId || "").trim() || undefined,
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
    // A concurrent callback/webhook may have inserted the same attempt first.
    if (!(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === 11000)) {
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

async function findOrderForVerification(input: { tranId?: string; sessionId?: string; orderId?: string }) {
  if (input.tranId) {
    const order = await OrderModel.findOne({ tranId: input.tranId }).lean();
    if (order) return order;
  }
  if (input.orderId && /^[a-fA-F0-9]{24}$/.test(input.orderId)) {
    const order = await OrderModel.findById(input.orderId).lean();
    if (order) return order;
  }
  if (input.sessionId) {
    // Fallback: resolve via Stripe session when only session_id is available.
    const session = await retrieveStripeCheckoutSession(input.sessionId);
    const tranId = String((session.metadata as Record<string, unknown> | null)?.tranId || "").trim();
    const orderId = String((session.metadata as Record<string, unknown> | null)?.orderId || session.client_reference_id || "").trim();
    if (tranId) {
      const order = await OrderModel.findOne({ tranId }).lean();
      if (order) return order;
    }
    if (orderId && /^[a-fA-F0-9]{24}$/.test(orderId)) {
      const order = await OrderModel.findById(orderId).lean();
      if (order) return order;
    }
  }
  return null;
}

/**
 * Stripe success is never trusted from the browser redirect alone.
 * We verify the Checkout Session server-side, confirm amount/currency/order identity,
 * then reserve stock atomically. Safe for duplicate webhook/redirect delivery.
 */
export async function handleSuccessCallback(body: unknown): Promise<CallbackOutcome> {
  const { tranId, sessionId, orderId } = parseCallback(body);
  const order = await findOrderForVerification({ tranId, sessionId, orderId });
  if (!order) {
    return { result: "failed", tranId: tranId || "" };
  }

  const resolvedTranId = String(order.tranId);
  const resolvedOrderId = String(order._id);
  const resolvedBatchId = String(order.batchId);

  const currentStatus = String(order.status);
  const currentPaymentStatus = String(order.paymentStatus);
  if (currentPaymentStatus === "paid" || ["confirmed", "dispatched", "delivered"].includes(currentStatus)) {
    await recordPayment(order, "VALID", { cardType: "stripe" });
    return {
      result: currentPaymentStatus === "refund_pending" ? "refund_pending" : "duplicate",
      tranId: resolvedTranId,
      orderId: resolvedOrderId,
      batchId: resolvedBatchId,
    };
  }
  if (currentPaymentStatus === "refund_pending") {
    await recordPayment(order, "VALID", { cardType: "stripe" });
    return { result: "refund_pending", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
  }

  if (!sessionId) {
    return { result: "failed", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
  }

  let session;
  try {
    session = await retrieveStripeCheckoutSession(sessionId);
  } catch {
    return { result: "failed", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
  }

  const meta = (session.metadata || {}) as Record<string, unknown>;
  const metaTranId = String(meta.tranId || "").trim();
  const metaOrderId = String(meta.orderId || session.client_reference_id || "").trim();
  const expectedAmountMinor = Math.round(Number(order.totalAmount) * 100);
  const paidAmountMinor = typeof session.amount_total === "number" ? session.amount_total : NaN;
  const currency = String(session.currency || "").toLowerCase();

  const verified =
    session.payment_status === "paid" &&
    metaTranId === resolvedTranId &&
    metaOrderId === resolvedOrderId &&
    currency === "bdt" &&
    Number.isFinite(paidAmountMinor) &&
    paidAmountMinor === expectedAmountMinor;

  if (!verified) {
    // If Stripe explicitly reports unpaid/expired, mark failed; otherwise do not guess.
    if (session.payment_status === "unpaid" || session.status === "expired") {
      return markFailed(order, "FAILED", "stripe");
    }
    return { result: "failed", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
  }

  const stripeRef = String(session.payment_intent || session.id || "");

  // Claim the order first so duplicate webhook/redirect cannot decrement stock twice.
  const claimed = await OrderModel.findOneAndUpdate(
    { _id: order._id, status: { $in: ["pending", "failed"] }, paymentStatus: "unpaid" },
    { $set: { status: "confirmed", paymentStatus: "paid" } },
    { new: true },
  ).lean();

  if (!claimed) {
    const latest = await OrderModel.findById(order._id).lean();
    if (latest?.paymentStatus === "refund_pending") {
      await recordPayment(order, "VALID", { valId: stripeRef, cardType: "stripe" });
      return { result: "refund_pending", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
    }
    await recordPayment(order, "VALID", { valId: stripeRef, cardType: "stripe" });
    return { result: "duplicate", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
  }

  const batch = await BatchModel.findById(order.batchId).lean();
  // A pending unpaid order must never become normal fulfilment if its batch was closed.
  if (!batch || batch.status !== "open") {
    return markRefundPending(order, { valId: stripeRef, cardType: "stripe" });
  }

  // Challenge 4: one atomic conditional update; availableKg can never go below zero.
  const reserved = await BatchModel.findOneAndUpdate(
    { _id: order.batchId, status: "open", availableKg: { $gte: Number(order.quantityKg) } },
    { $inc: { availableKg: -Number(order.quantityKg) } },
    { new: true },
  ).lean();

  if (!reserved) {
    return markRefundPending(order, { valId: stripeRef, cardType: "stripe" });
  }

  await recordPayment(order, "VALID", { valId: stripeRef, cardType: "stripe" });

  return { result: "confirmed", tranId: resolvedTranId, orderId: resolvedOrderId, batchId: resolvedBatchId };
}

export async function handleFailCallback(body: unknown): Promise<CallbackOutcome> {
  const { tranId, orderId } = parseCallback(body);
  if (!tranId && !orderId) return { result: "failed", tranId: tranId || "" };
  const order = await findOrderForVerification({ tranId, orderId });
  if (!order) return { result: "failed", tranId: tranId || "" };
  const resolvedTranId = String(order.tranId);
  if (
    !["pending", "failed"].includes(String(order.status)) ||
    (await PaymentModel.exists({ tranId: resolvedTranId, status: "FAILED" })) ||
    (await PaymentModel.exists({ tranId: resolvedTranId, status: "CANCELLED" }))
  ) {
    return { result: "duplicate", tranId: resolvedTranId, orderId: String(order._id), batchId: String(order.batchId) };
  }
  return markFailed(order, "FAILED", "stripe");
}

export async function handleCancelCallback(body: unknown): Promise<CallbackOutcome> {
  const { tranId, orderId } = parseCallback(body);
  if (!tranId && !orderId) return { result: "failed", tranId: tranId || "" };
  const order = await findOrderForVerification({ tranId, orderId });
  if (!order) return { result: "failed", tranId: tranId || "" };
  const resolvedTranId = String(order.tranId);
  if (
    !["pending", "failed"].includes(String(order.status)) ||
    (await PaymentModel.exists({ tranId: resolvedTranId, status: "CANCELLED" })) ||
    (await PaymentModel.exists({ tranId: resolvedTranId, status: "FAILED" }))
  ) {
    return { result: "duplicate", tranId: resolvedTranId, orderId: String(order._id), batchId: String(order.batchId) };
  }
  return markFailed(order, "CANCELLED", "stripe");
}

/** Stripe webhook handler (verified by signature at controller). Idempotent. */
export async function handleStripeWebhookEvent(event: { type: string; data: { object: unknown } }): Promise<CallbackOutcome | { result: "ignored" }> {
  const obj = (event.data?.object ?? {}) as Record<string, unknown>;

  if (event.type === "checkout.session.completed") {
    const sessionId = String(obj.id || "");
    const meta = (obj.metadata || {}) as Record<string, unknown>;
    const tranId = String(meta.tranId || "");
    const orderId = String(meta.orderId || obj.client_reference_id || "");
    // Only confirm when actually paid.
    if (obj.payment_status === "paid") {
      return handleSuccessCallback({ session_id: sessionId, tranId, orderId });
    }
    return { result: "ignored" };
  }

  if (event.type === "checkout.session.expired") {
    const meta = (obj.metadata || {}) as Record<string, unknown>;
    return handleCancelCallback({ tranId: String(meta.tranId || ""), orderId: String(meta.orderId || obj.client_reference_id || "") });
  }

  return { result: "ignored" };
}

export async function listMyPayments(user: AuthUser): Promise<PaymentDto[]> {
  const docs = await PaymentModel.find({ buyerEmail: normalizeEmail(user.email) })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((doc) => toPaymentDto(doc));
}
