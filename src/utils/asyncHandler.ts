import type { NextFunction, Request, Response } from "express";
import type { AuthRequest } from "../types/auth";

type AsyncHandler = (req: AuthRequest, res: Response, next: NextFunction) => Promise<unknown>;

export function asyncHandler(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req as AuthRequest, res, next)).catch(next);
  };
}
