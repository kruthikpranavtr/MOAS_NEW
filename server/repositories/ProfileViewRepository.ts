import { IProfileViewRepository } from "./IRepositories.js";
import { ProfileViewRecord } from "../models/types.js";
import { query } from "../db/postgresClient.js";

function mapRowToView(row: any): ProfileViewRecord {
  return {
    id: row.id,
    userId: row.user_id,
    viewerType: row.viewer_type || "Employer",
    viewerName: row.viewer_name,
    viewerCompany: row.viewer_company || "",
    viewerRole: row.viewer_role || "",
    viewerAvatar: row.viewer_avatar || undefined,
    recruiterId: row.viewer_id || undefined,
    recruiterName: row.viewer_name,
    recruiterCompany: row.viewer_company || "",
    recruiterRole: row.viewer_role || "",
    recruiterAvatar: row.viewer_avatar || undefined,
    source: row.source || "",
    viewedAt: row.viewed_at || (row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString()),
    durationSeconds: row.duration_seconds ?? undefined,
    jobId: row.job_id || undefined,
    jobTitle: row.job_title || undefined,
    isVerifiedRecruiter: row.is_verified_recruiter === true,
  };
}

export class ProfileViewRepository implements IProfileViewRepository {
  async getAll(userId?: string): Promise<{ count: number; views: ProfileViewRecord[] }> {
    // Rows without a viewer are test entries of an earlier version ("Simulate Recruiter View")
    let sql = "SELECT * FROM profile_views WHERE viewer_id IS NOT NULL";
    const params: any[] = [];

    if (userId) {
      params.push(userId);
      sql += " AND user_id = $1";
    }

    sql += " ORDER BY created_at DESC;";
    const res = await query(sql, params);
    const views = res.rows.map(mapRowToView);
    return { count: views.length, views };
  }

  async record(view: Partial<ProfileViewRecord>): Promise<ProfileViewRecord | null> {
    const target = await query("SELECT id FROM users WHERE id = $1 LIMIT 1;", [view.userId]);
    if (target.rows.length === 0) return null;

    // The company, the role there and its verification come from the membership table
    const membership = await query(
      `SELECT c.name, c.verified, cm.role
       FROM moas.company_members cm
       JOIN moas.companies c ON cm.company_id = c.id
       WHERE cm.user_id = $1 AND cm.status <> 'pending'
       ORDER BY cm.created_at LIMIT 1;`,
      [view.recruiterId]
    );
    const company = membership.rows[0];

    const res = await query(
      `INSERT INTO profile_views (
        id, user_id, viewer_id, viewer_type, viewer_name, viewer_company, viewer_role,
        source, viewed_at, duration_seconds, job_id, job_title, is_verified_recruiter
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10, $11, $12)
      RETURNING *;`,
      [
        `view-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        view.userId,
        view.recruiterId || null,
        view.viewerType || "Employer",
        view.viewerName || "",
        company?.name || "",
        company?.role || "",
        view.source || null,
        new Date().toISOString(),
        view.jobId || null,
        view.jobTitle || null,
        company?.verified === true,
      ]
    );

    return mapRowToView(res.rows[0]);
  }

  async clear(userId?: string): Promise<{ success: boolean; cleared: number } | boolean> {
    let sql = "DELETE FROM profile_views";
    const params: any[] = [];

    if (userId) {
      params.push(userId);
      sql += " WHERE user_id = $1";
    }

    const res = await query(sql, params);
    return { success: true, cleared: res.rowCount ?? 0 };
  }
}

export const profileViewRepository = new ProfileViewRepository();
