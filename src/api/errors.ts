/**
 * Normalized API Error Classes and Utilities
 */

import { ApiErrorResponse } from "./types";

export class ApiError extends Error {
  public readonly statusCode: number;
  public readonly error: string;
  public readonly details?: Record<string, unknown>;
  public readonly errors?: unknown[];
  public readonly isNetworkError: boolean;
  public readonly isTimeout: boolean;
  public readonly rawError?: unknown;

  constructor(options: {
    message: string;
    statusCode?: number;
    error?: string;
    details?: Record<string, unknown>;
    errors?: unknown[];
    isNetworkError?: boolean;
    isTimeout?: boolean;
    rawError?: unknown;
  }) {
    super(options.message);
    this.name = "ApiError";
    this.statusCode = options.statusCode || 500;
    this.error = options.error || "Internal Server Error";
    this.details = options.details;
    this.errors = options.errors;
    this.isNetworkError = !!options.isNetworkError;
    this.isTimeout = !!options.isTimeout;
    this.rawError = options.rawError;

    // Restore prototype chain for instanceof checks
    Object.setPrototypeOf(this, ApiError.prototype);
  }

  public toJSON(): ApiErrorResponse {
    return {
      statusCode: this.statusCode,
      message: this.message,
      error: this.error,
      timestamp: new Date().toISOString(),
      details: this.details,
      errors: this.errors,
    };
  }
}

/**
 * Normalizes any error or response into a standard ApiError
 */
export function normalizeApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }

  if (typeof error === "object" && error !== null && "isAxiosError" in error) {
    const axiosError = error as {
      response?: {
        status?: number;
        data?: ApiErrorResponse | { message?: string | string[]; error?: string; errors?: unknown[] };
      };
      code?: string;
      message?: string;
    };

    if (
      axiosError.code === "ECONNABORTED" ||
      axiosError.code === "ETIMEDOUT" ||
      axiosError.message?.toLowerCase().includes("timeout")
    ) {
      return new ApiError({
        message: "Server is waking up. Please wait a few seconds and try again.",
        statusCode: 408,
        error: "Request Timeout",
        isTimeout: true,
        rawError: error,
      });
    }

    if (!axiosError.response) {
      return new ApiError({
        message: axiosError.message || "Network error. Unable to reach the server.",
        statusCode: 0,
        error: "Network Error",
        isNetworkError: true,
        rawError: error,
      });
    }

    const resData = axiosError.response.data as any;
    const rawMsg = resData?.message;
    const rawErrors = resData?.errors;
    let formattedMessage: string;

    if (Array.isArray(rawMsg)) {
      formattedMessage = rawMsg.join(", ");
    } else if (Array.isArray(rawErrors) && rawErrors.length > 0) {
      const detailedErrors = rawErrors
        .map((e: unknown) => (typeof e === "string" ? e : (e as any)?.message || JSON.stringify(e)))
        .filter(Boolean)
        .join(", ");
      formattedMessage = detailedErrors
        ? (rawMsg ? `${rawMsg}: ${detailedErrors}` : detailedErrors)
        : (rawMsg || axiosError.message || "An unexpected API error occurred.");
    } else {
      formattedMessage = (typeof rawMsg === "string" && rawMsg) || axiosError.message || "An unexpected API error occurred.";
    }

    return new ApiError({
      message: formattedMessage,
      statusCode: axiosError.response.status || 500,
      error: resData?.error || "API Error",
      details: typeof resData === "object" ? (resData as Record<string, unknown>) : undefined,
      errors: Array.isArray(rawErrors) ? rawErrors : undefined,
      rawError: error,
    });
  }

  if (error instanceof Error) {
    return new ApiError({
      message: error.message,
      statusCode: 500,
      error: error.name || "Error",
      rawError: error,
    });
  }

  return new ApiError({
    message: String(error) || "An unknown error occurred",
    statusCode: 500,
    error: "Unknown Error",
    rawError: error,
  });
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

export class NotImplementedError extends ApiError {
  constructor(serviceName: string, methodName: string) {
    super({
      message: `${serviceName}.${methodName}() is not yet implemented. Migration from Firebase to NestJS is in progress.`,
      statusCode: 501,
      error: "Not Implemented",
    });
    this.name = "NotImplementedError";
  }
}
