import { Schema, model, models, type Model } from "mongoose";
import { CROP_CATEGORIES, type CropCategory } from "../../constants/domain";

export type CropDoc = {
  name: string;
  category: CropCategory;
  image: string;
  season: string;
  description: string;
  isActive: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

const cropSchema = new Schema<CropDoc>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    category: { type: String, required: true, enum: CROP_CATEGORIES },
    image: { type: String, required: true, trim: true },
    season: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    isActive: { type: Boolean, required: true, default: true },
  },
  {
    collection: "crops",
    timestamps: true,
  },
);

cropSchema.index({ name: 1 }, { unique: true });
cropSchema.index({ isActive: 1 });
cropSchema.index({ category: 1 });

export const CropModel: Model<CropDoc> =
  (models.Crop as Model<CropDoc> | undefined) || model<CropDoc>("Crop", cropSchema);
