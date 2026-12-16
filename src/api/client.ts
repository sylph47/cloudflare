/**
 * Primary Axios API Client Setup
 */

import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from "axios";
import { setupInterceptors, AUTH_TOKEN_KEY, REFRESH_TOKEN_KEY } from "./interceptors";
import { ApiResponse } from "./types";

const DEFAULT_BASE_URL = "https://bractrac.onrender.com/api/v1";

const getBaseUrl = (): string => {
  const env = (import.meta as unknown as { env?: Record<string, string> }).env;
  if (env && env.VITE_API_BASE_URL && env.VITE_API_BASE_URL.trim() !== "") {
    return env.VITE_API_BASE_URL.trim();
  }
  return DEFAULT_BASE_URL;
};

export const apiClient: AxiosInstance = axios.create({
  baseURL: getBaseUrl(),
  timeout: 60000,
  headers: {
    "Content-Type": "application/json",
    Accept: "application/json",
  },
});

// Setup interceptors for authentication tokens, error handling, and request IDs
setupInterceptors(apiClient);

// --- AUTH TOKEN HELPERS ---
export const setAuthTokens = (accessToken: string, refreshToken?: string): void => {
  if (typeof window !== "undefined") {
    localStorage.setItem(AUTH_TOKEN_KEY, accessToken);
    if (refreshToken) {
      localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    }
  }
};

export const getAuthToken = (): string | null => {
  if (typeof window !== "undefined") {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  }
  return null;
};

export const clearAuthTokens = (): void => {
  if (typeof window !== "undefined") {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
  }
};

// --- TYPED REQUEST HELPERS ---
export async function apiGet<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response: AxiosResponse<ApiResponse<T> | T> = await apiClient.get(url, config);
  if (typeof response.data === "object" && response.data !== null && "data" in response.data) {
    return (response.data as ApiResponse<T>).data;
  }
  return response.data as T;
}

export async function apiPost<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response: AxiosResponse<ApiResponse<T> | T> = await apiClient.post(url, data, config);
  if (typeof response.data === "object" && response.data !== null && "data" in response.data) {
    return (response.data as ApiResponse<T>).data;
  }
  return response.data as T;
}

export async function apiPut<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response: AxiosResponse<ApiResponse<T> | T> = await apiClient.put(url, data, config);
  if (typeof response.data === "object" && response.data !== null && "data" in response.data) {
    return (response.data as ApiResponse<T>).data;
  }
  return response.data as T;
}

export async function apiPatch<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
  const response: AxiosResponse<ApiResponse<T> | T> = await apiClient.patch(url, data, config);
  if (typeof response.data === "object" && response.data !== null && "data" in response.data) {
    return (response.data as ApiResponse<T>).data;
  }
  return response.data as T;
}

export async function apiDelete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const response: AxiosResponse<ApiResponse<T> | T> = await apiClient.delete(url, config);
  if (typeof response.data === "object" && response.data !== null && "data" in response.data) {
    return (response.data as ApiResponse<T>).data;
  }
  return response.data as T;
}
