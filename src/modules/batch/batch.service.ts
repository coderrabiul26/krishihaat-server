import mongoose, { Types } from "mongoose";
import { z } from "zod";
import {
  BATCH_SORTS,
  BATCH_STATUSES,
  CROP_CATEGORIES,
  type BatchSort,
  type BatchStatus,
  type CropCategory,
} from "../../constants/domain";
import { BANGLADESH_DISTRICTS, type District } from "../../constants/districts";
import type { AuthUser } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { isFutureBangladeshDate, parseDateOnly } from "../../utils/date";
import { escapeRegex } from "../../utils/regex";
import { CropModel } from "../crop/crop.model";
import { BatchModel } from "./batch.model";

const categorySchema = z.enum(CROP_CATEGORIES, {
  errorMap: () => ({ message: "Category must be a valid crop category" }),
});

const districtSchema = z.enum(BANGLADESH_DISTRICTS, {
  errorMap: () => ({ message: "District must be one of the 64 districts of Bangladesh" }),
});

const harvestDateSchema = z.string().trim().superRefine((value, ctx) => {
  if (!parseDateOnly(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Harvest date must be a valid date in YYYY-MM-DD format",
    });
    return;
  }
  if (!isFutureBangladeshDate(value)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Harvest date must be a future date (Bangladesh local date)",
    });
  }
});

const positiveNumber = (label: string) =>
  z
    .number({
      required_error: `${label} is required`,
      invalid_type_error: `${label} must be a number`,
    })
    .finite(`${label} must be a finite number`)
    .positive(`${label} must be greater than 0`);

const nonNegativeNumber = (label: string) =>
  z
    .number({
      required_error: `${label} is required`,
      invalid_type_error: `${label} must be a number`,
    })
    .finite(`${label} must be a finite number`)
    .min(0, `${label} cannot be negative`);

const batchBaseSchema = z.object({
  cropId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid crop id"),
  title: z.string().trim().min(1, "Title is required").max(200, "Title is too long"),
  description: z
    .string()
    .trim()
    .min(1, "Description is required")
    .max(4000, "Description is too long"),
  image: z.string().trim().url("Image must be a valid URL").max(2000, "Image URL is too long"),
  district: districtSchema,
  harvestDate: harvestDateSchema,
  totalKg: positiveNumber("Total kg"),
  pricePerKg: positiveNumber("Price per kg"),
  minOrderKg: z
    .number({
      required_error: "Minimum order is required",
      invalid_type_error: "Minimum order must be a number",
    })
    .int("Minimum order must be a whole number")
    .positive("Minimum order must be greater than 0"),
  deliveryCharge: nonNegativeNumber("Delivery charge"),
});

const batchCreateSchema = batchBaseSchema.refine((data) => data.minOrderKg <= data.totalKg, {
  message: "Minimum order cannot be greater than total kg",
  path: ["minOrderKg"],
});

const batchUpdateSchema = batchBaseSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update a batch",
  });

const batchStatusSchema = z.object({
  status: z.enum(BATCH_STATUSES, {
    errorMap: () => ({ message: "Invalid batch status" }),
  }),
});

const batchListQuerySchema = z.object({
  search: z
    .string()
    .trim()
    .max(100, "Search term is too long")
    .optional()
    .transform((value) => (value ? value : undefined)),
  category: z
    .union([categorySchema, z.literal("")])
    .optional()
    .transform((value) => (value === "" || value === undefined ? undefined : value)),
  district: z
    .union([districtSchema, z.literal("")])
    .optional()
    .transform((value) => (value === "" || value === undefined ? undefined : value)),
  sort: z
    .union([z.enum(BATCH_SORTS), z.literal("")])
    .optional()
    .transform((value): BatchSort => (value === "" || value === undefined ? "latest" : value)),
  available: z
    .union([z.enum(["true", "false"]), z.literal("")])
    .optional()
    .transform((value) => (value === "true" ? true : undefined)),
  page: z.coerce
    .number({ invalid_type_error: "Page must be a number" })
    .int("Page must be a whole number")
    .min(1, "Page must be at least 1")
    .default(1),
  limit: z.coerce
    .number({ invalid_type_error: "Limit must be a number" })
    .int("Limit must be a whole number")
    .min(1, "Limit must be at least 1")
    .max(50, "Limit cannot exceed 50")
    .default(9),
});

type BatchLike = {
  _id?: unknown;
  cropId?: unknown;
  cropName?: unknown;
  category?: unknown;
  title?: unknown;
  description?: unknown;
  image?: unknown;
  district?: unknown;
  harvestDate?: unknown;
  totalKg?: unknown;
  availableKg?: unknown;
  pricePerKg?: unknown;
  minOrderKg?: unknown;
  deliveryCharge?: unknown;
  status?: unknown;
  operatorName?: unknown;
  operatorEmail?: unknown;
  farmName?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

export type BatchDto = {
  id: string;
  cropId: string;
  cropName: string;
  category: string;
  title: string;
  description: string;
  image: string;
  district: string;
  harvestDate: string;
  totalKg: number;
  availableKg: number;
  pricePerKg: number;
  minOrderKg: number;
  deliveryCharge: number;
  status: string;
  operatorName: string;
  operatorEmail: string;
  farmName: string;
  createdAt: string | null;
  updatedAt: string | null;
};

export type PaginatedBatches = {
  batches: BatchDto[];
  total: number;
  page: number;
  totalPages: number;
};

function serializeDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

export function toBatchDto(doc: BatchLike): BatchDto {
  return {
    id: String(doc._id ?? ""),
    cropId: String(doc.cropId ?? ""),
    cropName: String(doc.cropName ?? ""),
    category: String(doc.category ?? ""),
    title: String(doc.title ?? ""),
    description: String(doc.description ?? ""),
    image: String(doc.image ?? ""),
    district: String(doc.district ?? ""),
    harvestDate: serializeDate(doc.harvestDate) ?? "",
    totalKg: Number(doc.totalKg ?? 0),
    availableKg: Number(doc.availableKg ?? 0),
    pricePerKg: Number(doc.pricePerKg ?? 0),
    minOrderKg: Number(doc.minOrderKg ?? 0),
    deliveryCharge: Number(doc.deliveryCharge ?? 0),
    status: String(doc.status ?? "open"),
    operatorName: String(doc.operatorName ?? ""),
    operatorEmail: String(doc.operatorEmail ?? ""),
    farmName: String(doc.farmName ?? ""),
    createdAt: serializeDate(doc.createdAt),
    updatedAt: serializeDate(doc.updatedAt),
  };
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function operatorEmailFilter(email: string): string {
  return normalizeEmail(email);
}

function getOperatorIdentity(user: AuthUser) {
  const operatorEmail = normalizeEmail(user.email);
  const operatorName = user.name?.trim() || operatorEmail;
  const farmName = user.farmName?.trim();
  if (!farmName) {
    throw new AppError(400, "Farm/Group Name is required on the operator profile before creating a batch");
  }
  return { operatorName, operatorEmail, farmName };
}

async function findBatchOrThrow(id: string) {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(404, "Batch not found");
  }
  const batch = await BatchModel.findById(id).lean();
  if (!batch) {
    throw new AppError(404, "Batch not found");
  }
  return batch;
}

async function findOwnedBatchOrThrow(id: string, user: AuthUser) {
  const batch = await findBatchOrThrow(id);
  if (normalizeEmail(String(batch.operatorEmail ?? "")) !== normalizeEmail(user.email)) {
    throw new AppError(403, "Forbidden: you do not own this batch");
  }
  return batch;
}

export async function listPublicBatches(rawQuery: unknown): Promise<PaginatedBatches> {
  const query = batchListQuerySchema.parse(rawQuery);
  const filter: Record<string, unknown> = { status: "open" };

  if (query.available) {
    filter.availableKg = { $gt: 0 };
  }
  if (query.category) {
    filter.category = query.category;
  }
  if (query.district) {
    filter.district = query.district;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ title: regex }, { cropName: regex }];
  }

  const sortMap: Record<BatchSort, Record<string, 1 | -1>> = {
    latest: { createdAt: -1, _id: -1 },
    "price-asc": { pricePerKg: 1, createdAt: -1 },
    "price-desc": { pricePerKg: -1, createdAt: -1 },
    "harvest-soonest": { harvestDate: 1, createdAt: -1 },
  };

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    BatchModel.find(filter)
      .sort(sortMap[query.sort])
      .skip(skip)
      .limit(query.limit)
      .lean(),
    BatchModel.countDocuments(filter),
  ]);

  return {
    batches: docs.map((doc) => toBatchDto(doc)),
    total,
    page: query.page,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export async function getPublicBatch(id: string): Promise<BatchDto> {
  const batch = await findBatchOrThrow(id);
  return toBatchDto(batch);
}

export async function createBatch(payload: unknown, user: AuthUser): Promise<BatchDto> {
  const parsed = batchCreateSchema.parse(payload);
  const operator = getOperatorIdentity(user);

  const crop = await CropModel.findById(parsed.cropId).lean();
  if (!crop) {
    throw new AppError(400, "Selected crop does not exist");
  }
  if (!crop.isActive) {
    throw new AppError(400, "Selected crop is inactive and cannot be used for new batches");
  }

  const created = await BatchModel.create({
    cropId: new Types.ObjectId(parsed.cropId),
    cropName: String(crop.name),
    category: crop.category as CropCategory,
    title: parsed.title,
    description: parsed.description,
    image: parsed.image,
    district: parsed.district,
    harvestDate: parseDateOnly(parsed.harvestDate) as Date,
    totalKg: parsed.totalKg,
    availableKg: parsed.totalKg,
    pricePerKg: parsed.pricePerKg,
    minOrderKg: parsed.minOrderKg,
    deliveryCharge: parsed.deliveryCharge,
    status: "open",
    operatorName: operator.operatorName,
    operatorEmail: operator.operatorEmail,
    farmName: operator.farmName,
  });

  return toBatchDto(created.toObject());
}

export async function listMyBatches(user: AuthUser): Promise<BatchDto[]> {
  const docs = await BatchModel.find({ operatorEmail: operatorEmailFilter(user.email) })
    .sort({ createdAt: -1 })
    .lean();
  return docs.map((doc) => toBatchDto(doc));
}

export async function updateBatch(id: string, payload: unknown, user: AuthUser): Promise<BatchDto> {
  const existing = await findOwnedBatchOrThrow(id, user);
  if (existing.status !== "open") {
    throw new AppError(400, "Only open batches can be edited");
  }

  const parsed = batchUpdateSchema.parse(payload);
  const update: Record<string, unknown> = {};

  if (parsed.cropId !== undefined) {
    const crop = await CropModel.findById(parsed.cropId).lean();
    if (!crop) {
      throw new AppError(400, "Selected crop does not exist");
    }
    const sameCrop = String(existing.cropId) === parsed.cropId;
    if (!sameCrop && !crop.isActive) {
      throw new AppError(400, "Selected crop is inactive and cannot be used for new batches");
    }
    update.cropId = new Types.ObjectId(parsed.cropId);
    update.cropName = String(crop.name);
    update.category = crop.category;
  }

  if (parsed.title !== undefined) update.title = parsed.title;
  if (parsed.description !== undefined) update.description = parsed.description;
  if (parsed.image !== undefined) update.image = parsed.image;
  if (parsed.district !== undefined) update.district = parsed.district;
  if (parsed.harvestDate !== undefined) {
    update.harvestDate = parseDateOnly(parsed.harvestDate) as Date;
  }
  if (parsed.pricePerKg !== undefined) update.pricePerKg = parsed.pricePerKg;
  if (parsed.minOrderKg !== undefined) update.minOrderKg = parsed.minOrderKg;
  if (parsed.deliveryCharge !== undefined) update.deliveryCharge = parsed.deliveryCharge;

  if (parsed.totalKg !== undefined) {
    const soldKg = Number(existing.totalKg) - Number(existing.availableKg);
    if (parsed.totalKg < soldKg) {
      throw new AppError(
        400,
        `Total kg cannot be lower than the quantity already sold (${soldKg} kg)`,
      );
    }
    update.totalKg = parsed.totalKg;
    update.availableKg = parsed.totalKg - soldKg;
  }

  const nextTotalKg = parsed.totalKg ?? Number(existing.totalKg);
  const nextMinOrderKg = parsed.minOrderKg ?? Number(existing.minOrderKg);
  if (nextMinOrderKg > nextTotalKg) {
    throw new AppError(400, "Minimum order cannot be greater than total kg");
  }

  const updated = await BatchModel.findOneAndUpdate(
    {
      _id: existing._id,
      status: "open",
      operatorEmail: operatorEmailFilter(user.email),
    },
    { $set: update },
    { new: true, runValidators: true },
  ).lean();

  if (!updated) {
    throw new AppError(409, "Batch could not be updated because it is no longer open");
  }

  return toBatchDto(updated);
}

export async function deleteBatch(id: string, user: AuthUser): Promise<{ id: string }> {
  const existing = await findOwnedBatchOrThrow(id, user);

  const orders = mongoose.connection.collection("orders");
  const confirmedOrders = await orders.countDocuments({
    batchId: existing._id,
    status: { $in: ["confirmed", "dispatched", "delivered"] },
  });

  if (confirmedOrders > 0) {
    throw new AppError(409, "Batch cannot be deleted because it has confirmed orders");
  }

  await BatchModel.deleteOne({
    _id: existing._id,
    operatorEmail: operatorEmailFilter(user.email),
  });

  return { id: String(existing._id) };
}

const allowedTransitions: Record<BatchStatus, BatchStatus[]> = {
  open: ["dispatched", "cancelled"],
  dispatched: ["delivered"],
  delivered: [],
  cancelled: [],
};

export async function updateBatchStatus(
  id: string,
  payload: unknown,
  user: AuthUser,
): Promise<BatchDto> {
  const parsed = batchStatusSchema.parse(payload);
  const existing = await findOwnedBatchOrThrow(id, user);
  const current = existing.status as BatchStatus;
  const next = parsed.status;

  if (!allowedTransitions[current].includes(next)) {
    throw new AppError(409, `Invalid batch status transition from ${current} to ${next}`);
  }

  const updated = await BatchModel.findOneAndUpdate(
    {
      _id: existing._id,
      status: current,
      operatorEmail: operatorEmailFilter(user.email),
    },
    { $set: { status: next } },
    { new: true },
  ).lean();

  if (!updated) {
    throw new AppError(409, "Batch status changed. Please refresh and try again.");
  }

  // Batch status changes propagate to its orders as defined in the business rules.
  // Pending unpaid orders are intentionally left untouched; the payment callback
  // converts them to refund_pending instead of confirming them after cancellation.
  const orders = mongoose.connection.collection("orders");
  const batchObjectId = existing._id;

  if (current === "open" && next === "dispatched") {
    await orders.updateMany(
      { batchId: batchObjectId, status: "confirmed" },
      { $set: { status: "dispatched" } },
    );
  } else if (current === "dispatched" && next === "delivered") {
    await orders.updateMany(
      { batchId: batchObjectId, status: "dispatched" },
      { $set: { status: "delivered" } },
    );
  } else if (current === "open" && next === "cancelled") {
    await orders.updateMany(
      { batchId: batchObjectId, status: "confirmed" },
      { $set: { status: "cancelled", paymentStatus: "refund_pending" } },
    );
  }

  return toBatchDto(updated);
}
