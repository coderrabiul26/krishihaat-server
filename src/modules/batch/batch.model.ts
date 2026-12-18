import { Schema, model, models, type Model, Types } from "mongoose";
import { BATCH_STATUSES, CROP_CATEGORIES, type BatchStatus, type CropCategory } from "../../constants/domain";
import { BANGLADESH_DISTRICTS, type District } from "../../constants/districts";

export type BatchDoc = {
  cropId: Types.ObjectId;
  cropName: string;
  category: CropCategory;
  title: string;
  description: string;
  image: string;
  district: District;
  harvestDate: Date;
  totalKg: number;
  availableKg: number;
  pricePerKg: number;
  minOrderKg: number;
  deliveryCharge: number;
  status: BatchStatus;
  operatorName: string;
  operatorEmail: string;
  farmName: string;
  createdAt?: Date;
  updatedAt?: Date;
};

const batchSchema = new Schema<BatchDoc>(
  {
    cropId: { type: Schema.Types.ObjectId, ref: "Crop", required: true },
    cropName: { type: String, required: true, trim: true },
    category: { type: String, required: true, enum: CROP_CATEGORIES },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    image: { type: String, required: true, trim: true },
    district: { type: String, required: true, enum: BANGLADESH_DISTRICTS },
    harvestDate: { type: Date, required: true },
    totalKg: { type: Number, required: true, min: 0 },
    availableKg: { type: Number, required: true, min: 0 },
    pricePerKg: { type: Number, required: true, min: 0 },
    minOrderKg: { type: Number, required: true, min: 1 },
    deliveryCharge: { type: Number, required: true, min: 0 },
    status: { type: String, required: true, enum: BATCH_STATUSES, default: "open" },
    operatorName: { type: String, required: true, trim: true },
    operatorEmail: { type: String, required: true, trim: true, lowercase: true },
    farmName: { type: String, required: true, trim: true },
  },
  {
    collection: "batches",
    timestamps: true,
  },
);

batchSchema.index({ cropId: 1 });
batchSchema.index({ operatorEmail: 1, createdAt: -1 });
batchSchema.index({ status: 1, createdAt: -1 });
batchSchema.index({ status: 1, availableKg: 1, harvestDate: 1 });
batchSchema.index({ category: 1 });
batchSchema.index({ district: 1 });
batchSchema.index({ pricePerKg: 1 });
batchSchema.index({ harvestDate: 1 });

export const BatchModel: Model<BatchDoc> =
  (models.Batch as Model<BatchDoc> | undefined) || model<BatchDoc>("Batch", batchSchema);
