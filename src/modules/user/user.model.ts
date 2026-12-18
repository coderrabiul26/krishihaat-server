import { Schema, model, models } from "mongoose";
import type { AppRole } from "../../types/auth";

export type UserDocument = {
  _id: string;
  id?: string;
  name: string;
  email: string;
  image?: string | null;
  role: AppRole;
  phone?: string | null;
  district?: string | null;
  address?: string | null;
  farmName?: string | null;
  isVerified: boolean;
  createdAt?: Date;
  updatedAt?: Date;
};

const userSchema = new Schema<UserDocument>(
  {
    name: { type: String },
    email: { type: String, required: true, index: true },
    image: { type: String },
    role: { type: String, enum: ["user", "operator", "admin"], default: "user" },
    phone: { type: String },
    district: { type: String },
    address: { type: String },
    farmName: { type: String },
    isVerified: { type: Boolean, default: false },
  },
  {
    collection: "user", // BetterAuth logical users collection
    timestamps: true,
    strict: false,
  },
);

// IMPORTANT: use BetterAuth's existing `user` collection. No duplicate users collection.
export const UserModel = models.User || model<UserDocument>("User", userSchema);
