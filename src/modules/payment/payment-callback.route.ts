import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { paymentCancel, paymentFail, paymentSuccess } from "./payment.controller";

/**
 * Public browser-return endpoints for Stripe Checkout.
 * Authenticity is checked by server-side Stripe session verification (never trusted from redirect params alone).
 */
export const paymentCallbackRouter = Router();

paymentCallbackRouter.get("/success", asyncHandler(paymentSuccess));
paymentCallbackRouter.get("/fail", asyncHandler(paymentFail));
paymentCallbackRouter.get("/cancel", asyncHandler(paymentCancel));
