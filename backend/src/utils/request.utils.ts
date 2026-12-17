import type { Request } from "express";
import type { z } from "zod";
import { ApiError } from "./apiError.ts";

export function requireAuthUser(req: Request, message: string = "Unauthorized") {
  if (!req.user) {
    throw new ApiError(401, message);
  }
  return req.user;
}

export function getParamString(param: string | string[] | undefined, name: string): string {
  if (!param) {
    throw new ApiError(400, `${name} is required`);
  }
  return Array.isArray(param) ? param[0]! : param;
}

export function parseWithSchema<T>(
  schema: z.ZodType<T>,
  input: unknown,
  message: string = "Validation failed"
): T {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ApiError(400, message, result.error.issues);
  }
  return result.data;
}
