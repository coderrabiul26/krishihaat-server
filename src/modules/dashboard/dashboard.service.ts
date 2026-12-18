import { Types } from "mongoose";
import { z } from "zod";
import { BATCH_STATUSES, GATEWAY_PAYMENT_STATUSES } from "../../constants/domain";
import type { AppRole } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { toBatchDto, type BatchDto } from "../batch/batch.service";
import { BatchModel } from "../batch/batch.model";
import { OrderModel } from "../order/order.model";
import { PaymentModel } from "../payment/payment.model";
import { UserModel } from "../user/user.model";

const adminListQuerySchema = z.object({
  role: z.union([z.enum(["user", "operator", "admin"]), z.literal("")]).optional(),
  status: z.union([z.enum(BATCH_STATUSES), z.enum(GATEWAY_PAYMENT_STATUSES), z.literal("")]).optional(),
  search: z.string().trim().max(100).optional(),
});

const verifyOperatorSchema = z.object({
  isVerified: z.boolean(),
});

type UserLike = Record<string, unknown>;

export type AdminUserDto = {
  id: string;
  name: string;
  email: string;
  image: string | null;
  role: AppRole;
  phone: string | null;
  district: string | null;
  address: string | null;
  farmName: string | null;
  isVerified: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

export type AdminTransactionDto = {
  id: string;
  orderId: string;
  batchId: string;
  tranId: string;
  valId: string | null;
  amount: number;
  currency: string;
  status: string;
  cardType: string | null;
  buyerName: string;
  buyerEmail: string;
  operatorEmail: string;
  farmName: string;
  cropName: string;
  createdAt: string | null;
};

export type CategoryRevenue = {
  category: string;
  revenue: number;
};

export type AdminStats = {
  totalUsers: number;
  totalOperators: number;
  pendingOperators: number;
  totalBatches: number;
  openBatches: number;
  totalRevenue: number;
  revenueByCategory: CategoryRevenue[];
};

export type OperatorStats = {
  totalBatches: number;
  openBatches: number;
  totalKgSold: number;
  totalRevenue: number;
  totalOrders: number;
  paidOrders: number;
};

function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function serializeDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

export function toAdminUserDto(doc: UserLike): AdminUserDto {
  return {
    id: String(doc._id ?? doc.id ?? ""),
    name: String(doc.name ?? ""),
    email: String(doc.email ?? ""),
    image: doc.image ? String(doc.image) : null,
    role: (String(doc.role ?? "user") as AppRole),
    phone: doc.phone ? String(doc.phone) : null,
    district: doc.district ? String(doc.district) : null,
    address: doc.address ? String(doc.address) : null,
    farmName: doc.farmName ? String(doc.farmName) : null,
    isVerified: Boolean(doc.isVerified),
    createdAt: serializeDate(doc.createdAt),
    updatedAt: serializeDate(doc.updatedAt),
  };
}

function toAdminTransactionDto(doc: UserLike): AdminTransactionDto {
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
    buyerName: String(doc.buyerName ?? doc.buyerEmail ?? ""),
    buyerEmail: String(doc.buyerEmail ?? ""),
    operatorEmail: String(doc.operatorEmail ?? ""),
    farmName: String(doc.farmName ?? ""),
    cropName: String(doc.cropName ?? ""),
    createdAt: serializeDate(doc.createdAt),
  };
}

function userFilterById(id: string) {
  const or: Record<string, unknown>[] = [{ id }];
  if (Types.ObjectId.isValid(id)) or.unshift({ _id: new Types.ObjectId(id) });
  return { $or: or };
}

export async function getAdminStats(): Promise<AdminStats> {
  const [userRows, batchRows, revenueRows, revenueByCategory] = await Promise.all([
    UserModel.aggregate<{ totalUsers: number; totalOperators: number; pendingOperators: number }>([
      {
        $group: {
          _id: null,
          totalUsers: { $sum: 1 },
          totalOperators: {
            $sum: { $cond: [{ $eq: ["$role", "operator"] }, 1, 0] },
          },
          pendingOperators: {
            $sum: {
              $cond: [
                { $and: [{ $eq: ["$role", "operator"] }, { $ne: ["$isVerified", true] }] },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    BatchModel.aggregate<{ totalBatches: number; openBatches: number }>([
      {
        $group: {
          _id: null,
          totalBatches: { $sum: 1 },
          openBatches: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } },
        },
      },
    ]),
    PaymentModel.aggregate<{ totalRevenue: number }>([
      { $match: { status: "VALID" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
    ]),
    PaymentModel.aggregate<CategoryRevenue>([
      { $match: { status: "VALID" } },
      { $lookup: { from: "batches", localField: "batchId", foreignField: "_id", as: "batch" } },
      {
        $addFields: {
          category: {
            $ifNull: [{ $arrayElemAt: ["$batch.category", 0] }, "Other"],
          },
        },
      },
      { $group: { _id: "$category", revenue: { $sum: "$amount" } } },
      { $project: { _id: 0, category: "$_id", revenue: 1 } },
      { $sort: { revenue: -1 } },
    ]),
  ]);

  const users = userRows[0] ?? { totalUsers: 0, totalOperators: 0, pendingOperators: 0 };
  const batches = batchRows[0] ?? { totalBatches: 0, openBatches: 0 };
  const revenue = revenueRows[0]?.totalRevenue ?? 0;

  return {
    totalUsers: Number(users.totalUsers ?? 0),
    totalOperators: Number(users.totalOperators ?? 0),
    pendingOperators: Number(users.pendingOperators ?? 0),
    totalBatches: Number(batches.totalBatches ?? 0),
    openBatches: Number(batches.openBatches ?? 0),
    totalRevenue: roundMoney(Number(revenue)),
    revenueByCategory: revenueByCategory.map((row) => ({
      category: String(row.category ?? "Other"),
      revenue: roundMoney(Number(row.revenue ?? 0)),
    })),
  };
}

export async function getOperatorStats(email: string): Promise<OperatorStats> {
  const operatorEmail = normalizeEmail(email);
  const [batchRows, revenueRows, orderRows] = await Promise.all([
    BatchModel.aggregate<{ totalBatches: number; openBatches: number; totalKgSold: number }>([
      { $match: { operatorEmail } },
      {
        $group: {
          _id: null,
          totalBatches: { $sum: 1 },
          openBatches: { $sum: { $cond: [{ $eq: ["$status", "open"] }, 1, 0] } },
          totalKgSold: {
            $sum: {
              $subtract: ["$totalKg", { $ifNull: ["$availableKg", 0] }],
            },
          },
        },
      },
    ]),
    PaymentModel.aggregate<{ totalRevenue: number }>([
      { $match: { operatorEmail, status: "VALID" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
    ]),
    OrderModel.aggregate<{ totalOrders: number; paidOrders: number }>([
      { $match: { operatorEmail } },
      {
        $group: {
          _id: null,
          totalOrders: { $sum: 1 },
          paidOrders: { $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] } },
        },
      },
    ]),
  ]);

  const batches = batchRows[0] ?? { totalBatches: 0, openBatches: 0, totalKgSold: 0 };
  const orders = orderRows[0] ?? { totalOrders: 0, paidOrders: 0 };

  return {
    totalBatches: Number(batches.totalBatches ?? 0),
    openBatches: Number(batches.openBatches ?? 0),
    totalKgSold: Number(batches.totalKgSold ?? 0),
    totalRevenue: roundMoney(Number(revenueRows[0]?.totalRevenue ?? 0)),
    totalOrders: Number(orders.totalOrders ?? 0),
    paidOrders: Number(orders.paidOrders ?? 0),
  };
}

export async function listAdminUsers(rawQuery: unknown): Promise<AdminUserDto[]> {
  const query = adminListQuerySchema.parse(rawQuery ?? {});
  const filter: Record<string, unknown> = {};
  if (query.role) filter.role = query.role;
  if (query.search) {
    const regex = new RegExp(query.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { email: regex }];
  }
  const docs = await UserModel.find(filter).sort({ createdAt: -1 }).lean();
  return docs.map((doc) => toAdminUserDto(doc as UserLike));
}

export async function setOperatorVerification(
  id: string,
  payload: unknown,
): Promise<AdminUserDto> {
  const { isVerified } = verifyOperatorSchema.parse(payload ?? {});
  const filter = userFilterById(id);
  const existing = (await UserModel.findOne(filter).lean()) as UserLike | null;
  if (!existing) throw new AppError(404, "User not found");
  if (String(existing.role) !== "operator") {
    throw new AppError(400, "Only operator accounts can be verified or unverified");
  }

  const updated = await UserModel.findOneAndUpdate(
    filter,
    { $set: { isVerified } },
    { new: true },
  ).lean();
  if (!updated) throw new AppError(404, "User not found");
  return toAdminUserDto(updated as UserLike);
}

export async function listAdminBatches(rawQuery: unknown): Promise<BatchDto[]> {
  const query = adminListQuerySchema.parse(rawQuery ?? {});
  const filter: Record<string, unknown> = {};
  if (query.status && BATCH_STATUSES.includes(query.status as (typeof BATCH_STATUSES)[number])) {
    filter.status = query.status;
  }
  const docs = await BatchModel.find(filter).sort({ createdAt: -1 }).lean();
  return docs.map((doc) => toBatchDto(doc));
}

export async function listAdminTransactions(
  rawQuery: unknown,
): Promise<{ transactions: AdminTransactionDto[]; totalValidRevenue: number }> {
  const query = adminListQuerySchema.parse(rawQuery ?? {});
  const filter: Record<string, unknown> = {};
  if (
    query.status &&
    GATEWAY_PAYMENT_STATUSES.includes(query.status as (typeof GATEWAY_PAYMENT_STATUSES)[number])
  ) {
    filter.status = query.status;
  }

  const [docs, revenueRows] = await Promise.all([
    PaymentModel.aggregate<AdminTransactionDto>([
      { $match: filter },
      { $lookup: { from: "orders", localField: "orderId", foreignField: "_id", as: "order" } },
      {
        $addFields: {
          buyerName: {
            $ifNull: [{ $arrayElemAt: ["$order.buyerName", 0] }, "$buyerEmail"],
          },
          farmName: {
            $ifNull: [{ $arrayElemAt: ["$order.farmName", 0] }, ""],
          },
        },
      },
      { $sort: { createdAt: -1 } },
      {
        $project: {
          _id: 1,
          orderId: 1,
          batchId: 1,
          tranId: 1,
          valId: 1,
          amount: 1,
          currency: 1,
          status: 1,
          cardType: 1,
          buyerName: 1,
          buyerEmail: 1,
          operatorEmail: 1,
          farmName: 1,
          cropName: 1,
          createdAt: 1,
        },
      },
    ]),
    PaymentModel.aggregate<{ totalRevenue: number }>([
      { $match: { status: "VALID" } },
      { $group: { _id: null, totalRevenue: { $sum: "$amount" } } },
    ]),
  ]);

  return {
    transactions: docs.map((doc) => toAdminTransactionDto(doc)),
    totalValidRevenue: roundMoney(Number(revenueRows[0]?.totalRevenue ?? 0)),
  };
}
