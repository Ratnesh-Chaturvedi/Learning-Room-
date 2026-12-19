import express, { type Application, type Request, type Response, type NextFunction } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import { env } from "./config/env.ts";
import v1Routes from "./routes/v1/index.ts";
import { ApiError } from "./utils/apiError.ts";

const app: Application = express();

// Trust reverse proxies
app.set("trust proxy", true);

// Helper to validate trusted origins (shared with Socket.io CORS)
export const isOriginAllowed = (requestOrigin: string | undefined): boolean => {
  if (!requestOrigin) return true;
  const allowedOrigins = [
    env.CLIENT_URL,
    "http://localhost:3000",
    "http://localhost:5173",
  ].filter(Boolean);

  if (allowedOrigins.includes(requestOrigin)) {
    return true;
  }

  try {
    const { hostname } = new URL(requestOrigin);
    if (hostname === "localhost" || hostname === "127.0.0.1") {
      return true;
    }
  } catch {
    return false;
  }

  // Allow non-production environments for flexible local networking
  return env.NODE_ENV !== "production";
};

// Global Middlewares
app.use(
  cors({
    origin: (requestOrigin, callback) => {
      if (isOriginAllowed(requestOrigin)) {
        return callback(null, true);
      }
      return callback(new Error("Blocked by CORS policy: Origin not allowed"));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(cookieParser());

if (env.NODE_ENV === "development") {
  app.use(morgan("dev"));
}

// Health Check Endpoints
app.get("/", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    message: "Learning Room API Server is running",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({
    status: "ok",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API v1 Routes
app.use("/api/v1", v1Routes);

// Centralized 404 Route Handler
app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    message: "Endpoint not found",
  });
});

// Global Error Handler
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
      errors: err.errors,
    });
    return;
  }

  console.error("Unhandled Error:", err);
  res.status(500).json({
    success: false,
    message: env.NODE_ENV === "production" ? "Internal Server Error" : err.message,
  });
});

export default app;
