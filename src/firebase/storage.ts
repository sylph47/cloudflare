/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { uploadService, ResumableUpload, ResumableUploadOptions } from "../services/api/upload.service";

export { ResumableUpload };
export type { ResumableUploadOptions };

/**
 * Uploads a file (blob/base64/file) to a specified path using the centralized API storage service.
 */
export const uploadFileToStorage = async (path: string, file: File | Blob): Promise<string> => {
  try {
    let category = "media";
    if (path.startsWith("screenshots/")) category = "screenshot";
    else if (path.startsWith("avatars/")) category = "avatar";
    else if (path.startsWith("evidence/")) category = "evidence";

    const result = await uploadService.uploadFile(file, category, path);
    return result.url;
  } catch (error: any) {
    console.error(`[StorageService] Upload to "${path}" failed:`, error);
    throw error;
  }
};

/**
 * Deletes a file given its path using the centralized API storage service.
 */
export const deleteFileFromStorage = async (path: string): Promise<boolean> => {
  try {
    await uploadService.deleteFile(path);
    return true;
  } catch (error: any) {
    console.warn(`[StorageService] Delete from "${path}" failed:`, error);
    return false;
  }
};

/**
 * Uploads a match report screenshot via API uploadService.
 */
export const uploadMatchScreenshot = async (matchId: string, screenshotFile: File | Blob): Promise<string> => {
  return uploadService.uploadMatchScreenshot(matchId, screenshotFile);
};

/**
 * Uploads a team logo via API uploadService.
 */
export const uploadTeamLogo = async (teamId: string, logoFile: File | Blob): Promise<string> => {
  return uploadService.uploadTeamLogo(teamId, logoFile);
};

/**
 * Uploads a user profile avatar via API uploadService.
 */
export const uploadUserAvatar = async (userId: string, avatarFile: File | Blob): Promise<string> => {
  return uploadService.uploadUserAvatar(userId, avatarFile);
};

/**
 * Uploads a tournament banner via API uploadService.
 */
export const uploadTournamentBanner = async (tournamentId: string, bannerFile: File | Blob): Promise<string> => {
  return uploadService.uploadTournamentBanner(tournamentId, bannerFile);
};

/**
 * Uploads an organizer branding logo image via API uploadService.
 */
export const uploadOrganizerBranding = async (userId: string, brandingFile: File | Blob): Promise<string> => {
  return uploadService.uploadOrganizerBranding(userId, brandingFile);
};

