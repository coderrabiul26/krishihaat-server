import cors from "cors";
import express from "express";
import { env } from "./config/env";
import { errorHandler, notFound } from "./middlewares/errorHandler";
import { batchRouter } from "./modules/batch/batch.route";
import { cropRouter } from "./modules/crop/crop.route";
import { orderRouter } from "./modules/order/order.route";
import { paymentCallbackRouter } from "./modules/payment/payment-callback.route";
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
app.use(express.json());
// SSLCommerz posts form-encoded callbacks.
app.use(express.urlencoded({ extended: true }));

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

app.use("/api/users", userRouter);
app.use("/api/crops", cropRouter);
app.use("/api/batches", batchRouter);
app.use("/api/orders", orderRouter);
app.use("/api/payments", paymentsRouter);
app.use("/api/payment", paymentCallbackRouter);

app.use(notFound);
app.use(errorHandler);
