/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * Validates file type and size.
 * Max size defaults to 5MB (5 * 1024 * 1024 bytes).
 */
export function validateImageFile(file: File, maxSizeBytes: number = 5 * 1024 * 1024): { valid: boolean; error?: string } {
  const allowedTypes = ["image/jpeg", "image/png", "image/gif", "image/webp", "image/svg+xml"];
  if (!allowedTypes.includes(file.type)) {
    return {
      valid: false,
      error: `Invalid file type: ${file.type || "unknown"}. Only JPEG, PNG, GIF, WEBP, and SVG are supported.`
    };
  }
  if (file.size > maxSizeBytes) {
    return {
      valid: false,
      error: `File is too large: ${(file.size / (1024 * 1024)).toFixed(2)}MB. Maximum size is ${(maxSizeBytes / (1024 * 1024)).toFixed(0)}MB.`
    };
  }
  return { valid: true };
}

/**
 * Compresses an image blob/file client-side using Canvas API, preserving aspect ratio.
 */
export async function compressImage(
  file: File,
  maxWidth: number = 1200,
  maxHeight: number = 1200,
  quality: number = 0.8
): Promise<Blob> {
  // If it's SVG or GIF, don't attempt canvas compression as it would lose animation/vector properties
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions preserving aspect ratio
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file); // Fallback to original if canvas context cannot be initialized
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              resolve(file);
            }
          },
          file.type || "image/jpeg",
          quality
        );
      };
      img.onerror = () => {
        reject(new Error("Failed to load image onto canvas. The file might be corrupted."));
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}

/**
 * Generates a high-quality thumbnail (e.g. 150x150 square or aspect-preserving) for avatars or logos.
 */
export async function generateThumbnail(
  file: File,
  size: number = 150,
  forceSquare: boolean = true
): Promise<Blob> {
  if (file.type === "image/gif" || file.type === "image/svg+xml") {
    return file;
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }

        if (forceSquare) {
          // Center-crop thumbnail
          const minSize = Math.min(width, height);
          const offsetX = (width - minSize) / 2;
          const offsetY = (height - minSize) / 2;
          ctx.drawImage(
            img,
            offsetX,
            offsetY,
            minSize,
            minSize,
            0,
            0,
            size,
            size
          );
        } else {
          // Aspect-ratio-preserving fit
          const ratio = Math.min(size / width, size / height);
          const newWidth = width * ratio;
          const newHeight = height * ratio;
          canvas.width = newWidth;
          canvas.height = newHeight;
          ctx.drawImage(img, 0, 0, newWidth, newHeight);
        }

        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              resolve(file);
            }
          },
          "image/jpeg",
          0.85
        );
      };
      img.onerror = () => {
        reject(new Error("Failed to load image for thumbnail generation."));
      };
      img.src = e.target?.result as string;
    };
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.readAsDataURL(file);
  });
}
