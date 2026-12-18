import type { Response } from "express";
import { sendResponse } from "../../utils/sendResponse";
import { AppError } from "../../utils/AppError";
import type { AuthRequest } from "../../types/auth";
import {
  createCrop,
  deleteCrop,
  getCropById,
  listCrops,
  updateCrop,
} from "./crop.service";

export async function getCrops(req: AuthRequest, res: Response) {
  const { active } = req.query;
  let activeFilter: boolean | undefined;

  if (active !== undefined) {
    if (active === "true") activeFilter = true;
    else if (active === "false") activeFilter = false;
    else throw new AppError(400, "Query parameter 'active' must be 'true' or 'false'");
  }

  const crops = await listCrops(activeFilter);
  return sendResponse({ res, message: "Crops fetched", data: crops });
}

export async function getCrop(req: AuthRequest, res: Response) {
  const crop = await getCropById(String(req.params.id));
  return sendResponse({ res, message: "Crop fetched", data: crop });
}

export async function postCrop(req: AuthRequest, res: Response) {
  const crop = await createCrop(req.body);
  return sendResponse({ res, statusCode: 201, message: "Crop created", data: crop });
}

export async function patchCrop(req: AuthRequest, res: Response) {
  const crop = await updateCrop(String(req.params.id), req.body);
  return sendResponse({ res, message: "Crop updated", data: crop });
}

export async function removeCrop(req: AuthRequest, res: Response) {
  const result = await deleteCrop(String(req.params.id));
  return sendResponse({ res, message: "Crop deleted", data: result });
}
