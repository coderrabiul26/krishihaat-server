import { randomBytes } from "crypto";
import { z } from "zod";
import { BANGLADESH_DISTRICTS } from "../../constants/districts";
import type { AuthUser } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { isBangladeshDatePassed } from "../../utils/date";
import { BatchModel } from "../batch/batch.model";
import { initSslPayment } from "../payment/sslcommerz.service";
import { OrderModel } from "./order.model";

const orderCreateSchema = z.object({
  batchId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid batch id"),
  buyerPhone: z.string().trim().min(1, "Phone is required").max(30, "Phone is too long"),
  deliveryDistrict: z.enum(BANGLADESH_DISTRICTS, {
    errorMap: () => ({ message: "Delivery district must be one of the 64 districts of Bangladesh" }),
  }),
  deliveryAddress: z
    .string()
    .trim()
    .min(1, "Delivery address is required")
    .max(500, "Delivery address is too long"),
  quantityKg: z
    .number({ required_error: "Quantity is required", invalid_type_error: "Quantity must be a number" })
    .int("Quantity must be a whole number")
    .positive("Quantity must be greater than 0"),
});

export type OrderDto = {
  id: string;
  batchId: string;
  batchTitle: string;
  cropName: string;
  image: string;
  harvestDate: string;
  operatorEmail: string;
  farmName: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone: string;
  deliveryAddress: string;
  deliveryDistrict: string;
  quantityKg: number;
  pricePerKg: number;
  deliveryCharge: number;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  tranId: string;
  createdAt: string | null;
};

export type CreateOrderResult = {
  orderId: string;
  tranId: string;
  gatewayUrl: string;
};

type OrderLike = Record<string, unknown>;

function serializeDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

export function toOrderDto(doc: OrderLike): OrderDto {
  return {
    id: String(doc._id ?? ""),
    batchId: String(doc.batchId ?? ""),
    batchTitle: String(doc.batchTitle ?? ""),
    cropName: String(doc.cropName ?? ""),
    image: String(doc.image ?? ""),
    harvestDate: serializeDate(doc.harvestDate) ?? "",
    operatorEmail: String(doc.operatorEmail ?? ""),
    farmName: String(doc.farmName ?? ""),
    buyerName: String(doc.buyerName ?? ""),
    buyerEmail: String(doc.buyerEmail ?? ""),
    buyerPhone: String(doc.buyerPhone ?? ""),
    deliveryAddress: String(doc.deliveryAddress ?? ""),
    deliveryDistrict: String(doc.deliveryDistrict ?? ""),
    quantityKg: Number(doc.quantityKg ?? 0),
    pricePerKg: Number(doc.pricePerKg ?? 0),
    deliveryCharge: Number(doc.deliveryCharge ?? 0),
    totalAmount: Number(doc.totalAmount ?? 0),
    status: String(doc.status ?? "pending"),
    paymentStatus: String(doc.paymentStatus ?? "unpaid"),
    tranId: String(doc.tranId ?? ""),
    createdAt: serializeDate(doc.createdAt),
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function createTranId(): string {
  return `KH-${Date.now()}-${randomBytes(5).toString("hex").toUpperCase()}`;
}

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function createOrder(
  payload: unknown,
  user: AuthUser,
): Promise<CreateOrderResult> {
  const parsed = orderCreateSchema.parse(payload);

  const batch = await BatchModel.findById(parsed.batchId).lean();
  if (!batch) {
    throw new AppError(404, "Batch not found");
  }
  if (batch.status !== "open") {
    throw new AppError(409, "This batch is not open for pre-orders");
  }
  if (isBangladeshDatePassed(batch.harvestDate)) {
    throw new AppError(400, "Pre-orders are closed because the harvest date has passed");
  }
  if (parsed.quantityKg < batch.minOrderKg) {
    throw new AppError(400, `Minimum order is ${batch.minOrderKg} kg`);
  }
  if (parsed.quantityKg > batch.availableKg) {
    throw new AppError(409, `Only ${batch.availableKg} kg are available for this batch`);
  }

  // Price and delivery charge always come from the database, never from the client.
  const totalAmount = roundMoney(
    parsed.quantityKg * Number(batch.pricePerKg) + Number(batch.deliveryCharge),
  );
  const buyerEmail = normalizeEmail(user.email);
  const buyerName = user.name?.trim() || buyerEmail;
  const tranId = createTranId();

  const order = await OrderModel.create({
    batchId: batch._id,
    batchTitle: batch.title,
    cropName: batch.cropName,
    image: batch.image,
    harvestDate: batch.harvestDate,
    operatorEmail: batch.operatorEmail,
    farmName: batch.farmName,
    buyerName,
    buyerEmail,
    buyerPhone: parsed.buyerPhone,
    deliveryAddress: parsed.deliveryAddress,
    deliveryDistrict: parsed.deliveryDistrict,
    quantityKg: parsed.quantityKg,
    pricePerKg: Number(batch.pricePerKg),
    deliveryCharge: Number(batch.deliveryCharge),
    totalAmount,
    status: "pending",
    paymentStatus: "unpaid",
    tranId,
  });

  try {
    const gatewayUrl = await initSslPayment({
      tranId,
      amount: totalAmount,
      title: batch.title,
      cropName: batch.cropName,
      category: String(batch.category),
      buyerName,
      buyerEmail,
      buyerPhone: parsed.buyerPhone,
      deliveryAddress: parsed.deliveryAddress,
      deliveryDistrict: parsed.deliveryDistrict,
    });
    return { orderId: String(order._id), tranId, gatewayUrl };
  } catch (error) {
    // Consistent choice: a gateway init failure is a failed order, not a lingering pending one.
    await OrderModel.updateOne(
      { _id: order._id, status: "pending", paymentStatus: "unpaid" },
      { $set: { status: "failed" } },
    );
    throw error;
  }
}

export async function listMyOrders(user: AuthUser): Promise<OrderDto[]> {
  const docs = await OrderModel.find({ buyerEmail: normalizeEmail(user.email) })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((doc) => toOrderDto(doc));
}

export async function getBuyerOrder(id: string, user: AuthUser): Promise<OrderDto> {
  if (!/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new AppError(404, "Order not found");
  }
  const order = await OrderModel.findById(id).lean();
  if (!order) {
    throw new AppError(404, "Order not found");
  }
  if (normalizeEmail(String(order.buyerEmail)) !== normalizeEmail(user.email)) {
    throw new AppError(403, "Forbidden: this order belongs to another buyer");
  }
  return toOrderDto(order);
}

export async function listOrdersForBatch(id: string, user: AuthUser): Promise<OrderDto[]> {
  if (!/^[a-fA-F0-9]{24}$/.test(id)) {
    throw new AppError(404, "Batch not found");
  }
  const batch = await BatchModel.findById(id).lean();
  if (!batch) {
    throw new AppError(404, "Batch not found");
  }
  if (normalizeEmail(String(batch.operatorEmail)) !== normalizeEmail(user.email)) {
    throw new AppError(403, "Forbidden: you do not own this batch");
  }
  const docs = await OrderModel.find({ batchId: batch._id }).sort({ createdAt: -1 }).lean();
  return docs.map((doc) => toOrderDto(doc));
}
