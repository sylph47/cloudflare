import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { getApps } from 'firebase-admin/app';
import { getStorage } from 'firebase-admin/storage';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';

export interface UploadedImageFile {
  buffer: Buffer;
  mimetype?: string;
  originalname?: string;
  size?: number;
}

export interface AvatarUploadResult {
  url: string;
  fileId: string;
  fileName: string;
  mimeType: string;
  size: number;
}

interface VerifiedImageFormat {
  ext: 'png' | 'jpg' | 'webp' | 'gif';
  mime: 'image/png' | 'image/jpeg' | 'image/webp' | 'image/gif';
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SAFE_AVATAR_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(png|jpg|webp|gif)$/i;

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private static readonly DEFAULT_MAX_AVATAR_BYTES = 5 * 1024 * 1024; // 5 MB

  constructor(@Optional() @Inject(ConfigService) private readonly configService?: ConfigService) {}

  private getEnv(key: string, fallback = ''): string {
    const fromConfig = this.configService?.get<string>(key);
    if (fromConfig !== undefined && fromConfig !== null && String(fromConfig).trim() !== '') {
      return String(fromConfig).trim();
    }
    const fromProcess = process.env[key];
    return fromProcess ? String(fromProcess).trim() : fallback;
  }

  getMaxAvatarBytes(): number {
    const raw =
      this.configService?.get<number>('app.uploads.maxAvatarBytes') ||
      parseInt(process.env.AVATAR_MAX_BYTES || '', 10);
    if (Number.isFinite(raw) && raw >= 1024) {
      return raw;
    }
    return UploadsService.DEFAULT_MAX_AVATAR_BYTES;
  }

  private getBackendPublicUrl(): string {
    const configured =
      this.getEnv('app.urls.backendPublicUrl') ||
      this.getEnv('BACKEND_PUBLIC_URL') ||
      this.getEnv('APP_URL');
    if (configured) {
      return configured.replace(/\/+$/, '');
    }
    const port = this.getEnv('PORT', '3000');
    return `http://localhost:${port}`;
  }

  private getLocalBaseDir(): string {
    const configured =
      this.getEnv('app.uploads.dir') || this.getEnv('UPLOADS_DIR');
    const resolved = configured
      ? path.resolve(configured)
      : path.resolve(process.cwd(), 'uploads');
    return resolved;
  }

  /**
   * Determines storage driver while refusing ephemeral local storage or missing
   * public base URLs in production deployments.
   */
  resolveStorageConfig(): {
    driver: 'firebase' | 'local';
    firebaseBucket?: string;
    localBaseDir?: string;
    publicBaseUrl?: string;
  } {
    const explicitDriver = (
      this.getEnv('app.uploads.driver') || this.getEnv('UPLOAD_STORAGE_DRIVER')
    ).toLowerCase();
    const firebaseBucket =
      this.getEnv('app.uploads.firebaseStorageBucket') ||
      this.getEnv('FIREBASE_STORAGE_BUCKET');
    const configuredDir =
      this.getEnv('app.uploads.dir') || this.getEnv('UPLOADS_DIR');
    const nodeEnv = this.getEnv('NODE_ENV', 'development').toLowerCase();
    const explicitBackendUrl =
      this.getEnv('app.urls.backendPublicUrl') ||
      this.getEnv('BACKEND_PUBLIC_URL') ||
      this.getEnv('APP_URL');

    if (explicitDriver === 'firebase' || (!explicitDriver && firebaseBucket)) {
      if (!firebaseBucket) {
        throw new ServiceUnavailableException(
          'Avatar upload storage is not configured: FIREBASE_STORAGE_BUCKET is required.',
        );
      }
      const hasFirebaseCreds = Boolean(
        this.getEnv('FIREBASE_PRIVATE_KEY') && this.getEnv('FIREBASE_CLIENT_EMAIL'),
      );
      if (nodeEnv === 'production' && !hasFirebaseCreds && explicitDriver !== 'firebase') {
        throw new ServiceUnavailableException(
          'Avatar upload storage requires Firebase Admin service account credentials in production.',
        );
      }
      if (getApps().length === 0) {
        throw new ServiceUnavailableException(
          'Firebase Admin SDK is not initialized for avatar storage.',
        );
      }
      return { driver: 'firebase', firebaseBucket };
    }

    if (explicitDriver === 'local' || configuredDir || nodeEnv !== 'production') {
      if (nodeEnv === 'production') {
        if (!configuredDir && explicitDriver !== 'local') {
          throw new ServiceUnavailableException(
            'Avatar upload storage is not configured on this server. Configure FIREBASE_STORAGE_BUCKET or mount persistent UPLOADS_DIR.',
          );
        }
        if (!explicitBackendUrl) {
          throw new ServiceUnavailableException(
            'BACKEND_PUBLIC_URL or APP_URL must be configured for production avatar delivery.',
          );
        }
      }
      return {
        driver: 'local',
        localBaseDir: this.getLocalBaseDir(),
        publicBaseUrl: this.getBackendPublicUrl(),
      };
    }

    throw new ServiceUnavailableException(
      'Avatar upload storage is not configured on this server. Configure FIREBASE_STORAGE_BUCKET or mount persistent UPLOADS_DIR with BACKEND_PUBLIC_URL.',
    );
  }

  /**
   * Validates image file buffer strictly via magic bytes and declared MIME type.
   * Rejects SVG/HTML/text/spoofed payloads and mismatched MIME declarations.
   */
  detectAndValidateImage(file?: UploadedImageFile): VerifiedImageFormat {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new BadRequestException('No image file uploaded.');
    }

    const maxBytes = this.getMaxAvatarBytes();
    if (file.buffer.length > maxBytes) {
      throw new BadRequestException(
        `Avatar image exceeds maximum allowed size of ${Math.round(maxBytes / (1024 * 1024))} MB.`,
      );
    }

    const buf = file.buffer;
    let detected: VerifiedImageFormat | null = null;

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      detected = { ext: 'png', mime: 'image/png' };
    }
    // JPEG: FF D8 FF
    else if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      detected = { ext: 'jpg', mime: 'image/jpeg' };
    }
    // WEBP: "RIFF".... "WEBP"
    else if (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      detected = { ext: 'webp', mime: 'image/webp' };
    }
    // GIF: GIF87a or GIF89a
    else if (buf.length >= 6) {
      const header = buf.subarray(0, 6).toString('ascii');
      if (header === 'GIF87a' || header === 'GIF89a') {
        detected = { ext: 'gif', mime: 'image/gif' };
      }
    }

    if (!detected) {
      throw new BadRequestException(
        'Unsupported or invalid image file. Only PNG, JPEG, WEBP, and GIF images are supported.',
      );
    }

    if (file.mimetype) {
      const normalizedMime = file.mimetype.split(';')[0].trim().toLowerCase();
      const canonicalDeclared =
        normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime;
      if (canonicalDeclared !== detected.mime) {
        throw new BadRequestException(
          'Uploaded file MIME type does not match its actual image content.',
        );
      }
    }

    return detected;
  }

  async uploadPlayerAvatar(
    userId: string,
    file?: UploadedImageFile,
  ): Promise<AvatarUploadResult> {
    if (!userId || !UUID_REGEX.test(userId)) {
      throw new BadRequestException('Invalid user identity for avatar upload.');
    }

    const storageConfig = this.resolveStorageConfig();
    const verified = this.detectAndValidateImage(file);
    const fileName = `${crypto.randomUUID()}.${verified.ext}`;
    const objectKey = `avatars/${userId}/${fileName}`;

    if (storageConfig.driver === 'firebase') {
      const bucketName = storageConfig.firebaseBucket!;
      const downloadToken = crypto.randomUUID();
      try {
        const bucket = getStorage().bucket(bucketName);
        const remoteFile = bucket.file(objectKey);
        await remoteFile.save(file!.buffer, {
          resumable: false,
          metadata: {
            contentType: verified.mime,
            cacheControl: 'public, max-age=31536000, immutable',
            metadata: {
              firebaseStorageDownloadTokens: downloadToken,
              uploadedByUserId: userId,
            },
          },
        });
        const hostedUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(
          bucketName,
        )}/o/${encodeURIComponent(objectKey)}?alt=media&token=${encodeURIComponent(
          downloadToken,
        )}`;
        return {
          url: hostedUrl,
          fileId: objectKey,
          fileName,
          mimeType: verified.mime,
          size: file!.buffer.length,
        };
      } catch (err: any) {
        this.logger.error(
          `Firebase Storage avatar upload failed for user ${userId}: ${err?.message || err}`,
        );
        throw new ServiceUnavailableException(
          'Unable to store avatar image in cloud storage right now.',
        );
      }
    }

    // Local / persistent disk storage strictly confined inside localBaseDir
    const baseDir = path.resolve(storageConfig.localBaseDir!);
    const avatarsRoot = path.resolve(baseDir, 'avatars');
    const userDir = path.resolve(avatarsRoot, userId);
    const targetPath = path.resolve(userDir, fileName);

    if (
      !userDir.startsWith(avatarsRoot + path.sep) ||
      !targetPath.startsWith(userDir + path.sep)
    ) {
      throw new BadRequestException('Unsafe upload path rejected.');
    }

    await fs.promises.mkdir(userDir, { recursive: true });
    await fs.promises.writeFile(targetPath, file!.buffer, { mode: 0o644 });

    const hostedUrl = `${storageConfig.publicBaseUrl}/api/v1/uploads/avatars/${encodeURIComponent(
      userId,
    )}/${encodeURIComponent(fileName)}`;

    return {
      url: hostedUrl,
      fileId: objectKey,
      fileName,
      mimeType: verified.mime,
      size: file!.buffer.length,
    };
  }

  async readLocalAvatar(
    userId: string,
    filename: string,
  ): Promise<{ buffer: Buffer; mimeType: string }> {
    if (!UUID_REGEX.test(userId) || !SAFE_AVATAR_FILENAME_REGEX.test(filename)) {
      throw new NotFoundException('Avatar image not found.');
    }

    const baseDir = this.getLocalBaseDir();
    const avatarsRoot = path.resolve(baseDir, 'avatars');
    const userDir = path.resolve(avatarsRoot, userId);
    const targetPath = path.resolve(userDir, filename);

    if (
      !userDir.startsWith(avatarsRoot + path.sep) ||
      !targetPath.startsWith(userDir + path.sep)
    ) {
      throw new NotFoundException('Avatar image not found.');
    }

    try {
      const buffer = await fs.promises.readFile(targetPath);
      const ext = filename.split('.').pop()?.toLowerCase() || 'png';
      return {
        buffer,
        mimeType: EXT_TO_MIME[ext] || 'application/octet-stream',
      };
    } catch {
      throw new NotFoundException('Avatar image not found.');
    }
  }
}
