import type { NextFunction, Response } from "express";
import { Types } from "mongoose";
import { UserModel } from "../modules/user/user.model";
import { AppError } from "../utils/AppError";
import type { AppRole, AuthRequest } from "../types/auth";

type LeanUser = {
  _id?: unknown;
  id?: unknown;
  email?: unknown;
  name?: unknown;
  role?: unknown;
  isVerified?: unknown;
  farmName?: unknown;
};

async function loadUser(req: AuthRequest) {
  if (req.user?.id && req.user?.role) return req.user;
  const email = req.user?.email ?? req.auth?.email;
  if (!req.auth?.userId && !email) {
    throw new AppError(401, "Unauthorized: missing verified identity");
  }

  const id = req.auth?.userId;
  const or: Record<string, unknown>[] = [];
  if (email) {
    or.push({ email: email.toLowerCase() });
  }
  if (id && Types.ObjectId.isValid(id)) {
    or.push({ _id: new Types.ObjectId(id) });
  }
  if (id) {
    or.push({ id });
    or.push({ _id: id });
  }

  const doc = (await UserModel.findOne(or.length ? { $or: or } : { _id: "__none__" }).lean()) as LeanUser | null;
  if (!doc) {
    throw new AppError(401, "Unauthorized: user not found");
  }

  const role = (doc.role as AppRole) || "user";
  const user = {
    id: String(doc._id ?? doc.id),
    email: String(doc.email),
    name: typeof doc.name === "string" ? doc.name : undefined,
    role,
    isVerified: Boolean(doc.isVerified),
    farmName: typeof doc.farmName === "string" ? doc.farmName : undefined,
  };

  req.user = user;
  return user;
}

export function requireRole(roles: AppRole[], options?: { requireVerifiedOperator?: boolean }) {
  return async (req: AuthRequest, _res: Response, next: NextFunction) => {
    try {
      const user = await loadUser(req);

      if (!roles.includes(user.role)) {
        return next(new AppError(403, "Forbidden: insufficient role"));
      }

      if (options?.requireVerifiedOperator && user.role === "operator" && !user.isVerified) {
        return next(new AppError(403, "Forbidden: operator account is not verified"));
      }

      return next();
    } catch (err) {
      return next(err);
    }
  };
}

export const verifyUser = requireRole(["user"]);
export const verifyOperator = requireRole(["operator"], { requireVerifiedOperator: true });
export const verifyAdmin = requireRole(["admin"]);
