import { z } from "zod";
import { Tool, RoomStatus, RoomCategory } from "@prisma/client";

const hasValidCustomCategory = (data: {
  category?: RoomCategory;
  customCategory?: string;
}) => data.category !== RoomCategory.CUSTOM || Boolean(data.customCategory?.trim());

const customCategoryError = {
  message: "customCategory is required when category is set to CUSTOM",
  path: ["customCategory"],
};

const hasValidScheduleRange = (data: {
  scheduledAt?: Date;
  scheduledEndTime?: Date;
}) => !data.scheduledAt || !data.scheduledEndTime || data.scheduledEndTime > data.scheduledAt;

const scheduleRangeError = {
  message: "scheduledEndTime must be later than scheduledAt",
  path: ["scheduledEndTime"],
};

const thumbnailSchema = z
  .string()
  .trim()
  .max(7_000_000, "Thumbnail image is too large (max ~5MB)")
  .refine(
    (val) =>
      val === "" ||
      val.startsWith("https://") ||
      val.startsWith("http://") ||
      val.startsWith("data:image/"),
    { message: "Thumbnail must be a valid image URL or uploaded image data" }
  )
  .optional()
  .nullable();

const baseRoomFields = {
  roomCode: z.string().trim().optional(),
  description: z.string().trim().max(500, "Description must be under 500 characters").optional(),
  thumbnail: thumbnailSchema,
  category: z.nativeEnum(RoomCategory).default(RoomCategory.MEETING),
  customCategory: z.string().trim().max(50, "Custom category must be under 50 characters").optional(),
  isPrivate: z.boolean().default(false),
  maxParticipants: z.coerce
    .number()
    .int("Room capacity must be a whole number")
    .min(2, "Room capacity must be at least 2")
    .max(50, "Room capacity cannot exceed 50")
    .default(10),
  scheduledEndTime: z.coerce.date().optional(),
  tools: z.array(z.nativeEnum(Tool)).default([]),
};

export const createRoomSchema = z
  .object({
    ...baseRoomFields,
    title: z
      .string()
      .trim()
      .min(1, "Room title is required")
      .max(100, "Title must be under 100 characters")
      .default("Untitled Room"),
  })
  .refine(hasValidCustomCategory, customCategoryError);

export const scheduleRoomSchema = z
  .object({
    ...baseRoomFields,
    title: z
      .string()
      .trim()
      .min(1, "Room title is required")
      .max(100, "Title must be under 100 characters"),
    scheduledAt: z.coerce.date().refine((date) => date > new Date(), {
      message: "Scheduled start time must be in the future",
    }),
  })
  .refine(hasValidCustomCategory, customCategoryError)
  .refine(hasValidScheduleRange, scheduleRangeError);

export const updateRoomSchema = z
  .object({
    title: z.string().trim().min(1).max(100).optional(),
    description: z.string().trim().max(500).optional(),
    thumbnail: thumbnailSchema,
    category: z.nativeEnum(RoomCategory).optional(),
    customCategory: z.string().trim().max(50).optional(),
    isPrivate: z.boolean().optional(),
    maxParticipants: z.coerce.number().int().min(2).max(50).optional(),
    scheduledAt: z.coerce.date().optional(),
    scheduledEndTime: z.coerce.date().optional(),
    tools: z.array(z.nativeEnum(Tool)).optional(),
  })
  .refine(hasValidCustomCategory, customCategoryError)
  .refine(hasValidScheduleRange, scheduleRangeError);

export const searchRoomsQuerySchema = z.object({
  category: z.nativeEnum(RoomCategory).optional(),
  customCategory: z.string().trim().optional(),
  query: z.string().trim().optional(),
  isPrivate: z.coerce.boolean().optional(),
  status: z.nativeEnum(RoomStatus).optional(),
  tool: z.nativeEnum(Tool).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
