import type { Server, Socket } from "socket.io";
import mongoose from "mongoose";

import Community from "../models/Community.js";
import CommunityMembership from "../models/CommunityMembership.js";

type AuthenticatedSocket = Socket & {
  data: {
    userId?: string;
  };
};

export function initializeCommunitySocket(
  io: Server
) {
  io.on("connection", (rawSocket) => {
    const socket = rawSocket as AuthenticatedSocket;
    const userId = socket.data.userId;

    if (
      !userId ||
      !mongoose.Types.ObjectId.isValid(userId)
    ) {
      return;
    }

    socket.on(
      "community:join",
      async (
        communityId: string,
        callback?: (result: object) => void
      ) => {
        try {
          if (
            typeof communityId !== "string" ||
            !mongoose.Types.ObjectId.isValid(communityId)
          ) {
            callback?.({
              success: false,
              message: "Invalid community ID"
            });

            return;
          }

          const [community, membership] =
            await Promise.all([
              Community.findOne({
                _id: communityId,
                status: "active"
              }).select("_id visibility"),

              CommunityMembership.exists({
                communityId,
                userId,
                status: "active"
              })
            ]);

          if (!community || !membership) {
            callback?.({
              success: false,
              message:
                "Active community membership required"
            });

            return;
          }

          await socket.join(
            `community:${communityId}`
          );

          callback?.({
            success: true
          });
        } catch {
          callback?.({
            success: false,
            message: "Unable to join community room"
          });
        }
      }
    );

    socket.on(
      "community:leave",
      async (communityId: string) => {
        if (
          typeof communityId === "string" &&
          mongoose.Types.ObjectId.isValid(communityId)
        ) {
          await socket.leave(
            `community:${communityId}`
          );
        }
      }
    );

    socket.on(
      "community:typing",
      async (payload: {
        communityId?: string;
        isTyping?: boolean;
      }) => {
        try {
          const communityId = payload?.communityId;

          if (
            typeof communityId !== "string" ||
            !mongoose.Types.ObjectId.isValid(communityId)
          ) {
            return;
          }

          const membership =
            await CommunityMembership.exists({
              communityId,
              userId,
              status: "active"
            });

          if (!membership) {
            await socket.leave(
              `community:${communityId}`
            );

            return;
          }

          socket
            .to(`community:${communityId}`)
            .emit("community:typing", {
              communityId,
              userId,
              isTyping: Boolean(payload.isTyping)
            });
        } catch {
          // Ignore transient typing errors.
        }
      }
    );

    socket.on("disconnect", () => undefined);
  });
}