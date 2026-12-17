import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler.ts";
import { ApiResponse } from "../utils/apiResponse.ts";
import { getParamString, parseWithSchema, requireAuthUser } from "../utils/request.utils.ts";
import { GoalService } from "../services/goal.service.ts";
import {
  createGoalSchema,
  updateGoalSchema,
} from "../validators/goal.validator.ts";

// GET /api/v1/goals - Get goals / to-dos for authenticated user
export const getGoals = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const filter = (req.query.filter as "all" | "active" | "completed") || "all";
  const goals = await GoalService.getUserGoals(user.id, filter);

  res.status(200).json(
    new ApiResponse(200, "Goals retrieved successfully", {
      count: goals.length,
      goals,
    })
  );
});

// POST /api/v1/goals - Create new goal or to-do item
export const createGoal = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const data = parseWithSchema(createGoalSchema, req.body, "Invalid goal data");
  const goal = await GoalService.createGoal(user.id, data);

  res.status(201).json(new ApiResponse(201, "Goal created successfully", { goal }));
});

// PATCH /api/v1/goals/:id - Update existing goal or to-do item
export const updateGoal = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const id = getParamString(req.params.id, "Goal ID");
  const data = parseWithSchema(updateGoalSchema, req.body, "Invalid update data");
  const goal = await GoalService.updateGoal(user.id, id, data);

  res.status(200).json(new ApiResponse(200, "Goal updated successfully", { goal }));
});

// PATCH /api/v1/goals/:id/toggle - Toggle goal completion
export const toggleGoal = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const id = getParamString(req.params.id, "Goal ID");
  const goal = await GoalService.toggleGoal(user.id, id);

  res.status(200).json(
    new ApiResponse(200, "Goal status toggled successfully", { goal })
  );
});

// DELETE /api/v1/goals/:id - Delete goal or to-do task
export const deleteGoal = asyncHandler(async (req: Request, res: Response) => {
  const user = requireAuthUser(req);
  const id = getParamString(req.params.id, "Goal ID");
  const result = await GoalService.deleteGoal(user.id, id);

  res.status(200).json(new ApiResponse(200, "Goal deleted successfully", result));
});

