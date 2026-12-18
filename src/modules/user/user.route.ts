import { Router } from "express";
import { verifyToken } from "../../middlewares/verifyToken";
import { requireRole } from "../../middlewares/requireRole";
import { getMe, patchMe } from "./user.controller";
import { sendResponse } from "../../utils/sendResponse";

export const userRouter = Router();

userRouter.get("/me", verifyToken, requireRole(["user", "operator", "admin"]), async (req, res, next) => {
  try {
    await getMe(req as never, res);
  } catch (e) {
    next(e);
  }
});

userRouter.patch("/me", verifyToken, requireRole(["user", "operator", "admin"]), async (req, res, next) => {
  try {
    await patchMe(req as never, res);
  } catch (e) {
    next(e);
  }
});

// Milestone 2 RBAC test endpoints (no business features)
userRouter.get("/test/user", verifyToken, requireRole(["user"]), async (_req, res) => {
  return sendResponse({ res, message: "User access granted", data: { ok: true } });
});
userRouter.get("/test/operator", verifyToken, requireRole(["operator"], { requireVerifiedOperator: true }), async (_req, res) => {
  return sendResponse({ res, message: "Verified operator access granted", data: { ok: true } });
});
userRouter.get("/test/admin", verifyToken, requireRole(["admin"]), async (_req, res) => {
  return sendResponse({ res, message: "Admin access granted", data: { ok: true } });
});
