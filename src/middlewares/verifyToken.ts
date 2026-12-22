import type { NextFunction, Response } from "express";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";
import type { AuthRequest } from "../types/auth";

let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;
let jwksUrl: string | null = null;

function getJwks() {
  const url = `${env.BETTER_AUTH_URL}/api/auth/jwks`;
  if (!jwks || jwksUrl !== url) {
    jwks = createRemoteJWKSet(new URL(url));
    jwksUrl = url;
  }
  return jwks;
}

function getBearerToken(authHeader?: string): string | null {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  return token || null;
}

export async function verifyToken(req: AuthRequest, _res: Response, next: NextFunction) {
  try {
    const token = getBearerToken(req.headers.authorization);
    if (!token) {
      return next(new AppError(401, "Unauthorized: missing bearer token"));
    }

    const { payload } = await jwtVerify(token, getJwks(), {
      issuer: env.BETTER_AUTH_URL,
      audience: env.BETTER_AUTH_URL,
    });

    const userId = typeof payload.sub === "string" ? payload.sub : undefined;
    const email = typeof payload.email === "string" ? payload.email : undefined;

    if (!userId && !email) {
      return next(new AppError(401, "Unauthorized: invalid token payload"));
    }

    req.auth = {
      userId: userId || "",
      email,
      payload: payload as Record<string, unknown>,
    };

    // Attach verified identity email for downstream middlewares/handlers.
    if (email) {
      req.user = { ...(req.user ?? {}), email } as typeof req.user;
    }

    return next();
  } catch {
    return next(new AppError(401, "Unauthorized: invalid or expired token"));
  }
}
