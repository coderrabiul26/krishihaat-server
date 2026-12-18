import type { Response } from "express";
import { env } from "../../config/env";
import type { AuthRequest } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { sendResponse } from "../../utils/sendResponse";
import {
  handleCancelCallback,
  handleFailCallback,
  handleIpn,
  handleSuccessCallback,
  listMyPayments,
  type CallbackOutcome,
} from "./payment.service";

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

export async function paymentSuccess(req: AuthRequest, res: Response) {
  try {
    const outcome = await handleSuccessCallback(req.body);
    if (outcome.result === "failed") return redirectOutcome(res, outcome, "fail");
    return redirectOutcome(res, outcome, "success");
  } catch {
    return res.redirect(
      303,
      clientRedirect("/payment/fail", { reason: "gateway_error" }),
    );
  }
}

export async function paymentFail(req: AuthRequest, res: Response) {
  try {
    const outcome = await handleFailCallback(req.body);
    return redirectOutcome(res, outcome, "fail");
  } catch {
    return res.redirect(303, clientRedirect("/payment/fail", { reason: "gateway_error" }));
  }
}

export async function paymentCancel(req: AuthRequest, res: Response) {
  try {
    const outcome = await handleCancelCallback(req.body);
    return redirectOutcome(res, outcome, "cancel");
  } catch {
    return res.redirect(303, clientRedirect("/payment/cancel", { reason: "gateway_error" }));
  }
}

export async function paymentIpn(req: AuthRequest, res: Response) {
  try {
    const outcome = await handleIpn(req.body);
    return sendResponse({ res, message: "IPN processed", data: outcome });
  } catch {
    return sendResponse({ res, statusCode: 400, success: false, message: "Invalid IPN payload" });
  }
}

export async function getMyPayments(req: AuthRequest, res: Response) {
  const payments = await listMyPayments(requireUser(req));
  return sendResponse({ res, message: "My payments fetched", data: payments });
}
