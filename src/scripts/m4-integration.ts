import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db";
import { env } from "../config/env";
import { BatchModel } from "../modules/batch/batch.model";
import { CropModel } from "../modules/crop/crop.model";
import { OrderModel } from "../modules/order/order.model";
import { createOrder } from "../modules/order/order.service";
import { PaymentModel } from "../modules/payment/payment.model";
import {
  handleCancelCallback,
  handleFailCallback,
  handleSuccessCallback,
} from "../modules/payment/payment.service";
import type { AuthUser } from "../types/auth";

let passed = 0;
let failed = 0;
function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed += 1;
    console.log(`PASS ${label}`);
  } else {
    failed += 1;
    console.log(`FAIL ${label}`, detail === undefined ? "" : JSON.stringify(detail));
  }
}

const buyer: AuthUser = {
  id: new mongoose.Types.ObjectId().toString(),
  email: `m4buyer_${Date.now()}@example.com`,
  name: "M4 Test Buyer",
  role: "user",
  isVerified: true,
};
const operator: AuthUser = {
  id: new mongoose.Types.ObjectId().toString(),
  email: `m4operator_${Date.now()}@example.com`,
  name: "M4 Test Operator",
  role: "operator",
  isVerified: true,
};
const created: { cropId?: mongoose.Types.ObjectId; batchIds: mongoose.Types.ObjectId[] } = { batchIds: [] };

async function makeBatch(availableKg: number, daysAhead = 5) {
  const crop = await CropModel.create({
    name: `M4 Crop ${Date.now()} ${Math.random().toString(16).slice(2)}`,
    category: "Vegetable",
    image: "https://example.com/crop.jpg",
    season: "Test",
    description: "Temporary test crop",
    isActive: true,
  });
  created.cropId = crop._id;
  const harvestDate = new Date();
  harvestDate.setDate(harvestDate.getDate() + daysAhead);
  const batch = await BatchModel.create({
    cropId: crop._id,
    cropName: crop.name,
    category: "Vegetable",
    title: `M4 Batch ${Date.now()} ${Math.random().toString(16).slice(2)}`,
    description: "Temporary test batch",
    image: "https://example.com/batch.jpg",
    district: "Dhaka",
    harvestDate,
    totalKg: availableKg,
    availableKg,
    pricePerKg: 100,
    minOrderKg: 1,
    deliveryCharge: 50,
    status: "open",
    operatorName: operator.name!,
    operatorEmail: operator.email,
    farmName: "M4 Test Farm",
  });
  created.batchIds.push(batch._id);
  return batch;
}

async function main() {
  if (!env.MONGODB_URI) throw new Error("MONGODB_URI missing");
  await connectDB();

  // 1. Happy path: server-side total, validation, atomic stock decrement, idempotency.
  const batch1 = await makeBatch(20);
  const order1 = await createOrder(
    {
      batchId: batch1.id,
      quantityKg: 2,
      deliveryDistrict: "Dhaka",
      deliveryAddress: "Test address",
      buyerPhone: "01700000000",
      pricePerKg: 1, // Must be ignored by the server.
      totalAmount: 1, // Must be ignored by the server.
      status: "delivered", // Must be ignored by the server.
    },
    buyer,
  );
  const saved1 = await OrderModel.findById(order1.orderId).lean();
  check("server-side total = qty*price + delivery", saved1?.totalAmount === 250, saved1?.totalAmount);
  check("client price/status ignored", saved1?.pricePerKg === 100 && saved1?.status === "pending");
  check("unique tranId", /^KH-/.test(order1.tranId), order1.tranId);

  const ok1 = await handleSuccessCallback({ tran_id: order1.tranId, val_id: `VALID:${order1.tranId}` });
  check("validated success confirms order", ok1.result === "confirmed", ok1);
  const after1 = await OrderModel.findById(order1.orderId).lean();
  const batch1After = await BatchModel.findById(batch1._id).lean();
  check("payment status paid", after1?.paymentStatus === "paid");
  check("stock decremented once", batch1After?.availableKg === 18, batch1After?.availableKg);
  const dup = await handleSuccessCallback({ tran_id: order1.tranId, val_id: `VALID:${order1.tranId}` });
  check("duplicate success is idempotent", dup.result === "duplicate" && (await BatchModel.findById(batch1._id).lean())?.availableKg === 18);
  const payments1 = await PaymentModel.find({ tranId: order1.tranId }).lean();
  check("one VALID payment record", payments1.filter((p) => p.status === "VALID").length === 1, payments1.length);

  // 2. Amount mismatch from validation API must fail and leave stock untouched.
  const batch2 = await makeBatch(10);
  const order2 = await createOrder(
    { batchId: batch2.id, quantityKg: 1, deliveryDistrict: "Dhaka", deliveryAddress: "A", buyerPhone: "01700000001" },
    buyer,
  );
  const mismatch = await handleSuccessCallback({
    tran_id: order2.tranId,
    val_id: `VALID:${order2.tranId}@1.00`,
  });
  check("amount mismatch rejects success", mismatch.result === "failed", mismatch);
  const order2After = await OrderModel.findById(order2.orderId).lean();
  const batch2After = await BatchModel.findById(batch2._id).lean();
  check("mismatch leaves stock untouched", batch2After?.availableKg === 10, batch2After?.availableKg);
  check("mismatch records FAILED payment", Boolean(await PaymentModel.exists({ tranId: order2.tranId, status: "FAILED" })));

  // 3. Fail and cancel callbacks record correctly and are idempotent.
  const batch3 = await makeBatch(10);
  const order3 = await createOrder(
    { batchId: batch3.id, quantityKg: 1, deliveryDistrict: "Dhaka", deliveryAddress: "B", buyerPhone: "01700000002" },
    buyer,
  );
  const fail = await handleFailCallback({ tran_id: order3.tranId });
  const cancel = await handleCancelCallback({ tran_id: order3.tranId });
  check("fail callback records failed order", fail.result === "failed");
  check("late cancel after fail is duplicate", cancel.result === "duplicate", cancel);
  check("no stock change on failed order", (await BatchModel.findById(batch3._id).lean())?.availableKg === 10);

  // 4. Cancelled batch turns a later VALID payment into refund_pending (no normal fulfilment).
  const batch4 = await makeBatch(10);
  const order4 = await createOrder(
    { batchId: batch4.id, quantityKg: 3, deliveryDistrict: "Dhaka", deliveryAddress: "C", buyerPhone: "01700000003" },
    buyer,
  );
  await BatchModel.updateOne({ _id: batch4._id }, { $set: { status: "cancelled" } });
  const refund = await handleSuccessCallback({ tran_id: order4.tranId, val_id: `VALID:${order4.tranId}` });
  const order4After = await OrderModel.findById(order4.orderId).lean();
  check("cancelled batch => refund_pending", refund.result === "refund_pending" && order4After?.status === "cancelled" && order4After?.paymentStatus === "refund_pending", order4After);
  check("refund keeps VALID payment record", Boolean(await PaymentModel.exists({ tranId: order4.tranId, status: "VALID" })));
  check("refund does not decrement stock", (await BatchModel.findById(batch4._id).lean())?.availableKg === 10);

  // 5. Oversell race: conditional stock update prevents confirming an order beyond availability.
  const batch5 = await makeBatch(5);
  const oversell = await createOrder(
    { batchId: batch5.id, quantityKg: 6, deliveryDistrict: "Dhaka", deliveryAddress: "D", buyerPhone: "01700000004" },
    buyer,
  ).catch(() => null);
  check("order form blocks oversell before payment", oversell === null);
  check("no stock change on blocked oversell", (await BatchModel.findById(batch5._id).lean())?.availableKg === 5);

  // 6. Harvest date passed (Bangladesh local calendar day) blocks ordering.
  const pastBatch = await makeBatch(10, -2);
  const pastOrder = await createOrder(
    { batchId: pastBatch.id, quantityKg: 1, deliveryDistrict: "Dhaka", deliveryAddress: "E", buyerPhone: "01700000005" },
    buyer,
  ).catch(() => null);
  check("past harvest date blocks order", pastOrder === null);

  console.log(`RESULT passed=${passed} failed=${failed}`);
}

main()
  .catch((error) => {
    console.error("TEST_ERROR", error instanceof Error ? error.message : error);
    failed += 1;
  })
  .finally(async () => {
    try {
      await PaymentModel.deleteMany({ tranId: /^KH-/ });
      await OrderModel.deleteMany({ tranId: /^KH-/ });
      if (created.batchIds.length) await BatchModel.deleteMany({ _id: { $in: created.batchIds } });
      if (created.cropId) await CropModel.deleteMany({ _id: created.cropId });
      console.log("CLEANUP_DONE");
    } catch {
      console.log("CLEANUP_FAILED");
    }
    await mongoose.disconnect();
    process.exit(failed ? 1 : 0);
  });
