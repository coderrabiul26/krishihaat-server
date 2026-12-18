import { Types } from "mongoose";
import { z } from "zod";
import { CROP_CATEGORIES } from "../../constants/domain";
import { AppError } from "../../utils/AppError";
import { isDuplicateKeyError } from "../../utils/mongo";
import { escapeRegex } from "../../utils/regex";
import { BatchModel } from "../batch/batch.model";
import { CropModel } from "./crop.model";

const cropBaseSchema = z.object({
  name: z.string().trim().min(1, "Crop name is required").max(100, "Crop name is too long"),
  category: z.enum(CROP_CATEGORIES, {
    errorMap: () => ({ message: "Category must be a valid crop category" }),
  }),
  image: z.string().trim().url("Image must be a valid URL").max(2000, "Image URL is too long"),
  season: z.string().trim().min(1, "Season is required").max(100, "Season is too long"),
  description: z
    .string()
    .trim()
    .min(1, "Description is required")
    .max(2000, "Description is too long"),
});

const cropCreateSchema = cropBaseSchema.extend({
  isActive: z.boolean().optional(),
});

const cropUpdateSchema = cropBaseSchema
  .partial()
  .extend({
    isActive: z.boolean().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required to update a crop",
  });

type CropLike = {
  _id?: unknown;
  name?: unknown;
  category?: unknown;
  image?: unknown;
  season?: unknown;
  description?: unknown;
  isActive?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
};

export type CropDto = {
  id: string;
  name: string;
  category: string;
  image: string;
  season: string;
  description: string;
  isActive: boolean;
  createdAt: string | null;
  updatedAt: string | null;
};

function serializeDate(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  return null;
}

export function toCropDto(doc: CropLike): CropDto {
  return {
    id: String(doc._id ?? ""),
    name: String(doc.name ?? ""),
    category: String(doc.category ?? ""),
    image: String(doc.image ?? ""),
    season: String(doc.season ?? ""),
    description: String(doc.description ?? ""),
    isActive: Boolean(doc.isActive),
    createdAt: serializeDate(doc.createdAt),
    updatedAt: serializeDate(doc.updatedAt),
  };
}

async function ensureUniqueCropName(name: string, excludeId?: string): Promise<void> {
  const filter: Record<string, unknown> = {
    name: { $regex: `^${escapeRegex(name)}$`, $options: "i" },
  };
  if (excludeId && Types.ObjectId.isValid(excludeId)) {
    filter._id = { $ne: new Types.ObjectId(excludeId) };
  }
  const existing = await CropModel.exists(filter);
  if (existing) {
    throw new AppError(409, "A crop with this name already exists");
  }
}

export async function listCrops(active?: boolean): Promise<CropDto[]> {
  const filter = active === undefined ? {} : { isActive: active };
  const crops = await CropModel.find(filter).sort({ name: 1 }).lean();
  return crops.map((crop) => toCropDto(crop));
}

export async function getCropById(id: string): Promise<CropDto> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(404, "Crop not found");
  }
  const crop = await CropModel.findById(id).lean();
  if (!crop) {
    throw new AppError(404, "Crop not found");
  }
  return toCropDto(crop);
}

export async function createCrop(payload: unknown): Promise<CropDto> {
  const parsed = cropCreateSchema.parse(payload);
  await ensureUniqueCropName(parsed.name);

  try {
    const created = await CropModel.create({
      ...parsed,
      isActive: parsed.isActive ?? true,
    });
    return toCropDto(created.toObject());
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(409, "A crop with this name already exists");
    }
    throw err;
  }
}

export async function updateCrop(id: string, payload: unknown): Promise<CropDto> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(404, "Crop not found");
  }

  const existing = await CropModel.findById(id).lean();
  if (!existing) {
    throw new AppError(404, "Crop not found");
  }

  const parsed = cropUpdateSchema.parse(payload);
  if (parsed.name) {
    await ensureUniqueCropName(parsed.name, id);
  }

  const update: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined) update[key] = value;
  }

  try {
    const updated = await CropModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true },
    ).lean();
    if (!updated) {
      throw new AppError(404, "Crop not found");
    }
    return toCropDto(updated);
  } catch (err) {
    if (isDuplicateKeyError(err)) {
      throw new AppError(409, "A crop with this name already exists");
    }
    throw err;
  }
}

export async function deleteCrop(id: string): Promise<{ id: string }> {
  if (!Types.ObjectId.isValid(id)) {
    throw new AppError(404, "Crop not found");
  }

  const crop = await CropModel.findById(id).lean();
  if (!crop) {
    throw new AppError(404, "Crop not found");
  }

  const usedByBatch = await BatchModel.exists({ cropId: crop._id });
  if (usedByBatch) {
    throw new AppError(
      409,
      "Crop is used by existing batches and cannot be deleted. Deactivate it instead.",
    );
  }

  await CropModel.deleteOne({ _id: crop._id });
  return { id: String(crop._id) };
}
