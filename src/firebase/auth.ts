/**
 * API-backed Auth adapter (replaces direct Firebase SDK dependencies)
 */

import { UserProfile, UserRole } from "../types";
import { authService } from "../services/api/auth.service";

export interface FirebaseUserStub {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  photoURL?: string | null;
}

export const mapFirebaseUserToProfile = (
  firebaseUser: FirebaseUserStub, 
  firestoreData?: Partial<UserProfile>
): UserProfile => {
  const email = firebaseUser.email || firestoreData?.email || "";
  const isDev = email.toLowerCase() === "kau@dev.gg";

  const hasOrganizerMarkers = Boolean(
    ((firestoreData as any)?.createdTournamentIds && (firestoreData as any).createdTournamentIds.length > 0) ||
    ((firestoreData as any)?.ownedTournaments && (firestoreData as any).ownedTournaments.length > 0) ||
    ((firestoreData as any)?.organizerHistory && (firestoreData as any).organizerHistory.length > 0)
  );

  let role = isDev 
    ? UserRole.DEVELOPER 
    : (firestoreData?.role || (hasOrganizerMarkers ? UserRole.ORGANIZER : UserRole.PLAYER));

  if (!isDev && hasOrganizerMarkers) {
    role = UserRole.ORGANIZER;
  }

  let platformRoles = firestoreData?.platformRoles ? [...firestoreData.platformRoles] : [role];
  if (role === UserRole.ORGANIZER && !platformRoles.includes("ORGANIZER")) {
    platformRoles.push("ORGANIZER");
  }
  if (hasOrganizerMarkers && !platformRoles.includes("ORGANIZER")) {
    platformRoles.push("ORGANIZER");
  }

  return {
    ...firestoreData,
    id: firebaseUser.uid,
    name: firestoreData?.name || firebaseUser.displayName || email.split("@")[0] || "User",
    email: email,
    avatarUrl: firestoreData?.avatarUrl || firebaseUser.photoURL || undefined,
    role: role,
    platformRoles: platformRoles,
    wins: firestoreData?.wins || 0,
    losses: firestoreData?.losses || 0,
    tournamentsPlayedCount: firestoreData?.tournamentsPlayedCount || 0,
    isMigrated: true,
    firebaseUid: firebaseUser.uid
  };
};

export const signUpWithEmail = async (
  email: string, 
  password: string, 
  name: string = "", 
  role: UserRole = UserRole.PLAYER,
  username?: string
): Promise<UserProfile> => {
  const normalizedUsername = username?.trim().toLowerCase() || email.split("@")[0].toLowerCase();
  const res = await authService.register({
    email,
    password,
    displayName: name,
    role,
    username: normalizedUsername,
  });
  return res.user;
};

export const signInWithEmail = async (email: string, password: string): Promise<UserProfile> => {
  const res = await authService.login({ email, password });
  return res.user;
};

export const signOutUser = async (): Promise<void> => {
  await authService.logout();
};

export const onAuthStateChanged = (callback: (user: UserProfile | null) => void): (() => void) => {
  return authService.onAuthStateChanged(callback);
};

export const migrateLocalUserToFirebase = async (
  localUser: UserProfile, 
  password: string
): Promise<UserProfile> => {
  return localUser;
};

export const sendResetPassword = async (email: string): Promise<void> => {
  await authService.requestPasswordReset(email);
};

export const sendVerificationEmail = async (): Promise<void> => {
  // Verification email handled server side if applicable
};
