import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { requireRole, verifyOperator } from "../../middlewares/requireRole";
import { verifyToken } from "../../middlewares/verifyToken";
import {
  getBatch,
  getBatchOrders,
  getBatches,
  getMyBatches,
  patchBatch,
  patchBatchStatus,
  postBatch,
  removeBatch,
} from "./batch.controller";

export const batchRouter = Router();

// Public reads
batchRouter.get("/", asyncHandler(getBatches));

// Operator own batches must be declared before /:id
batchRouter.get(
  "/my",
  verifyToken,
  requireRole(["operator"]),
  asyncHandler(getMyBatches),
);

batchRouter.get("/:id", asyncHandler(getBatch));
batchRouter.get("/:id/orders", verifyToken, verifyOperator, asyncHandler(getBatchOrders));

// Operator writes
batchRouter.post("/", verifyToken, verifyOperator, asyncHandler(postBatch));
batchRouter.patch("/:id", verifyToken, verifyOperator, asyncHandler(patchBatch));
batchRouter.patch("/:id/status", verifyToken, verifyOperator, asyncHandler(patchBatchStatus));
batchRouter.delete("/:id", verifyToken, verifyOperator, asyncHandler(removeBatch));
