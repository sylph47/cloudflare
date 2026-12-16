/**
 * Upload Service Placeholder
 * Future NestJS file upload endpoint integration
 */

import { apiClient } from "../../api/client";
import { API_ENDPOINTS } from "../../api/endpoints";
import { ApiResponse, UploadResponse } from "../../api/types";

export interface IUploadService {
  uploadFile(
    file: File | Blob,
    category?: "evidence" | "avatar" | "media" | "screenshot" | string,
    pathOrId?: string,
    onProgress?: (percent: number) => void,
    options?: { allowLocalFallback?: boolean }
  ): Promise<UploadResponse>;
  uploadMultipleFiles(files: (File | Blob)[], category?: string): Promise<UploadResponse[]>;
  deleteFile(fileIdOrPath: string): Promise<void>;
  getDownloadUrl(fileIdOrPath: string): Promise<string>;
  uploadMatchScreenshot(matchId: string, screenshotFile: File | Blob): Promise<string>;
  uploadTeamLogo(teamId: string, logoFile: File | Blob): Promise<string>;
  uploadUserAvatar(
    userId: string,
    avatarFile: File | Blob,
    options?: { allowLocalFallback?: boolean }
  ): Promise<string>;
  uploadTournamentBanner(tournamentId: string, bannerFile: File | Blob): Promise<string>;
  uploadOrganizerBranding(userId: string, brandingFile: File | Blob): Promise<string>;
}

export interface ResumableUploadOptions {
  onProgress?: (percent: number) => void;
  onSuccess?: (downloadUrl: string) => void;
  onError?: (error: any) => void;
}

export class UploadService implements IUploadService {
  private resolveEndpoint(category?: string, pathOrId?: string): string {
    if (category === "avatar" || (pathOrId && pathOrId.startsWith("avatars/"))) {
      return API_ENDPOINTS.UPLOADS.AVATAR;
    }
    if (category === "screenshot" || (pathOrId && pathOrId.startsWith("screenshots/"))) {
      return API_ENDPOINTS.UPLOADS.SCREENSHOT;
    }
    if (category === "evidence" || (pathOrId && pathOrId.startsWith("evidence/"))) {
      return API_ENDPOINTS.UPLOADS.EVIDENCE;
    }
    return API_ENDPOINTS.UPLOADS.MEDIA;
  }

  private getFileExtension(file: File | Blob): string {
    if ((file as File).name && (file as File).name.includes(".")) {
      return (file as File).name.split(".").pop() || "png";
    }
    if (file.type) {
      const parts = file.type.split("/");
      if (parts.length > 1) return parts[1];
    }
    return "png";
  }

  private fileToDataUrl(file: File | Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = (err) => reject(err);
      reader.readAsDataURL(file);
    });
  }

  private async fallbackUpload(
    file: File | Blob,
    fileName: string,
    category: string,
    pathOrId?: string,
    onProgress?: (percent: number) => void
  ): Promise<UploadResponse> {
    if (onProgress) onProgress(30);
    const dataUrl = await this.fileToDataUrl(file);
    if (onProgress) onProgress(100);

    const fileId = pathOrId || `local_${category}_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;
    return {
      url: dataUrl,
      fileId,
      fileName,
      mimeType: file.type || "image/png",
      size: file.size,
    };
  }

  public async uploadFile(
    file: File | Blob,
    category: string = "media",
    pathOrId?: string,
    onProgress?: (percent: number) => void,
    options?: { allowLocalFallback?: boolean }
  ): Promise<UploadResponse> {
    const endpoint = this.resolveEndpoint(category, pathOrId);
    const fileName = (file as File).name || `upload_${Date.now()}.${this.getFileExtension(file)}`;

    try {
      const formData = new FormData();
      formData.append("file", file, fileName);
      if (category) formData.append("category", category);
      if (pathOrId) formData.append("path", pathOrId);

      const response = await apiClient.post(
        endpoint,
        formData,
        {
          onUploadProgress: (progressEvent) => {
            if (progressEvent.total && onProgress) {
              const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
              onProgress(percent);
            }
          },
        }
      );

      let result: UploadResponse | undefined;
      const resData = response.data || response;
      if (resData && typeof resData === "object" && "data" in resData && (resData as any).data) {
        result = (resData as any).data as UploadResponse;
      } else if (resData && (resData as unknown as UploadResponse).url) {
        result = resData as unknown as UploadResponse;
      }

      if (!result || !result.url) {
        throw new Error("Invalid or empty response structure from upload API.");
      }

      return result;
    } catch (error: any) {
      if (options?.allowLocalFallback === false) {
        throw error;
      }
      console.warn(`[UploadService] API upload to "${endpoint}" failed, using encapsulated fallback:`, error?.message || error);
      return this.fallbackUpload(file, fileName, category, pathOrId, onProgress);
    }
  }

  public async uploadMultipleFiles(
    files: (File | Blob)[],
    category: string = "media"
  ): Promise<UploadResponse[]> {
    const uploadPromises = files.map((file) => this.uploadFile(file, category));
    return Promise.all(uploadPromises);
  }

  public async deleteFile(fileIdOrPath: string): Promise<void> {
    if (!fileIdOrPath || fileIdOrPath.startsWith("data:") || fileIdOrPath.startsWith("http")) {
      return;
    }
    try {
      await apiClient.delete(`/uploads/${encodeURIComponent(fileIdOrPath)}`);
    } catch (error: any) {
      console.warn(`[UploadService] API delete file "${fileIdOrPath}" failed or skipped:`, error?.message || error);
    }
  }

  public async getDownloadUrl(fileIdOrPath: string): Promise<string> {
    if (!fileIdOrPath) return "";
    if (fileIdOrPath.startsWith("http://") || fileIdOrPath.startsWith("https://") || fileIdOrPath.startsWith("data:")) {
      return fileIdOrPath;
    }
    return `${apiClient.defaults.baseURL}/uploads/${encodeURIComponent(fileIdOrPath)}`;
  }

  public async uploadMatchScreenshot(matchId: string, screenshotFile: File | Blob): Promise<string> {
    const path = `screenshots/matches/${matchId}/${Date.now()}_screenshot`;
    const res = await this.uploadFile(screenshotFile, "screenshot", path);
    return res.url;
  }

  public async uploadTeamLogo(teamId: string, logoFile: File | Blob): Promise<string> {
    const path = `logos/teams/${teamId}/${Date.now()}_logo`;
    const res = await this.uploadFile(logoFile, "media", path);
    return res.url;
  }

  public async uploadUserAvatar(
    userId: string,
    avatarFile: File | Blob,
    options?: { allowLocalFallback?: boolean }
  ): Promise<string> {
    const path = `avatars/users/${userId}/${Date.now()}_avatar`;
    const res = await this.uploadFile(avatarFile, "avatar", path, undefined, options);
    return res.url;
  }

  public async uploadTournamentBanner(tournamentId: string, bannerFile: File | Blob): Promise<string> {
    const path = `banners/tournaments/${tournamentId}/${Date.now()}_banner`;
    const res = await this.uploadFile(bannerFile, "media", path);
    return res.url;
  }

  public async uploadOrganizerBranding(userId: string, brandingFile: File | Blob): Promise<string> {
    const path = `branding/organizers/${userId}/${Date.now()}_branding`;
    const res = await this.uploadFile(brandingFile, "media", path);
    return res.url;
  }
}

export const uploadService = new UploadService();

/**
 * ResumableUpload controller wrapper around uploadService.
 * Maintains compatibility for progress tracking, cancellation, and retry.
 */
export class ResumableUpload {
  private path: string;
  private file: File | Blob;
  private isCancelled: boolean = false;
  private currentOptions?: ResumableUploadOptions;

  constructor(path: string, file: File | Blob) {
    this.path = path;
    this.file = file;
  }

  public async start(options: ResumableUploadOptions): Promise<void> {
    this.currentOptions = options;
    this.isCancelled = false;

    let category = "media";
    if (this.path.startsWith("screenshots/")) category = "screenshot";
    else if (this.path.startsWith("avatars/")) category = "avatar";
    else if (this.path.startsWith("evidence/")) category = "evidence";

    try {
      const res = await uploadService.uploadFile(
        this.file,
        category,
        this.path,
        (percent) => {
          if (!this.isCancelled && options.onProgress) {
            options.onProgress(percent);
          }
        }
      );

      if (this.isCancelled) {
        if (options.onError) {
          options.onError({ code: "storage/canceled", message: "Upload was canceled by user." });
        }
        return;
      }

      if (options.onSuccess) {
        options.onSuccess(res.url);
      }
    } catch (err: any) {
      if (this.isCancelled) {
        if (options.onError) {
          options.onError({ code: "storage/canceled", message: "Upload was canceled by user." });
        }
        return;
      }
      if (options.onError) {
        options.onError(err);
      }
    }
  }

  public cancel(): void {
    this.isCancelled = true;
  }

  public retry(): void {
    if (this.currentOptions) {
      this.start(this.currentOptions);
    }
  }
}

