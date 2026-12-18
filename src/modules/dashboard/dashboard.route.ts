import { Router } from "express";
import { requireRole, verifyAdmin } from "../../middlewares/requireRole";
import { verifyToken } from "../../middlewares/verifyToken";
import { asyncHandler } from "../../utils/asyncHandler";
import {
  getAdminBatchesHandler,
  getAdminPaymentsHandler,
  getAdminStatsHandler,
  getAdminUsersHandler,
  getOperatorStatsHandler,
  setOperatorVerificationHandler,
} from "./dashboard.controller";

export const adminRouter = Router();

adminRouter.use(verifyToken, verifyAdmin);

adminRouter.get("/stats", asyncHandler(getAdminStatsHandler));
adminRouter.get("/users", asyncHandler(getAdminUsersHandler));
adminRouter.patch("/users/:id/verify", asyncHandler(setOperatorVerificationHandler));
adminRouter.get("/batches", asyncHandler(getAdminBatchesHandler));
adminRouter.get("/payments", asyncHandler(getAdminPaymentsHandler));

export const operatorRouter = Router();

operatorRouter.use(verifyToken, requireRole(["operator"]));

operatorRouter.get("/stats", asyncHandler(getOperatorStatsHandler));
