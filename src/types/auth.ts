import type { Request } from "express";

export type AppRole = "user" | "operator" | "admin";

export type AuthUser = {
  id: string;
  email: string;
  name?: string;
  role: AppRole;
  isVerified: boolean;
  farmName?: string;
};

export type AuthRequest = Request & {
  auth?: {
    userId: string;
    email?: string;
    payload: Record<string, unknown>;
  };
  user?: AuthUser;
};
