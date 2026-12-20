import type { Response } from "express";
import { env } from "../../config/env";
import type { AuthRequest } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { sendResponse } from "../../utils/sendResponse";
import {
  handleCancelCallback,
  handleFailCallback,
  handleStripeWebhookEvent,
  handleSuccessCallback,
  listMyPayments,
  type CallbackOutcome,
} from "./payment.service";
import { constructStripeWebhookEvent } from "./stripe.service";

function requireUser(req: AuthRequest) {
  if (!req.user) throw new AppError(401, "Unauthorized");
  return req.user;
}

function clientRedirect(path: string, params: Record<string, string | undefined>) {
  const url = new URL(path, env.CLIENT_URL);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }
  return url.toString();
}

function redirectOutcome(
  res: Response,
  outcome: CallbackOutcome,
  page: "success" | "fail" | "cancel",
) {
  const params: Record<string, string | undefined> = {
    tranId: outcome.tranId,
    orderId: outcome.orderId,
    batchId: outcome.batchId,
  };
  if (outcome.result === "refund_pending") params.result = "refund_pending";
  return res.redirect(303, clientRedirect(`/payment/${page}`, params));
}

/**
 * Browser return from Stripe Checkout.
 * We never trust the redirect alone; the service verifies the session with Stripe.
 */
export async function paymentSuccess(req: AuthRequest, res: Response) {
  try {
    const query = (req.query || {}) as Record<string, unknown>;
    const outcome = await handleSuccessCallback(query);
    if (outcome.result === "failed") return redirectOutcome(res, outcome, "fail");
    return redirectOutcome(res, outcome, "success");
  } catch {
    return res.redirect(303, clientRedirect("/payment/fail", { reason: "gateway_error" }));
  }
}

export async function paymentFail(req: AuthRequest, res: Response) {
  try {
    const query = (req.query || {}) as Record<string, unknown>;
    const outcome = await handleFailCallback(query);
    return redirectOutcome(res, outcome, "fail");
  } catch {
    return res.redirect(303, clientRedirect("/payment/fail", { reason: "gateway_error" }));
  }
}

export async function paymentCancel(req: AuthRequest, res: Response) {
  try {
    const query = (req.query || {}) as Record<string, unknown>;
    const outcome = await handleCancelCallback(query);
    return redirectOutcome(res, outcome, "cancel");
  } catch {
    return res.redirect(303, clientRedirect("/payment/cancel", { reason: "gateway_error" }));
  }
}

/**
 * Stripe webhook (server-to-server). Signature is verified before processing.
 * Returns 400 on bad signature so Stripe retries/makes the issue visible.
 */
export async function paymentWebhook(req: AuthRequest, res: Response) {
  const signature = req.header("stripe-signature");
  if (!signature) {
    return res.status(400).send("Missing stripe-signature header");
  }

  let event;
  try {
    const raw = req.body;
    if (!Buffer.isBuffer(raw)) {
      return res.status(400).send("Webhook payload must be raw bytes");
    }
    event = constructStripeWebhookEvent(raw, signature);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid signature";
    return res.status(400).send(`Webhook signature verification failed: ${message}`);
  }

  try {
    const outcome = await handleStripeWebhookEvent({
      type: event.type,
      data: { object: event.data.object as unknown },
    });
    return res.status(200).json({ received: true, outcome });
  } catch (err) {
    // 500 tells Stripe to retry; our handler is idempotent.
    const message = err instanceof Error ? err.message : "Webhook processing failed";
    return res.status(500).json({ received: false, message });
  }
}

export async function getMyPayments(req: AuthRequest, res: Response) {
  const payments = await listMyPayments(requireUser(req));
  return sendResponse({ res, message: "My payments fetched", data: payments });
}
