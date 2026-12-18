import { Router } from "express";
import { verifyUser } from "../../middlewares/requireRole";
import { verifyToken } from "../../middlewares/verifyToken";
import { asyncHandler } from "../../utils/asyncHandler";
import { getMyPayments } from "./payment.controller";

export const paymentsRouter = Router();

paymentsRouter.get("/my", verifyToken, verifyUser, asyncHandler(getMyPayments));
