import type { Response } from "express";
import type { AuthRequest } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { sendResponse } from "../../utils/sendResponse";
import {
  getAdminStats,
  getOperatorStats,
  listAdminBatches,
  listAdminTransactions,
  listAdminUsers,
  setOperatorVerification,
} from "./dashboard.service";

function requireUser(req: AuthRequest) {
  if (!req.user) throw new AppError(401, "Unauthorized");
  return req.user;
}

export async function getAdminStatsHandler(_req: AuthRequest, res: Response) {
  return sendResponse({
    res,
    message: "Admin stats fetched",
    data: await getAdminStats(),
  });
}

export async function getAdminUsersHandler(req: AuthRequest, res: Response) {
  return sendResponse({
    res,
    message: "Users fetched",
    data: await listAdminUsers(req.query),
  });
}

export async function setOperatorVerificationHandler(req: AuthRequest, res: Response) {
  return sendResponse({
    res,
    message: "Operator verification updated",
    data: await setOperatorVerification(req.params.id, req.body),
  });
}

export async function getAdminBatchesHandler(req: AuthRequest, res: Response) {
  return sendResponse({
    res,
    message: "Batches fetched",
    data: await listAdminBatches(req.query),
  });
}

export async function getAdminPaymentsHandler(req: AuthRequest, res: Response) {
  return sendResponse({
    res,
    message: "Transactions fetched",
    data: await listAdminTransactions(req.query),
  });
}

export async function getOperatorStatsHandler(req: AuthRequest, res: Response) {
  const user = requireUser(req);
  if (user.role !== "operator") {
    throw new AppError(403, "Forbidden: operator access required");
  }
  return sendResponse({
    res,
    message: "Operator stats fetched",
    data: await getOperatorStats(user.email),
  });
}
