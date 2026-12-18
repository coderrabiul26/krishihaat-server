import type { Response } from "express";
import type { AuthRequest } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { sendResponse } from "../../utils/sendResponse";
import { listOrdersForBatch } from "../order/order.service";
import {
  createBatch,
  deleteBatch,
  getPublicBatch,
  listMyBatches,
  listPublicBatches,
  updateBatch,
  updateBatchStatus,
} from "./batch.service";

function requireUser(req: AuthRequest) {
  if (!req.user) throw new AppError(401, "Unauthorized");
  return req.user;
}

export async function getBatches(req: AuthRequest, res: Response) {
  const data = await listPublicBatches(req.query);
  return sendResponse({ res, message: "Batches fetched", data });
}

export async function getBatch(req: AuthRequest, res: Response) {
  const batch = await getPublicBatch(String(req.params.id));
  return sendResponse({ res, message: "Batch fetched", data: batch });
}

export async function postBatch(req: AuthRequest, res: Response) {
  const batch = await createBatch(req.body, requireUser(req));
  return sendResponse({ res, statusCode: 201, message: "Batch created", data: batch });
}

export async function getMyBatches(req: AuthRequest, res: Response) {
  const batches = await listMyBatches(requireUser(req));
  return sendResponse({ res, message: "My batches fetched", data: batches });
}

export async function patchBatch(req: AuthRequest, res: Response) {
  const batch = await updateBatch(String(req.params.id), req.body, requireUser(req));
  return sendResponse({ res, message: "Batch updated", data: batch });
}

export async function removeBatch(req: AuthRequest, res: Response) {
  const result = await deleteBatch(String(req.params.id), requireUser(req));
  return sendResponse({ res, message: "Batch deleted", data: result });
}

export async function patchBatchStatus(req: AuthRequest, res: Response) {
  const batch = await updateBatchStatus(String(req.params.id), req.body, requireUser(req));
  return sendResponse({ res, message: "Batch status updated", data: batch });
}

export async function getBatchOrders(req: AuthRequest, res: Response) {
  const orders = await listOrdersForBatch(String(req.params.id), requireUser(req));
  return sendResponse({ res, message: "Batch orders fetched", data: orders });
}
