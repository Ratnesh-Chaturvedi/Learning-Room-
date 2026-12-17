import prisma from "../config/db.ts";
import { ApiError } from "../utils/apiError.ts";
import { RoomStatus, type Prisma } from "@prisma/client";
import { CloudinaryService } from "./cloudinary.service.ts";
import { RoomService, roomInclude } from "./room.service.ts";

const userProfileSelect = {
  id: true,
  name: true,
  email: true,
  avatar: true,
  updatedAt: true,
};

export class UserService {
  private static async deletePreviousAvatar(avatar?: string | null) {
    if (avatar && avatar.includes("cloudinary.com")) {
      await CloudinaryService.deleteImage(avatar).catch(() => {});
    }
  }

  private static async uploadAvatarWithFallback(
    source: Express.Multer.File | Buffer | string,
    previousAvatar?: string | null
  ): Promise<string> {
    try {
      const uploadResult = await CloudinaryService.uploadImage(source, {
        folder: "learning_room/avatars",
      });
      await this.deletePreviousAvatar(previousAvatar);
      return uploadResult.url;
    } catch (cloudErr: unknown) {
      console.warn(
        "[Avatar Upload] Cloudinary unavailable, persisting data URI directly:",
        cloudErr instanceof Error ? cloudErr.message : cloudErr
      );
      if (typeof source === "string") return source;
      if (Buffer.isBuffer(source)) {
        return `data:image/png;base64,${source.toString("base64")}`;
      }
      if ((source as Express.Multer.File)?.buffer) {
        const file = source as Express.Multer.File;
        return `data:${file.mimetype || "image/png"};base64,${file.buffer.toString("base64")}`;
      }
      throw cloudErr;
    }
  }

  // Get user profile details and activity statistics
  public static async getProfileWithStats(userId: string) {
    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        include: {
          _count: {
            select: {
              createdRooms: true,
              joinedRooms: true,
            },
          },
        },
      });

      if (user) {
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          avatar: user.avatar,
          createdAt: user.createdAt,
          stats: {
            hostedRoomsCount: user._count.createdRooms,
            joinedRoomsCount: user._count.joinedRooms,
          },
        };
      }
    } catch {
      // Database offline fallback
    }

    return {
      id: userId,
      name: "LearningRoom Collaborator",
      email: "user@learningroom.app",
      avatar: null,
      createdAt: new Date(),
      stats: {
        hostedRoomsCount: 0,
        joinedRoomsCount: 0,
      },
    };
  }

  // Update user name or avatar with Cloudinary upload
  public static async updateProfile(
    userId: string,
    data: { name?: string; avatar?: string | null; avatarFile?: Express.Multer.File }
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ApiError(404, "User not found.");

    const updateData: { name?: string; avatar?: string | null } = {};
    if (data.name !== undefined) {
      updateData.name = data.name;
    }

    if (data.avatarFile) {
      updateData.avatar = await this.uploadAvatarWithFallback(data.avatarFile, user.avatar);
    } else if (data.avatar !== undefined) {
      if (data.avatar && data.avatar.startsWith("data:image/")) {
        updateData.avatar = await this.uploadAvatarWithFallback(data.avatar, user.avatar);
      } else if (!data.avatar) {
        await this.deletePreviousAvatar(user.avatar);
        updateData.avatar = null;
      } else {
        updateData.avatar = data.avatar;
      }
    }

    return prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: userProfileSelect,
    });
  }

  // Upload new avatar image to Cloudinary and update profile
  public static async updateAvatar(
    userId: string,
    imageSource: Express.Multer.File | Buffer | string
  ) {
    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new ApiError(404, "User not found.");

    const finalAvatar = await this.uploadAvatarWithFallback(imageSource, user.avatar);
    return prisma.user.update({
      where: { id: userId },
      data: { avatar: finalAvatar },
      select: userProfileSelect,
    });
  }

  // Retrieve user rooms filtered by involvement ('all' | 'hosted' | 'joined' | 'scheduled' | 'archived')
  public static async getMyRooms(
    userId: string,
    filter: "all" | "hosted" | "joined" | "scheduled" | "archived" = "all"
  ) {
    try {
      const userInvolvement: Prisma.RoomWhereInput = {
        OR: [{ creatorId: userId }, { participants: { some: { id: userId } } }],
      };

      let where: Prisma.RoomWhereInput;
      let orderBy: Prisma.RoomOrderByWithRelationInput = { createdAt: "desc" };

      switch (filter) {
        case "hosted":
          where = { creatorId: userId };
          break;
        case "joined":
          where = {
            participants: { some: { id: userId } },
            creatorId: { not: userId },
          };
          break;
        case "scheduled":
          where = { status: RoomStatus.SCHEDULED, ...userInvolvement };
          orderBy = { scheduledAt: "asc" };
          break;
        case "archived":
          where = { status: RoomStatus.ENDED, ...userInvolvement };
          orderBy = { endedAt: "desc" };
          break;
        case "all":
        default:
          where = userInvolvement;
          break;
      }

      const userRooms = await prisma.room.findMany({
        where,
        orderBy,
        include: roomInclude,
      });
      return userRooms.map((r) => RoomService.enrichRoomWithCounts(r));
    } catch {
      return [];
    }
  }
}

export default UserService;

