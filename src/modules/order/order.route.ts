import { Router } from "express";
import { verifyUser } from "../../middlewares/requireRole";
import { verifyToken } from "../../middlewares/verifyToken";
import { asyncHandler } from "../../utils/asyncHandler";
import { getMyOrders, getOrder, postOrder } from "./order.controller";

export const orderRouter = Router();

// Buyer-owned routes. /my must be declared before /:id.
orderRouter.post("/", verifyToken, verifyUser, asyncHandler(postOrder));
orderRouter.get("/my", verifyToken, verifyUser, asyncHandler(getMyOrders));
orderRouter.get("/:id", verifyToken, verifyUser, asyncHandler(getOrder));
