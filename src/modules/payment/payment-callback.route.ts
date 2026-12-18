import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  paymentCancel,
  paymentFail,
  paymentIpn,
  paymentSuccess,
} from "./payment.controller";

/** Public gateway callbacks. Authenticity is checked by server-side validation, not by a bearer token. */
export const paymentCallbackRouter = Router();

paymentCallbackRouter.post("/success", asyncHandler(paymentSuccess));
paymentCallbackRouter.post("/fail", asyncHandler(paymentFail));
paymentCallbackRouter.post("/cancel", asyncHandler(paymentCancel));
paymentCallbackRouter.post("/ipn", asyncHandler(paymentIpn));
