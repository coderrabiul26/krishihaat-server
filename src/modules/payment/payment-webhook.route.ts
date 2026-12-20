import express, { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { paymentWebhook } from "./payment.controller";

/**
 * Stripe webhook endpoint.
 * IMPORTANT: must use express.raw() so signature verification sees the original bytes.
 * Mounted before express.json() in app.ts.
 */
export const paymentWebhookRouter = Router();

paymentWebhookRouter.post(
  "/webhook",
  express.raw({ type: "application/json" }),
  asyncHandler(paymentWebhook),
);
