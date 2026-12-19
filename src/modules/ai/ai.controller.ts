import type { Response } from "express";
import type { AuthRequest } from "../../types/auth";
import { sendResponse } from "../../utils/sendResponse";
import { getHarvestAssistantReply } from "./ai.service";

export async function postAiAssist(req: AuthRequest, res: Response) {
  const data = await getHarvestAssistantReply(req.body);
  return sendResponse({
    res,
    message: "AI response generated",
    data,
  });
}
