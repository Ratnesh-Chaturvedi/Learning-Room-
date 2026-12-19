import path from "node:path";
import fs from "node:fs";
import dotenv from "dotenv";
import { z } from "zod";

// 1. Multi-Environment Discovery (Works from root, backend/, Docker, or CI/CD)
const candidatePaths = [
  path.resolve(process.cwd(), ".env"),
  path.resolve(process.cwd(), "backend/.env"),
  path.resolve(import.meta.dirname, "../../.env"),
];

for (const envPath of candidatePaths) {
  if (fs.existsSync(envPath)) {
    dotenv.config({ path: envPath });
    break;
  }
}

// 2. Resilient Schema Definition with Safe Fallbacks for Serverless Deployments
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  CLIENT_URL: z.string().default("http://localhost:3000"),

  // Database (PostgreSQL / Neon)
  DATABASE_URL: z.string().default(""),
  DIRECT_URL: z.string().optional(),

  // JWT / Security
  JWT_SECRET: z.string().default("learning-room-jwt-secret-production-fallback"),
  JWT_EXPIRES_IN: z.string().default("7d"),
  REFRESH_TOKEN_SECRET: z.string().default("learning-room-refresh-token-production-fallback"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("30d"),

  // Google OAuth 2.0
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  GOOGLE_CALLBACK_URL: z
    .string()
    .default("http://localhost:5000/api/v1/auth/google/callback"),

  // Cloudinary Image Storage
  CLOUDINARY_CLOUD_NAME: z.string().default(""),
  CLOUDINARY_API_KEY: z.string().default(""),
  CLOUDINARY_API_SECRET: z.string().default(""),
  CLOUDINARY_URL: z.string().optional(),
});

// Normalize environment aliases, accidental duplicate prefixes, and whitespace
const cleanDatabaseUrl = (process.env.DATABASE_URL || "")
  .trim()
  .replace(/^DATABASE_URL=\s*/i, "")
  .replace(/^["']|["']$/g, "");

const rawEnv = {
  ...process.env,
  CLIENT_URL: (process.env.CLIENT_URL || "").trim().replace(/\/+$/, "") || undefined,
  DATABASE_URL: cleanDatabaseUrl,
  CLOUDINARY_CLOUD_NAME: (process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUD_NAME || "").trim(),
  CLOUDINARY_API_KEY: (process.env.CLOUDINARY_API_KEY || process.env.API_KEY || "").trim(),
  CLOUDINARY_API_SECRET: (process.env.CLOUDINARY_API_SECRET || process.env.API_SECRET || "").trim(),
  CLOUDINARY_URL: (process.env.CLOUDINARY_URL || "").trim(),
};

// 3. Non-Crashing Safe Parsing
const parsed = envSchema.safeParse(rawEnv);

const envConfigErrors: string[] = [];

if (!parsed.success) {
  for (const issue of parsed.error.issues) {
    envConfigErrors.push(`[${issue.path.join(".")}]: ${issue.message}`);
  }
  console.warn("⚠️ [Config Warning] Environment issues detected:\n" + envConfigErrors.join("\n"));
} else {
  // Check for critical missing variables without crashing serverless health checks
  if (!parsed.data.DATABASE_URL) {
    envConfigErrors.push("DATABASE_URL is not set in environment variables");
  }
  if (!parsed.data.GOOGLE_CLIENT_ID) {
    envConfigErrors.push("GOOGLE_CLIENT_ID is not set in environment variables");
  }
  if (parsed.data.NODE_ENV === "production" && parsed.data.JWT_SECRET === "learning-room-jwt-secret-production-fallback") {
    envConfigErrors.push("SECURITY WARNING: JWT_SECRET is using default fallback in production. Set a strong JWT_SECRET.");
  }
  if (!parsed.data.CLOUDINARY_CLOUD_NAME || !parsed.data.CLOUDINARY_API_KEY || !parsed.data.CLOUDINARY_API_SECRET) {
    if (!parsed.data.CLOUDINARY_URL) {
      envConfigErrors.push("Cloudinary credentials incomplete (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET)");
    }
  }
  if (envConfigErrors.length > 0) {
    console.warn("⚠️ [Notice] Running with missing optional/cloud credentials:\n" + envConfigErrors.join("\n"));
  }
}

// 4. Inferred Type & Immutable Object Export
export type Env = z.infer<typeof envSchema>;
export const env: Readonly<Env> = Object.freeze(
  parsed.success ? parsed.data : envSchema.parse({})
);

export default env;
