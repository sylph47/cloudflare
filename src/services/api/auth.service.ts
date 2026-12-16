/**
 * NestJS Native Authentication Service (Single Canonical Identity System)
 */

import { API_ENDPOINTS } from "../../api/endpoints";
import { apiGet, apiPost, setAuthTokens, clearAuthTokens, getAuthToken } from "../../api/client";
import { AuthTokens } from "../../api/types";
import { UserProfile, UserRole } from "../../types";
import {
  clearAllDemoCaches,
  isShowcaseModeActive,
  isShowcasePath,
  getStoredShowcaseExperience,
} from "../../demo/showcaseManager";

export interface LoginDto {
  identifier?: string;
  email?: string;
  password?: string;
}

export interface RegisterDto {
  email: string;
  username: string;
  displayName?: string;
  password?: string;
  role?: UserRole;
  phone?: string;
}

export interface AuthResponseData {
  user: UserProfile;
  tokens: AuthTokens;
}

/**
 * Ensure the authenticated user has an OrganizerProfile on the backend.
 */
export async function ensureOrganizerProfile(user?: UserProfile | null): Promise<void> {
  if (user?.email?.trim().toLowerCase() === "abcd@gmail.com") return;
  if (user && user.role !== UserRole.ORGANIZER && user.role !== UserRole.DEVELOPER) return;
  const token = getAuthToken();
  if (!token) return;

  try {
    const profiles = await apiGet<{ player?: any; organizer?: any; official?: any }>(API_ENDPOINTS.PROFILES.ME);
    if (profiles && profiles.organizer) {
      return;
    }
  } catch {
    // If checking /profile/me fails, proceed to attempt provisioning
  }

  try {
    const orgName = user?.name || user?.email?.split("@")[0] || "Organizer";
    await apiPost(API_ENDPOINTS.PROFILES.ORGANIZER, {
      organizationName: orgName,
      organizationLogo: user?.avatarUrl || undefined,
      description: "Tournament Organizer",
    });
  } catch (err: any) {
    if (err?.statusCode !== 409 && err?.response?.status !== 409) {
      console.warn("[ensureOrganizerProfile] Organizer profile check/provisioning:", err?.message || err);
    }
  }
}

export interface IAuthService {
  login(credentials: LoginDto): Promise<AuthResponseData>;
  register(payload: RegisterDto): Promise<AuthResponseData>;
  logout(): Promise<void>;
  refreshToken(refreshTokenStr?: string): Promise<AuthTokens>;
  getCurrentUser(): Promise<UserProfile | null>;
  verifyOtp(email: string, otp: string, type?: string): Promise<boolean>;
  resendOtp(email: string, type?: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(email: string, otp: string, newPassword: string): Promise<void>;
  onAuthStateChanged(callback: (user: UserProfile | null) => void): () => void;
}

class AuthService implements IAuthService {
  private listeners: Set<(user: UserProfile | null) => void> = new Set();
  private currentUserCache: UserProfile | null = null;
  private isRestoringSession = false;
  private hasInitialized = false;

  constructor() {
    // Listen to window unauthorized events to auto-clear session
    if (typeof window !== "undefined") {
      window.addEventListener("bracktrac:unauthorized", () => {
        const inShowcase =
          isShowcaseModeActive(this.currentUserCache) ||
          isShowcasePath(window.location.pathname) ||
          Boolean(getStoredShowcaseExperience());
        if (inShowcase && !getAuthToken()) {
          return;
        }
        this.clearLocalSession();
      });
    }
  }

  private notifyListeners(user: UserProfile | null): void {
    this.currentUserCache = user;
    this.listeners.forEach((callback) => {
      try {
        callback(user);
      } catch (err) {
        console.error("[AuthService] Error in auth state listener:", err);
      }
    });
  }

  private clearLocalSession(): void {
    clearAuthTokens();
    const inShowcase =
      typeof window !== "undefined" &&
      (isShowcaseModeActive(this.currentUserCache) ||
        isShowcasePath(window.location.pathname) ||
        Boolean(getStoredShowcaseExperience()));
    if (!inShowcase) {
      clearAllDemoCaches();
    }
    this.currentUserCache = null;
    this.notifyListeners(null);
  }

  /**
   * Normalizes backend User entity into frontend UserProfile model
   */
  private normalizeBackendUser(rawUser: any): UserProfile {
    const email = rawUser?.email || "";
    const isDev = email.toLowerCase() === "kau@dev.gg" || rawUser?.role === "DEVELOPER" || rawUser?.role === "ADMIN";

    const isAbcd = email.trim().toLowerCase() === "abcd@gmail.com";

    const mappedRole: UserRole = isDev
      ? UserRole.DEVELOPER
      : isAbcd
      ? UserRole.PLAYER
      : rawUser?.role === "ORGANIZER"
      ? UserRole.ORGANIZER
      : rawUser?.role === "OFFICIAL"
      ? UserRole.OFFICIAL
      : UserRole.PLAYER;

    // CRITICAL: Canonical User ID is ALWAYS the PostgreSQL User.id UUID
    const canonicalId = rawUser?.id || "";
    const playerProfileId = rawUser?.playerProfileId || rawUser?.playerProfile?.id || rawUser?.player?.id;
    const organizerProfileId = isAbcd ? undefined : (rawUser?.organizerProfileId || rawUser?.organizerProfile?.id || rawUser?.organizer?.id);

    const platformRoles: string[] = [mappedRole];
    if (rawUser?.officialProfile || rawUser?.role === "OFFICIAL" || rawUser?.tournamentOfficials?.length > 0) {
      if (!platformRoles.includes("OFFICIAL")) platformRoles.push("OFFICIAL");
    }

    return {
      id: canonicalId,
      playerProfileId,
      organizerProfileId,
      name: rawUser?.displayName || email.split("@")[0] || "User",
      email: email,
      avatarUrl: rawUser?.photoUrl || rawUser?.playerProfile?.avatar || rawUser?.avatar || undefined,
      role: mappedRole,
      platformRoles: platformRoles as any,
      wins: rawUser?.wins ?? 0,
      losses: rawUser?.losses ?? 0,
      tournamentsPlayedCount: rawUser?.tournamentsPlayedCount ?? 0,
      isMigrated: true,
      username: rawUser?.username || rawUser?.displayName || email.split("@")[0],
      mobileNumber: rawUser?.phoneNumber || undefined,
      bcid: rawUser?.bcid,
    };
  }

  /**
   * Authenticate user via native NestJS login (POST /api/v1/auth/login)
   */
  async login(credentials: LoginDto): Promise<AuthResponseData> {
    const rawIdentifier = credentials.identifier || credentials.email || "";
    const identifier = rawIdentifier.trim();
    const password = credentials.password || "";

    if (!identifier || !password) {
      throw new Error("Email or username and password are required.");
    }

    const res = await apiPost<any>(API_ENDPOINTS.AUTH.LOGIN, {
      identifier,
      password,
    });

    const token = res?.accessToken || res?.tokens?.accessToken;
    const refreshToken = res?.refreshToken || res?.tokens?.refreshToken;

    if (!token || !res?.user) {
      throw new Error(res?.message || "Invalid authentication response received from server.");
    }

    setAuthTokens(token, refreshToken);
    clearAllDemoCaches();

    const user = this.normalizeBackendUser(res.user);

    if (user.role === UserRole.ORGANIZER) {
      ensureOrganizerProfile(user).catch(() => {});
    }

    this.notifyListeners(user);
    return { user, tokens: { accessToken: token, refreshToken } };
  }

  /**
   * Register new user via native NestJS registration (POST /api/v1/auth/register)
   */
  async register(payload: RegisterDto): Promise<AuthResponseData> {
    const email = payload.email.trim().toLowerCase();
    const password = payload.password || "Password123!";
    const displayName = payload.displayName !== undefined ? payload.displayName.trim() : "";
    const roleString = payload.role === UserRole.ORGANIZER ? "ORGANIZER" : "PLAYER";
    const normalizedUsername = payload.username.trim().toLowerCase();

    const registerBody: Record<string, any> = {
      username: normalizedUsername,
      displayName,
      email,
      password,
      role: roleString,
    };
    if (payload.phone) {
      registerBody.phoneNumber = payload.phone;
    }

    const registerRes = await apiPost<any>(API_ENDPOINTS.AUTH.REGISTER, registerBody);

    // If register returns accessToken directly, use it; otherwise log in to obtain JWT
    let token = registerRes?.accessToken || registerRes?.tokens?.accessToken;
    let rawUser = registerRes?.user;

    if (!token) {
      const loginRes = await apiPost<any>(API_ENDPOINTS.AUTH.LOGIN, {
        email,
        password,
      });
      token = loginRes?.accessToken || loginRes?.tokens?.accessToken;
      rawUser = loginRes?.user || rawUser;
    }

    if (!token || !rawUser) {
      throw new Error("Registration succeeded, but could not establish an authenticated session.");
    }

    setAuthTokens(token);
    clearAllDemoCaches();

    const user = this.normalizeBackendUser(rawUser);

    if (user.role === UserRole.ORGANIZER) {
      await ensureOrganizerProfile(user).catch(() => {});
    }

    this.notifyListeners(user);
    return { user, tokens: { accessToken: token } };
  }

  /**
   * Verify OTP passcode for account or registration
   */
  async verifyOtp(email: string, otp: string, type: string = "REGISTRATION"): Promise<boolean> {
    try {
      const response = await apiPost<any>(API_ENDPOINTS.AUTH.VERIFY_OTP, {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        type,
      });

      if (response && (response.accessToken || response.valid === true || response.message?.includes("successful"))) {
        if (response.accessToken) {
          setAuthTokens(response.accessToken);
        }
        if (response.user) {
          const user = this.normalizeBackendUser(response.user);
          this.notifyListeners(user);
        }
        return true;
      }
      return false;
    } catch (error) {
      console.warn("[AuthService] OTP verification endpoint error:", error);
      throw error;
    }
  }

  /**
   * Resend OTP passcode
   */
  async resendOtp(email: string, type: string = "REGISTRATION"): Promise<void> {
    await apiPost(API_ENDPOINTS.AUTH.RESEND_OTP, {
      email: email.trim().toLowerCase(),
      type,
    });
  }

  /**
   * Refresh native access token
   */
  async refreshToken(): Promise<AuthTokens> {
    const token = getAuthToken();
    if (token) {
      return { accessToken: token };
    }
    throw new Error("No active session token available.");
  }

  /**
   * Fetch current authenticated user profile via GET /api/v1/auth/me
   */
  async getCurrentUser(): Promise<UserProfile | null> {
    const token = getAuthToken();
    if (!token) {
      this.currentUserCache = null;
      return null;
    }

    try {
      const rawUser = await apiGet<any>(API_ENDPOINTS.AUTH.ME);
      if (rawUser && rawUser.id) {
        const user = this.normalizeBackendUser(rawUser);
        if (!user.playerProfileId || !user.organizerProfileId || !user.avatarUrl) {
          try {
            const profiles = await apiGet<{ player?: any; organizer?: any }>(API_ENDPOINTS.PROFILES.ME);
            if (profiles?.player?.id && !user.playerProfileId) {
              user.playerProfileId = profiles.player.id;
            }
            if (profiles?.player?.avatar && !user.avatarUrl) {
              user.avatarUrl = profiles.player.avatar;
            }
            if (profiles?.organizer?.id && !user.organizerProfileId) {
              user.organizerProfileId = profiles.organizer.id;
            }
          } catch {
            // non-blocking profile retrieval
          }
        }
        this.currentUserCache = user;
        return user;
      }
      this.clearLocalSession();
      return null;
    } catch (error: any) {
      if (error?.statusCode === 401 || error?.response?.status === 401) {
        this.clearLocalSession();
      }
      return null;
    }
  }

  /**
   * Request password reset OTP via native backend (POST /api/v1/auth/forgot-password)
   */
  async requestPasswordReset(email: string): Promise<void> {
    await apiPost(API_ENDPOINTS.AUTH.FORGOT_PASSWORD, {
      email: email.trim().toLowerCase(),
    });
  }

  /**
   * Reset account password using OTP via native backend (POST /api/v1/auth/reset-password)
   */
  async resetPassword(email: string, otp: string, newPassword: string): Promise<void> {
    await apiPost(API_ENDPOINTS.AUTH.RESET_PASSWORD, {
      email: email.trim().toLowerCase(),
      otp: otp.trim(),
      newPassword,
    });
  }

  /**
   * Logout user from NestJS, clearing native token and session
   */
  async logout(): Promise<void> {
    // 1. Immediately clear local session and auth tokens without delay
    this.clearLocalSession();

    // 2. Fire optional backend logout notification non-blockingly (if supported)
    apiPost(API_ENDPOINTS.AUTH.LOGOUT).catch(() => {});
  }

  /**
   * Universal auth state listener for React context / App.tsx
   */
  onAuthStateChanged(callback: (user: UserProfile | null) => void): () => void {
    this.listeners.add(callback);

    // If we already have cached session, emit immediately
    if (this.currentUserCache) {
      callback(this.currentUserCache);
    } else if (!this.isRestoringSession) {
      // Check stored native token and restore session via GET /auth/me
      const token = getAuthToken();
      if (!token) {
        callback(null);
      } else {
        this.isRestoringSession = true;
        this.getCurrentUser()
          .then((user) => {
            this.notifyListeners(user);
          })
          .catch(() => {
            this.clearLocalSession();
          })
          .finally(() => {
            this.isRestoringSession = false;
            this.hasInitialized = true;
          });
      }
    }

    return () => {
      this.listeners.delete(callback);
    };
  }
}

export const authService = new AuthService();
