/**
 * Axios Request and Response Interceptors (Native NestJS JWT)
 */

import { AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { normalizeApiError } from "./errors";

export const AUTH_TOKEN_KEY = "bracktrac_access_token";
export const REFRESH_TOKEN_KEY = "bracktrac_refresh_token";

/**
 * Attaches native JWT authorization header and error handling interceptors to Axios instance
 */
export function setupInterceptors(axiosInstance: AxiosInstance): void {
  // --- REQUEST INTERCEPTOR ---
  axiosInstance.interceptors.request.use(
    (config: InternalAxiosRequestConfig) => {
      // 1. Native JWT Authorization header attachment
      const token = typeof window !== "undefined" ? localStorage.getItem(AUTH_TOKEN_KEY) : null;
      if (token && config.headers && !config.headers.Authorization) {
        config.headers.Authorization = `Bearer ${token}`;
      }

      // 2. Correlation / Request ID for tracing
      if (config.headers) {
        config.headers["X-Request-ID"] = `req_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
        config.headers["X-Client-Version"] = "1.0.0-bracktrac";
        if (typeof FormData !== "undefined" && config.data instanceof FormData) {
          if (typeof (config.headers as any).delete === "function") {
            (config.headers as any).delete("Content-Type");
          } else {
            delete (config.headers as any)["Content-Type"];
          }
        }
      }

      return config;
    },
    (error) => {
      return Promise.reject(normalizeApiError(error));
    }
  );

  // --- RESPONSE INTERCEPTOR ---
  axiosInstance.interceptors.response.use(
    (response: AxiosResponse) => response,
    async (error) => {
      const originalRequest = error.config;
      const normalized = normalizeApiError(error);

      // Handle 401 Unauthorized globally for expired/invalid tokens
      const isAuthEndpoint = originalRequest?.url?.includes("/auth/login") || originalRequest?.url?.includes("/auth/register");

      if (normalized.statusCode === 401 && !isAuthEndpoint) {
        if (typeof window !== "undefined") {
          localStorage.removeItem(AUTH_TOKEN_KEY);
          localStorage.removeItem(REFRESH_TOKEN_KEY);
          window.dispatchEvent(new CustomEvent("bracktrac:unauthorized", { detail: normalized }));
        }
      }

      return Promise.reject(normalized);
    }
  );
}

