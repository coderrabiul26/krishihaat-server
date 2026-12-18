import { z } from "zod";
import { UserModel } from "./user.model";

const profileUpdateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  phone: z.string().max(30).optional(),
  district: z.string().max(60).optional(),
  address: z.string().max(300).optional(),
  farmName: z.string().max(120).optional(),
  image: z.string().url().or(z.literal("")).optional(),
});

export async function getCurrentUser(authUserId: string) {
  return UserModel.findOne({ $or: [{ _id: authUserId }, { id: authUserId }] }).lean();
}

export async function updateCurrentUser(authUserId: string, payload: unknown) {
  const parsed = profileUpdateSchema.parse(payload);
  const update: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(parsed)) {
    if (v !== undefined) update[k] = v;
  }

  // Never allow role/isVerified/email/id updates through profile endpoint.
  delete update.role;
  delete update.isVerified;
  delete update.email;
  delete update.id;

  return UserModel.findOneAndUpdate(
    { $or: [{ _id: authUserId }, { id: authUserId }] },
    { $set: update },
    { new: true },
  ).lean();
}
