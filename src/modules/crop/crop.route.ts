import { Router } from "express";
import { asyncHandler } from "../../utils/asyncHandler";
import { verifyToken } from "../../middlewares/verifyToken";
import { verifyAdmin } from "../../middlewares/requireRole";
import {
  getCrop,
  getCrops,
  patchCrop,
  postCrop,
  removeCrop,
} from "./crop.controller";

export const cropRouter = Router();

// Public reads
cropRouter.get("/", asyncHandler(getCrops));
cropRouter.get("/:id", asyncHandler(getCrop));

// Admin CRUD
cropRouter.post("/", verifyToken, verifyAdmin, asyncHandler(postCrop));
cropRouter.patch("/:id", verifyToken, verifyAdmin, asyncHandler(patchCrop));
cropRouter.delete("/:id", verifyToken, verifyAdmin, asyncHandler(removeCrop));
