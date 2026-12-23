import { IProfileViewRepository } from "../repositories/IRepositories.js";
import { profileViewRepository } from "../repositories/ProfileViewRepository.js";
import { ProfileViewRecord } from "../models/types.js";

export class ProfileViewService {
  constructor(private readonly profileViewRepo: IProfileViewRepository = profileViewRepository) {}

  async getViews(userId?: string): Promise<{ count: number; views: ProfileViewRecord[] }> {
    return await this.profileViewRepo.getAll(userId);
  }

  async recordView(data: {
    userId: string;
    source?: string;
    jobId?: string;
    jobTitle?: string;
    viewer: { userId: string; name: string; role: string };
  }): Promise<ProfileViewRecord | null> {
    return await this.profileViewRepo.record({
      userId: data.userId,
      source: data.source,
      jobId: data.jobId,
      jobTitle: data.jobTitle,
      recruiterId: data.viewer.userId,
      viewerName: data.viewer.name,
      viewerType: data.viewer.role,
    });
  }

  async clearViews(userId?: string): Promise<{ success: boolean; cleared: number } | boolean> {
    return await this.profileViewRepo.clear(userId);
  }
}

export const profileViewService = new ProfileViewService();
