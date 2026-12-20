import cors from "cors";
import express from "express";
import { connectDB } from "./config/db";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middlewares/errorHandler";
import { batchRouter } from "./modules/batch/batch.route";
import { cropRouter } from "./modules/crop/crop.route";
import { adminRouter, operatorRouter } from "./modules/dashboard/dashboard.route";
import { aiRouter } from "./modules/ai/ai.route";
import { orderRouter } from "./modules/order/order.route";
import { paymentCallbackRouter } from "./modules/payment/payment-callback.route";
import { paymentWebhookRouter } from "./modules/payment/payment-webhook.route";
import { paymentsRouter } from "./modules/payment/payment.route";
import { userRouter } from "./modules/user/user.route";
import { sendResponse } from "./utils/sendResponse";

export const app = express();

app.use(
  cors({
    origin: env.CLIENT_URL,
    credentials: true,
  }),
);

app.get("/api/health", (_req, res) => {
  return sendResponse({
    res,
    message: "KrishiHaat API is running",
    data: {
      status: "ok",
      timestamp: new Date().toISOString(),
    },
  });
});

// Ensure MongoDB is connected before handling DB-dependent routes.
// Health remains available above. Cached/reused across warm serverless invocations.
app.use(async (_req, _res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    next(error);
  }
});

// Stripe webhook must receive the raw request body for signature verification.
// Mounted before express.json() so the body is not parsed/altered.
app.use("/api/payment", paymentWebhookRouter);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api/users", userRouter);
app.use("/api/crops", cropRouter);
app.use("/api/batches", batchRouter);
app.use("/api/orders", orderRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/payment", paymentCallbackRouter);
app.use("/api/admin", adminRouter);
app.use("/api/operator", operatorRouter);
app.use("/api/ai", aiRouter);

app.use(notFound);
app.use(errorHandler);
export default app