/**
 * NestJS Organizer Service Implementation
 * Handles fetching public organizer profiles with local fallback compatibility
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet } from "../../api/client";

export interface PublicOrganizerProfile {
  id: string;
  userId: string;
  organizationName: string;
  organizationLogo?: string | null;
  website?: string | null;
  description?: string | null;
  verified?: boolean;
  createdAt?: string;
  updatedAt?: string;
  slug?: string;
  canonicalUrl?: string;
  shareUrl?: string;
  user?: {
    id: string;
    displayName: string;
    photoUrl?: string | null;
    email?: string;
    username?: string;
  };
}

export class OrganizerService {
  /**
   * Fetch public organizer profile by ID or organization name
   */
  async getPublicOrganizerProfile(idOrOrg: string): Promise<PublicOrganizerProfile | null> {
    try {
      const endpoint = API_ENDPOINTS.PROFILES?.ORGANIZER_PUBLIC
        ? API_ENDPOINTS.PROFILES.ORGANIZER_PUBLIC(idOrOrg)
        : `/profile/organizer/public/${encodeURIComponent(idOrOrg)}`;
      const response = await apiGet<PublicOrganizerProfile>(endpoint);
      return response || null;
    } catch (error: any) {
      console.warn(`[OrganizerService] getPublicOrganizerProfile("${idOrOrg}") failed:`, error?.message);
      return null;
    }
  }
}

export const organizerService = new OrganizerService();
