import { Request, Response } from "express";
import { profileViewService } from "../services/ProfileViewService.js";
import { AuthenticatedRequest } from "../middleware/auth.js";
import { sendSuccess, sendError } from "../utils/response.js";
import { logger } from "../utils/logger.js";

export class ProfileViewController {
  async getViews(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) {
        return sendError(res, "Authentication required to view profile viewer analytics.", 401);
      }

      const callerId = req.user.userId;
      const callerRole = (req.user.role || "").toLowerCase();
      const requestedUserId = req.query.userId as string | undefined;

      // Ownership enforcement: cannot view another user's profile view history
      if (requestedUserId && requestedUserId !== callerId && callerRole !== "admin") {
        return sendError(res, "Forbidden: You can only view your own profile visitor analytics.", 403);
      }

      const targetUserId = callerRole === "admin" && requestedUserId ? requestedUserId : callerId;
      const data = await profileViewService.getViews(targetUserId);
      return sendSuccess(res, data);
    } catch (error: any) {
      logger.error("[ProfileView] getViews error:", error);
      return sendError(res, error.message || "Failed to fetch profile views", 500);
    }
  }

  /** A view is recorded only for a logged-in employer. Who looked comes from the session, never from the request. */
  async recordView(req: AuthenticatedRequest, res: Response) {
    try {
      const viewer = req.user;
      if (!viewer) return sendError(res, "Authentication required.", 401);
      const { userId, source, jobId, jobTitle } = req.body || {};
      if (!userId || userId === viewer.userId) {
        return sendError(res, "userId of the viewed candidate is required.", 400);
      }
      const view = await profileViewService.recordView({ userId, source, jobId, jobTitle, viewer });
      if (!view) return sendError(res, "Candidate not found.", 404);
      return sendSuccess(res, { view, message: "Profile view recorded." }, 201);
    } catch (error: any) {
      logger.error("[ProfileView] recordView error:", error);
      return sendError(res, "Failed to record profile view", 500);
    }
  }

  async resetViews(req: AuthenticatedRequest, res: Response) {
    try {
      if (!req.user) {
        return sendError(res, "Authentication required to reset profile views.", 401);
      }

      const callerId = req.user.userId;
      const callerRole = (req.user.role || "").toLowerCase();
      const requestedUserId = (req.body.userId as string) || undefined;

      if (requestedUserId && requestedUserId !== callerId && callerRole !== "admin") {
        return sendError(res, "Forbidden: You can only reset your own profile visitor analytics.", 403);
      }

      const targetUserId = callerRole === "admin" && requestedUserId ? requestedUserId : callerId;
      const cleared = await profileViewService.clearViews(targetUserId);
      return sendSuccess(res, { cleared, message: "Profile views reset successfully." });
    } catch (error: any) {
      logger.error("[ProfileView] resetViews error:", error);
      return sendError(res, error.message || "Failed to reset profile views", 500);
    }
  }
}

export const profileViewController = new ProfileViewController();
