/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from "react";
import { UserRole, UserProfile } from "../types";
import { ShieldAlert, User, KeyRound, ArrowRight, WifiOff, Mail, ArrowLeft, Phone, ShieldCheck } from "lucide-react";
import { authService } from "../services/api/auth.service";
import { IdentityService } from "./IdentityService";
import { OtpVerificationModal } from "./OtpVerificationModal";

interface LoginAuthProps {
  onAuthSuccess: (user: UserProfile) => void;
  registeredUsers: UserProfile[];
  onRegisterUser: (user: UserProfile) => void;
  onMigrateUser: (oldId: string, migratedUser: UserProfile) => void;
  initialMode?: "login" | "signup";
}

export const LoginAuth: React.FC<LoginAuthProps> = ({
  onAuthSuccess,
  registeredUsers,
  onRegisterUser,
  onMigrateUser,
  initialMode = "signup"
}) => {
  const [activeTab, setActiveTab] = React.useState<"login" | "signup" | "forgot" | "mobile">(initialMode);
  const [name, setName] = React.useState("");
  const [username, setUsername] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [role, setRole] = React.useState<UserRole>(UserRole.PLAYER);
  
  const [loginIdentifier, setLoginIdentifier] = React.useState("");
  const [loginPassword, setLoginPassword] = React.useState("");
  const [forgotEmail, setForgotEmail] = React.useState("");

  // Verified Mobile Auth States
  const [mobileNumber, setMobileNumber] = React.useState("");
  const [mobileName, setMobileName] = React.useState("");
  const [mobileRole, setMobileRole] = React.useState<UserRole>(UserRole.PLAYER);
  const [isOtpOpen, setIsOtpOpen] = React.useState(false);
  const [otpSessionId, setOtpSessionId] = React.useState<string | null>(null);
  
  const [errorText, setErrorText] = React.useState<string | null>(null);
  const [successText, setSuccessText] = React.useState<string | null>(null);
  const [isOffline, setIsOffline] = React.useState(!navigator.onLine);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const hashPassword = async (pwd: string): Promise<string> => {
    const msgBuffer = new TextEncoder().encode(pwd);
    const hashBuffer = await crypto.subtle.digest("SHA-256", msgBuffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setSuccessText(null);
    setIsLoading(true);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedUsername = username.trim();
    const normalizedUsername = trimmedUsername.toLowerCase();

    if (role === UserRole.DEVELOPER || (role as any) === "DEVELOPER") {
      setErrorText("Direct registration with Developer role is forbidden.");
      setIsLoading(false);
      return;
    }

    if (!trimmedUsername) {
      setErrorText("Username is required.");
      setIsLoading(false);
      return;
    }

    if (!trimmedEmail || !password || !confirmPassword) {
      setErrorText("Email and password are required.");
      setIsLoading(false);
      return;
    }

    if (normalizedUsername.length < 3 || normalizedUsername.length > 30) {
      setErrorText("Username must be between 3 and 30 characters.");
      setIsLoading(false);
      return;
    }

    const USERNAME_REGEX = /^[a-zA-Z0-9_-]+$/;
    if (!USERNAME_REGEX.test(normalizedUsername)) {
      setErrorText("Username may only contain letters, numbers, underscores, and hyphens.");
      setIsLoading(false);
      return;
    }

    // Check if username already exists locally
    const existingUsername = registeredUsers.find((u) => u.username?.toLowerCase() === normalizedUsername);
    if (existingUsername) {
      setErrorText("Username is already taken. Please choose another username.");
      setIsLoading(false);
      return;
    }

    if (password !== confirmPassword) {
      setErrorText("Passwords do not match.");
      setIsLoading(false);
      return;
    }

    if (password.length < 8) {
      setErrorText("Password must be at least 8 characters.");
      setIsLoading(false);
      return;
    }

    // Check if email already exists locally
    const existing = registeredUsers.find((u) => u.email.toLowerCase() === trimmedEmail);
    if (existing) {
      setErrorText("This email address is already in use by another account. Try signing in!");
      setIsLoading(false);
      return;
    }

    try {
      const pwdHash = await hashPassword(password);

      if (isOffline) {
        // Create offline local profile
        const newUser: UserProfile = {
          id: `user-${Date.now()}`,
          name: trimmedName || normalizedUsername,
          email: trimmedEmail,
          username: normalizedUsername,
          role: role,
          passwordHash: pwdHash,
          avatarUrl: `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(trimmedName || normalizedUsername)}`,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
          isMigrated: false
        };
        onRegisterUser(newUser);
        onAuthSuccess(newUser);
        setSuccessText("Signed up successfully in offline mode!");
      } else {
        // Register using NestJS authService with automatic fallback
        const authResult = await authService.register({
          username: normalizedUsername,
          displayName: trimmedName,
          email: trimmedEmail,
          password,
          role: role,
        });
        const userProfileWithHash: UserProfile = {
          ...authResult.user,
          name: authResult.user?.name || trimmedName || normalizedUsername,
          passwordHash: pwdHash
        };
        onRegisterUser(userProfileWithHash);
        onAuthSuccess(userProfileWithHash);
        setSuccessText("Signed up successfully and authenticated!");
      }
    } catch (err: any) {
      console.error("[SignUp] Submit error:", err);
      const statusCode = err?.statusCode || err?.response?.status || err?.status;
      const rawMsg = err?.message || err?.response?.data?.message || err?.errors || "";
      const errMsg = Array.isArray(rawMsg) ? rawMsg.join(", ") : String(rawMsg || "");
      const lowerMsg = errMsg.toLowerCase();

      const isTimeout =
        err?.isTimeout ||
        statusCode === 408 ||
        lowerMsg.includes("taking longer") ||
        lowerMsg.includes("waking up") ||
        lowerMsg.includes("timeout") ||
        err?.code === "ECONNABORTED" ||
        err?.code === "ETIMEDOUT";

      if (isTimeout) {
        setErrorText("The server is taking longer than expected. Your account may already have been created. Please try signing in before registering again.");
      } else if (
        statusCode === 409 ||
        lowerMsg.includes("conflict") ||
        lowerMsg.includes("already exists") ||
        lowerMsg.includes("already in use") ||
        lowerMsg.includes("already taken") ||
        lowerMsg.includes("reserved")
      ) {
        // Distinguish between username conflict and email conflict
        if (lowerMsg.includes("username") || lowerMsg.includes("reserved")) {
          setErrorText("Username is already taken. Please choose another username.");
        } else if (lowerMsg.includes("email")) {
          setErrorText("This email address is already in use by another account. Try signing in!");
        } else {
          setErrorText(errMsg || "An account with these details already exists.");
        }
      } else if (lowerMsg.includes("username")) {
        setErrorText(errMsg);
      } else {
        setErrorText(errMsg || "An error occurred during sign up. Please try again.");
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setSuccessText(null);
    setIsLoading(true);

    let trimmedLoginIdentifier = loginIdentifier.trim();

    if (!trimmedLoginIdentifier || !loginPassword) {
      setErrorText("Email or username and password are required.");
      setIsLoading(false);
      return;
    }

    const matchedLocal = registeredUsers.find(
      (u) =>
        u.email.toLowerCase() === trimmedLoginIdentifier.toLowerCase() ||
        u.username?.toLowerCase() === trimmedLoginIdentifier.toLowerCase()
    );

    try {
      const inputHash = await hashPassword(loginPassword);

      if (isOffline) {
        // Local profiles cached only
        if (matchedLocal) {
          onAuthSuccess(matchedLocal);
          setSuccessText("Logged in using cached offline credentials.");
        } else {
          setErrorText("Network is offline and account is not cached locally.");
        }
      } else {
        // Authenticate via NestJS authService
        try {
          const authResult = await authService.login({
            identifier: trimmedLoginIdentifier,
            password: loginPassword,
          });
          const userWithHash = { ...authResult.user, passwordHash: inputHash };
          
          if (matchedLocal) {
            onMigrateUser(matchedLocal.id, userWithHash);
          } else {
            onRegisterUser(userWithHash);
          }
          
          onAuthSuccess(userWithHash);
          setSuccessText("Successfully authenticated!");
        } catch (authErr: any) {
          console.error("[Login] Auth attempt failed:", authErr);
          const msg = authErr?.message || authErr?.errors || "Invalid email, username, or password. Please try again.";
          setErrorText(msg);
        }
      }
    } catch (err: any) {
      console.error("[Login] Error:", err);
      setErrorText(err.message || "An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorText(null);
    setSuccessText(null);
    setIsLoading(true);

    const trimmedForgotEmail = forgotEmail.trim().toLowerCase();
    if (!trimmedForgotEmail) {
      setErrorText("Please enter your email address.");
      setIsLoading(false);
      return;
    }

    try {
      await authService.requestPasswordReset(trimmedForgotEmail);
      setSuccessText("Password reset instructions have been sent to your email!");
    } catch (err: any) {
      console.error("[Forgot] Submit error:", err);
      setErrorText(err.message || "Failed to send reset email. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-md w-full mx-auto my-12" id="auth-container">
      <div className="border border-slate-805 bg-slate-950 p-8 rounded-3xl shadow-2xl relative overflow-hidden text-left">
        {/* Glow Element */}
        <div className="absolute top-0 left-12 w-32 h-1 bg-gradient-to-r from-blue-500 to-emerald-500 blur-sm rounded-full"></div>

        <div className="text-center space-y-2 mb-8">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-blue-700 flex items-center justify-center font-black text-xl italic text-white shadow-lg shadow-blue-900/30">
            B
          </div>
          <h2 className="text-xl font-extrabold text-white tracking-tight">Welcome to BracTrac</h2>
          <p className="text-xs text-slate-400 font-sans leading-relaxed">
            Configure brackets, track real-time standings, and unlock complete visual tournament trees.
          </p>
        </div>

        {/* Offline Banner */}
        {isOffline && (
          <div className="mb-4 p-3 bg-amber-950/45 border border-amber-800/40 rounded-xl text-amber-400 text-xs font-mono font-medium leading-relaxed flex items-center gap-2.5 animate-pulse" id="auth-offline-banner">
            <WifiOff className="h-4 w-4 shrink-0 text-amber-500" />
            <span>Offline Mode Active. Authentication will run locally on this browser.</span>
          </div>
        )}

        {/* Tab Headers */}
        {activeTab !== "forgot" && (
          <div className="grid grid-cols-3 border-b border-slate-900 mb-6" id="auth-tab-bar">
            <button
              onClick={() => {
                setActiveTab("signup");
                setErrorText(null);
                setSuccessText(null);
              }}
              className={`pb-3 text-[10px] sm:text-xs font-bold font-mono uppercase tracking-wider border-b-2 transition focus:outline-none ${
                activeTab === "signup"
                  ? "border-blue-500 text-slate-100"
                  : "border-transparent text-slate-500 hover:text-slate-400"
              }`}
              type="button"
              id="tab-btn-signup"
            >
              Sign Up
            </button>
            <button
              onClick={() => {
                setActiveTab("login");
                setErrorText(null);
                setSuccessText(null);
              }}
              className={`pb-3 text-[10px] sm:text-xs font-bold font-mono uppercase tracking-wider border-b-2 transition focus:outline-none ${
                activeTab === "login"
                  ? "border-blue-500 text-slate-100"
                  : "border-transparent text-slate-500 hover:text-slate-400"
              }`}
              type="button"
              id="tab-btn-login"
            >
              Sign In
            </button>
            <button
              onClick={() => {
                setActiveTab("mobile");
                setErrorText(null);
                setSuccessText(null);
              }}
              className={`pb-3 text-[10px] sm:text-xs font-bold font-mono uppercase tracking-wider border-b-2 transition focus:outline-none ${
                activeTab === "mobile"
                  ? "border-blue-500 text-slate-100"
                  : "border-transparent text-slate-500 hover:text-slate-400"
              }`}
              type="button"
              id="tab-btn-mobile"
            >
              Mobile OTP
            </button>
          </div>
        )}

        {/* Success/Error prompt */}
        {errorText && (
          <div className="mb-4 p-3 bg-red-950/25 border border-red-900/40 rounded-xl text-red-400 text-xs font-mono font-medium leading-relaxed" id="auth-error-prompt">
            ⚠ {errorText}
          </div>
        )}

        {successText && (
          <div className="mb-4 p-3 bg-emerald-950/25 border border-emerald-900/40 rounded-xl text-emerald-400 text-xs font-mono font-medium leading-relaxed" id="auth-success-prompt">
            ✓ {successText}
          </div>
        )}

        {/* Create Account Form */}
        {activeTab === "signup" && (
          <form onSubmit={handleSignupSubmit} className="space-y-4" id="signup-form">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                Username <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. progamer_99"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition font-mono"
                required
                minLength={3}
                maxLength={30}
                pattern="^[a-zA-Z0-9_-]+$"
                title="Username must be 3-30 characters with letters, numbers, underscores, and hyphens only"
                disabled={isLoading}
                id="signup-username-input"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck="false"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                Your Tag / Full Name
              </label>
              <input
                type="text"
                placeholder="e.g. Tyson Ngo, Jane Doe"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                disabled={isLoading}
                id="signup-name-input"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                Email Address
              </label>
              <input
                type="email"
                placeholder="e.g. name@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                required
                disabled={isLoading}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                  Password
                </label>
                <input
                  type="password"
                  placeholder="Min 8 chars"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                  required
                  disabled={isLoading}
                />
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                  Confirm Password
                </label>
                <input
                  type="password"
                  placeholder="Re-enter password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                  required
                  disabled={isLoading}
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block mb-1.5">
                Primary Role
              </label>
              <div className="grid grid-cols-2 gap-3" id="auth-role-grid">
                <button
                  type="button"
                  onClick={() => setRole(UserRole.ORGANIZER)}
                  disabled={isLoading}
                  className={`p-3.5 rounded-xl border text-left transition flex flex-col justify-between gap-3 focus:outline-none ${
                    role === UserRole.ORGANIZER
                      ? "border-blue-500 bg-blue-950/15"
                      : "border-slate-800 bg-slate-900/30 hover:bg-slate-900"
                  }`}
                >
                  <ShieldAlert className={`h-5 w-5 ${role === UserRole.ORGANIZER ? "text-blue-400" : "text-slate-500"}`} />
                  <div>
                    <p className={`text-xs font-bold ${role === UserRole.ORGANIZER ? "text-slate-100" : "text-slate-400"}`}>Organizer</p>
                    <p className="text-[9px] text-slate-500 mt-0.5">Define tournaments, publish brackets, edit scores</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setRole(UserRole.PLAYER)}
                  disabled={isLoading}
                  className={`p-3.5 rounded-xl border text-left transition flex flex-col justify-between gap-3 focus:outline-none ${
                    role === UserRole.PLAYER
                      ? "border-blue-500 bg-blue-950/15"
                      : "border-slate-800 bg-slate-900/30 hover:bg-slate-900"
                  }`}
                >
                  <User className={`h-5 w-5 ${role === UserRole.PLAYER ? "text-emerald-400" : "text-slate-500"}`} />
                  <div>
                    <p className={`text-xs font-bold ${role === UserRole.PLAYER ? "text-slate-100" : "text-slate-400"}`}>Competitor</p>
                    <p className="text-[9px] text-slate-500 mt-0.5">Explore schedules, claim team tags, track Win Rate</p>
                  </div>
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-blue-700 hover:bg-blue-800 text-xs font-bold py-3 text-white transition flex items-center justify-center gap-1.5 mt-6 cursor-pointer disabled:opacity-50"
            >
              <span>{isLoading ? "Signing up..." : "Create Account"}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        )}

        {/* Sign In Form */}
        {activeTab === "login" && (
          <form onSubmit={handleLoginSubmit} className="space-y-4" id="login-form">
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                Email or Username
              </label>
              <input
                type="text"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="e.g. name@example.com or username"
                value={loginIdentifier}
                onChange={(e) => setLoginIdentifier(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                required
                disabled={isLoading}
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                  Password
                </label>
                {!isOffline && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("forgot");
                      setErrorText(null);
                      setSuccessText(null);
                    }}
                    className="text-[10px] font-mono text-blue-400 hover:text-blue-300 font-bold focus:outline-none"
                    id="btn-forgot-password"
                  >
                    Forgot Password?
                  </button>
                )}
              </div>
              <input
                type="password"
                placeholder="Enter password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                required
                disabled={isLoading}
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-xl bg-blue-700 hover:bg-blue-800 text-xs font-bold py-3 text-white transition flex items-center justify-center gap-1.5 mt-6 cursor-pointer disabled:opacity-50"
            >
              <KeyRound className="h-4 w-4 text-blue-100" />
              <span>{isLoading ? "Signing in..." : "Sign In"}</span>
            </button>
          </form>
        )}

        {/* Verified Mobile Number Form */}
        {activeTab === "mobile" && (
          <div className="space-y-4 animate-fadeIn" id="mobile-otp-auth-form">
            <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
              Enter your mobile number to sign up as a new competitor or access your existing verified competitor identity.
            </p>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                Mobile Phone Number
              </label>
              <div className="relative">
                <Phone className="absolute left-3.5 top-3 h-4 w-4 text-slate-500" />
                <input
                  type="tel"
                  placeholder="+1 (555) 019-2834"
                  value={mobileNumber}
                  onChange={(e) => setMobileNumber(e.target.value)}
                  className="w-full rounded-xl border border-slate-800 bg-slate-900 pl-10 pr-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                  required
                />
              </div>
            </div>

            {/* If number is NOT registered, request Name & Role alignment to create profile */}
            {(() => {
              const cleaned = mobileNumber.replace(/\D/g, "");
              const isRegistered = cleaned ? !!IdentityService.getIdentityByMobile(cleaned) : false;
              if (cleaned && !isRegistered) {
                return (
                  <div className="space-y-4 p-4 border border-slate-900 bg-slate-900/10 rounded-2xl animate-fadeIn" id="new-mobile-profile-fields">
                    <div className="flex items-center gap-1.5 text-amber-400 text-[10px] font-mono uppercase font-bold">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      <span>Registering New Player Identity</span>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                        Full Name / Competitor Alias
                      </label>
                      <input
                        type="text"
                        placeholder="e.g. Tyson Ngo"
                        value={mobileName}
                        onChange={(e) => setMobileName(e.target.value)}
                        className="w-full rounded-xl border border-slate-850 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-600 transition"
                        required
                      />
                    </div>

                    <div className="space-y-1">
                      <label className="text-[9px] font-mono uppercase tracking-wider text-slate-500 font-bold block mb-1">
                        Select Platform Role
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setMobileRole(UserRole.PLAYER)}
                          className={`p-2 rounded-xl border text-center transition focus:outline-none ${
                            mobileRole === UserRole.PLAYER
                              ? "border-blue-500 bg-blue-950/20 text-slate-100 font-bold text-xs"
                              : "border-slate-850 bg-slate-950 text-slate-400 text-xs hover:bg-slate-900"
                          }`}
                        >
                          Competitor
                        </button>
                        <button
                          type="button"
                          onClick={() => setMobileRole(UserRole.ORGANIZER)}
                          className={`p-2 rounded-xl border text-center transition focus:outline-none ${
                            mobileRole === UserRole.ORGANIZER
                              ? "border-blue-500 bg-blue-950/20 text-slate-100 font-bold text-xs"
                              : "border-slate-850 bg-slate-950 text-slate-400 text-xs hover:bg-slate-900"
                          }`}
                        >
                          Organizer
                        </button>
                      </div>
                    </div>
                  </div>
                );
              } else if (cleaned && isRegistered) {
                const ident = IdentityService.getIdentityByMobile(cleaned);
                return (
                  <div className="p-3 bg-emerald-950/20 border border-emerald-900/30 rounded-xl text-emerald-400 text-[10px] font-mono font-medium leading-relaxed flex flex-col gap-1 animate-fadeIn" id="existing-mobile-profile-prompt">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span className="font-bold">Identity Discovered: {ident?.displayName} ({ident?.bcid})</span>
                    </div>
                    <span>Proceeding to verified mobile OTP login.</span>
                  </div>
                );
              }
              return null;
            })()}

            <button
              type="button"
              onClick={() => {
                const cleaned = mobileNumber.replace(/\D/g, "");
                if (!cleaned) {
                  setErrorText("Please enter a valid mobile number.");
                  return;
                }
                const isRegistered = !!IdentityService.getIdentityByMobile(cleaned);
                if (!isRegistered && !mobileName.trim()) {
                  setErrorText("Please provide your full name to register.");
                  return;
                }

                // Start OTP Session by generating OTP
                try {
                  const sentCode = IdentityService.sendOtp(cleaned, !isRegistered, mobileName.trim());
                  setOtpSessionId(sentCode); // Store simulated passcode or session indicator
                  setIsOtpOpen(true);
                  setErrorText(null);
                } catch (e: any) {
                  setErrorText(e.message || "Failed to start mobile OTP session.");
                }
              }}
              className="w-full rounded-xl bg-blue-700 hover:bg-blue-800 text-xs font-bold py-3 text-white transition flex items-center justify-center gap-1.5 mt-6 cursor-pointer"
              id="btn-send-otp"
            >
              <Phone className="h-4 w-4 text-blue-100" />
              <span>Send Verification Code</span>
            </button>
          </div>
        )}

        {/* Forgot Password Form */}
        {activeTab === "forgot" && (
          <form onSubmit={handleForgotPasswordSubmit} className="space-y-4 animate-fadeIn" id="forgot-password-form">
            <p className="text-[11px] text-slate-400 font-sans leading-relaxed">
              Enter your email address and we will send you instructions to safely reset your BracTrac password.
            </p>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase tracking-wider text-slate-500 font-bold block">
                Email Address
              </label>
              <input
                type="email"
                placeholder="e.g. name@example.com"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-blue-500 transition"
                required
                disabled={isLoading}
              />
            </div>

            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("login");
                  setErrorText(null);
                  setSuccessText(null);
                }}
                disabled={isLoading}
                className="w-1/3 rounded-xl border border-slate-800 hover:bg-slate-900 text-xs font-mono font-bold py-3 text-slate-400 transition flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <button
                type="submit"
                disabled={isLoading}
                className="w-2/3 rounded-xl bg-blue-700 hover:bg-blue-800 text-xs font-bold py-3 text-white transition flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Mail className="h-4 w-4 text-blue-100" />
                <span>{isLoading ? "Sending..." : "Send Reset Link"}</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Otp Verification Modal Backdrop */}
      {isOtpOpen && (
        <OtpVerificationModal
          isOpen={isOtpOpen}
          onClose={() => setIsOtpOpen(false)}
          mobileNumber={mobileNumber.replace(/\D/g, "")}
          isRegistering={!IdentityService.getIdentityByMobile(mobileNumber.replace(/\D/g, ""))}
          tempDisplayName={mobileName.trim()}
          onSuccess={(identity) => {
            // Success Verification callback
            let matchedProfile = registeredUsers.find(u => u.id === identity.id);
            if (!matchedProfile) {
              matchedProfile = {
                id: identity.id,
                name: identity.displayName,
                email: `${identity.displayName.toLowerCase().replace(/\s+/g, "")}@bractrac.com`,
                role: mobileRole,
                wins: 0,
                losses: 0,
                tournamentsPlayedCount: 0
              };
              onRegisterUser(matchedProfile);
            }

            onAuthSuccess(matchedProfile);
            setSuccessText("Successfully logged in with verified mobile identity!");
            setIsOtpOpen(false);
          }}
        />
      )}
    </div>
  );
};
