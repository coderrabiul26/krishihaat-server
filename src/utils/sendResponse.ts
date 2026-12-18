import { Response } from "express";

type SendResponseParams<T> = {
  res: Response;
  statusCode?: number;
  success?: boolean;
  message: string;
  data?: T;
  meta?: unknown;
};

export function sendResponse<T>({
  res,
  statusCode = 200,
  success = true,
  message,
  data,
  meta,
}: SendResponseParams<T>) {
  return res.status(statusCode).json({
    success,
    message,
    data,
    ...(meta ? { meta } : {}),
  });
}
