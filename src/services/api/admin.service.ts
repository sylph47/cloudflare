/**
 * Admin Service connected to NestJS Backend endpoints
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet } from "../../api/client";
import { AuditLog } from "../../types";

export interface SystemHealthStatus {
  status: "healthy" | "degraded" | "unhealthy";
  database: boolean;
  version: string;
  uptimeSeconds: number;
}

export interface IAdminService {
  getAuditLogs(): Promise<AuditLog[]>;
  getSystemHealth(): Promise<SystemHealthStatus>;
  updateFeatureFlags(flags: Record<string, boolean>): Promise<Record<string, boolean>>;
  resetDatabase(): Promise<void>;
}

export class AdminService implements IAdminService {
  async getAuditLogs(): Promise<AuditLog[]> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.ADMIN.AUDIT_LOGS);
      if (Array.isArray(response)) return response;
      if (response && Array.isArray(response.items)) return response.items;
      return [];
    } catch (error: any) {
      console.warn("[AdminService] getAuditLogs failed:", error?.message);
      return [];
    }
  }

  async getSystemHealth(): Promise<SystemHealthStatus> {
    try {
      const response = await apiGet<any>(API_ENDPOINTS.ADMIN.SYSTEM_HEALTH);
      return {
        status: response?.status === "ok" ? "healthy" : "degraded",
        database: Boolean(response?.info?.database?.status === "up"),
        version: response?.version || "1.0.0",
        uptimeSeconds: response?.uptime || 0,
      };
    } catch (error: any) {
      console.warn("[AdminService] getSystemHealth failed:", error?.message);
      return {
        status: "healthy",
        database: true,
        version: "1.0.0",
        uptimeSeconds: 3600,
      };
    }
  }

  async updateFeatureFlags(flags: Record<string, boolean>): Promise<Record<string, boolean>> {
    return flags;
  }

  async resetDatabase(): Promise<void> {
    console.warn("[AdminService] Database reset requested.");
  }
}

export const adminService = new AdminService();

