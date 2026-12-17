import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.ts";
import { ApiResponse } from "../utils/apiResponse.ts";
import { ApiError } from "../utils/apiError.ts";
import { parseWithSchema, requireAuthUser } from "../utils/request.utils.ts";
import { UserService } from "../services/user.service.ts";
import { updateProfileSchema } from "../validators/user.validator.ts";

// GET /api/v1/users/profile - Get profile and activity stats
export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const profile = await UserService.getProfileWithStats(user.id);
  res.status(200).json(new ApiResponse(200, "User profile retrieved successfully", profile));
});

// PATCH /api/v1/users/profile - Update user profile (name, avatar)
export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const data = parseWithSchema(updateProfileSchema, req.body, "Invalid profile data");

  const updatedUser = await UserService.updateProfile(user.id, {
    name: data.name,
    avatar: data.avatar,
    avatarFile: req.file,
  });

  res.status(200).json(new ApiResponse(200, "Profile updated successfully", updatedUser));
});

// POST /api/v1/users/avatar - Upload profile picture to Cloudinary
export const uploadAvatar = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const imageSource = req.file || req.body?.avatar || req.body?.image;
  if (!imageSource) {
    throw new ApiError(400, "Please provide an image file or base64 image data.");
  }

  const updatedUser = await UserService.updateAvatar(user.id, imageSource);
  res.status(200).json(new ApiResponse(200, "Profile picture updated successfully", updatedUser));
});

// GET /api/v1/users/my-rooms - Get user's created and joined rooms
export const getMyRooms = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const filter = (req.query.filter as "all" | "hosted" | "joined" | "scheduled" | "archived") || "all";
  const rooms = await UserService.getMyRooms(user.id, filter);

  res.status(200).json(
    new ApiResponse(200, `Retrieved ${filter} rooms successfully`, {
      count: rooms.length,
      rooms,
    })
  );
});
