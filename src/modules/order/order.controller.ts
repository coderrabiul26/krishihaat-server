import type { Response } from "express";
import type { AuthRequest } from "../../types/auth";
import { AppError } from "../../utils/AppError";
import { sendResponse } from "../../utils/sendResponse";
import { createOrder, getBuyerOrder, listMyOrders } from "./order.service";

function requireUser(req: AuthRequest) {
  if (!req.user) throw new AppError(401, "Unauthorized");
  return req.user;
}

export async function postOrder(req: AuthRequest, res: Response) {
  const result = await createOrder(req.body, requireUser(req));
  return sendResponse({
    res,
    statusCode: 201,
    message: "Pre-order created. Redirecting to payment.",
    data: result,
  });
}

export async function getMyOrders(req: AuthRequest, res: Response) {
  const orders = await listMyOrders(requireUser(req));
  return sendResponse({ res, message: "My orders fetched", data: orders });
}

export async function getOrder(req: AuthRequest, res: Response) {
  const order = await getBuyerOrder(String(req.params.id), requireUser(req));
  return sendResponse({ res, message: "Order fetched", data: order });
}
