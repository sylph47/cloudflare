/**
 * Reusable API Helper Utilities
 */

import { ApiError, normalizeApiError } from "./errors";
import { PaginationQueryParams } from "./types";

/**
 * Serializes query parameters into a clean URL query string
 */
export function buildQueryParams(params?: PaginationQueryParams | Record<string, unknown>): string {
  if (!params) return "";

  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") {
      if (typeof value === "object") {
        searchParams.append(key, JSON.stringify(value));
      } else {
        searchParams.append(key, String(value));
      }
    }
  });

  const queryString = searchParams.toString();
  return queryString ? `?${queryString}` : "";
}

/**
 * Safely executes an API request with standardized error handling
 */
export async function handleApiRequest<T>(requestFn: () => Promise<T>): Promise<T> {
  try {
    return await requestFn();
  } catch (error) {
    throw normalizeApiError(error);
  }
}

/**
 * Creates FormData for file uploads with extra text fields
 */
export function createFormData(
  fields: Record<string, unknown>,
  files?: Array<{ fieldName: string; file: File }>
): FormData {
  const formData = new FormData();

  Object.entries(fields).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      if (typeof value === "object" && !(value instanceof Blob)) {
        formData.append(key, JSON.stringify(value));
      } else {
        formData.append(key, String(value));
      }
    }
  });

  if (files && files.length > 0) {
    files.forEach(({ fieldName, file }) => {
      formData.append(fieldName, file, file.name);
    });
  }

  return formData;
}

/**
 * Formats dates safely for API payloads
 */
export function formatDateForApi(date: Date | string | number): string {
  if (date instanceof Date) {
    return date.toISOString();
  }
  return new Date(date).toISOString();
}
