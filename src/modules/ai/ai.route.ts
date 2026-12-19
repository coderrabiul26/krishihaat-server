import { Router } from "express";
import { verifyUser } from "../../middlewares/requireRole";
import { verifyToken } from "../../middlewares/verifyToken";
import { asyncHandler } from "../../utils/asyncHandler";
import { postAiAssist } from "./ai.controller";

export const aiRouter = Router();

aiRouter.post("/assist", verifyToken, verifyUser, asyncHandler(postAiAssist));
