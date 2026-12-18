import type { Response } from "express";
import { sendResponse } from "../../utils/sendResponse";
import { AppError } from "../../utils/AppError";
import type { AuthRequest } from "../../types/auth";
import { getCurrentUser, updateCurrentUser } from "./user.service";

type UserLike = Record<string, unknown>;

function toUserDto(doc: UserLike) {
  return {
    id: String(doc._id ?? doc.id),
    name: (doc.name as string) ?? "",
    email: doc.email as string,
    image: (doc.image as string | null) ?? null,
    role: (doc.role as string) ?? "user",
    phone: (doc.phone as string | null) ?? null,
    district: (doc.district as string | null) ?? null,
    address: (doc.address as string | null) ?? null,
    farmName: (doc.farmName as string | null) ?? null,
    isVerified: Boolean(doc.isVerified),
    createdAt: (doc.createdAt as Date | string | null) ?? null,
    updatedAt: (doc.updatedAt as Date | string | null) ?? null,
  };
}

export async function getMe(req: AuthRequest, res: Response) {
  if (!req.user) throw new AppError(401, "Unauthorized");
  const doc = await getCurrentUser(req.user.id);
  if (!doc) throw new AppError(404, "User not found");
  return sendResponse({ res, message: "Profile fetched", data: toUserDto(doc as UserLike) });
}

export async function patchMe(req: AuthRequest, res: Response) {
  if (!req.user) throw new AppError(401, "Unauthorized");
  const doc = await updateCurrentUser(req.user.id, req.body);
  if (!doc) throw new AppError(404, "User not found");
  return sendResponse({ res, message: "Profile updated", data: toUserDto(doc as UserLike) });
}
