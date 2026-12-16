/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PlayerIdentity, TeamInvitation, OtpSession } from "./identityTypes";

const STORAGE_KEY_PLAYERS = "bc_verified_players";
const STORAGE_KEY_INVITES = "bc_team_invitations";
const STORAGE_KEY_OTP_SESSION = "bc_active_otp_session";

// Default Seed Players for Showcase (Requirement 14 & Search requirement)
const DEFAULT_SEED_PLAYERS: PlayerIdentity[] = [
  {
    id: "user-seed-kaustubh",
    bcid: "BCP-000254",
    mobileNumber: "9876543210",
    displayName: "Kaustubh",
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Kaustubh",
    isVerified: true
  },
  {
    id: "user-seed-kaustubh-dup",
    bcid: "BCP-000255",
    mobileNumber: "9876543211",
    displayName: "Kaustubh",
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=KaustubhDup",
    isVerified: true
  },
  {
    id: "user-seed-tenz",
    bcid: "BCP-000101",
    mobileNumber: "9112233445",
    displayName: "TenZ (Tyson Ngo)",
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Tyson",
    isVerified: true
  },
  {
    id: "user-seed-shroud",
    bcid: "BCP-000102",
    mobileNumber: "9223344556",
    displayName: "Shroud",
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Michael",
    isVerified: true
  },
  {
    id: "user-seed-shahzam",
    bcid: "BCP-000103",
    mobileNumber: "9334455667",
    displayName: "ShahZaM",
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Shahzeb",
    isVerified: true
  },
  {
    id: "user-seed-kyedae",
    bcid: "BCP-000104",
    mobileNumber: "9445566778",
    displayName: "Kyedae",
    avatarUrl: "https://api.dicebear.com/7.x/adventurer/svg?seed=Kyedae",
    isVerified: true
  }
];

export class IdentityService {
  /**
   * Initialize identities in LocalStorage
   */
  static getIdentities(): PlayerIdentity[] {
    const stored = localStorage.getItem(STORAGE_KEY_PLAYERS);
    let players: PlayerIdentity[] = [];
    if (!stored) {
      players = [...DEFAULT_SEED_PLAYERS];
      localStorage.setItem(STORAGE_KEY_PLAYERS, JSON.stringify(players));
      return players;
    }
    try {
      players = JSON.parse(stored);
    } catch (e) {
      players = [...DEFAULT_SEED_PLAYERS];
      localStorage.setItem(STORAGE_KEY_PLAYERS, JSON.stringify(players));
      return players;
    }

    // Ensure all default seeds are present for proper showcase
    let modified = false;
    DEFAULT_SEED_PLAYERS.forEach(seed => {
      if (!players.some(p => p.id === seed.id || p.bcid === seed.bcid)) {
        players.push(seed);
        modified = true;
      }
    });

    if (modified) {
      localStorage.setItem(STORAGE_KEY_PLAYERS, JSON.stringify(players));
    }

    return players;
  }

  static saveIdentities(players: PlayerIdentity[]): void {
    localStorage.setItem(STORAGE_KEY_PLAYERS, JSON.stringify(players));
  }

  /**
   * Automatically generate incremental unique BCIDs
   */
  static generateNextBcid(): string {
    const players = this.getIdentities();
    let maxNum = 0;
    players.forEach(p => {
      const match = p.bcid.match(/BCP-(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    const nextNum = maxNum + 1;
    return `BCP-${String(nextNum).padStart(6, "0")}`;
  }

  /**
   * Search player identities by BCID, Display Name, or Verified Mobile Number
   * Priority: 
   * 1. BCID (Exact) -> returns single identity
   * 2. Verified Mobile Number (Exact) -> returns single identity
   * 3. Display Name (Fuzzy) -> supports duplicate display names
   * IMPORTANT: Never display another player's mobile number in results.
   */
  static searchIdentities(queryText: string): PlayerIdentity[] {
    const players = this.getIdentities();
    const cleanQuery = queryText.trim();
    if (!cleanQuery) return [];

    // 1. BCID (Exact, case-insensitive)
    const exactBcidMatch = players.find(p => p.bcid.toUpperCase() === cleanQuery.toUpperCase());
    if (exactBcidMatch) {
      return [exactBcidMatch];
    }

    // 2. Verified Mobile Number (Exact digits)
    const cleanQueryDigits = cleanQuery.replace(/\D/g, "");
    if (cleanQueryDigits.length >= 7) {
      const exactMobileMatch = players.find(p => p.mobileNumber.replace(/\D/g, "") === cleanQueryDigits);
      if (exactMobileMatch) {
        return [exactMobileMatch];
      }
    }

    // 3. Display Name (Fuzzy, case-insensitive)
    const lowerQuery = cleanQuery.toLowerCase();
    return players.filter(p => p.displayName.toLowerCase().includes(lowerQuery));
  }

  /**
   * Find unique identity
   */
  static getIdentityByMobile(mobile: string): PlayerIdentity | null {
    const players = this.getIdentities();
    const cleanMobile = mobile.replace(/\D/g, "");
    return players.find(p => p.mobileNumber.replace(/\D/g, "") === cleanMobile) || null;
  }

  static getIdentityByBcid(bcid: string): PlayerIdentity | null {
    const players = this.getIdentities();
    return players.find(p => p.bcid.toUpperCase() === bcid.toUpperCase().trim()) || null;
  }

  static getIdentityById(id: string): PlayerIdentity | null {
    const players = this.getIdentities();
    return players.find(p => p.id === id) || null;
  }

  /**
   * Create new verified player identity
   */
  static createIdentity(mobileNumber: string, displayName: string, avatarUrl?: string): PlayerIdentity {
    const players = this.getIdentities();
    const cleanMobile = mobileNumber.replace(/\D/g, "");

    // Check duplicate and enforce uniqueness
    const existing = this.getIdentityByMobile(cleanMobile);
    if (existing) {
      throw new Error(`Attempting to reuse a verified mobile must fail. This mobile number is already linked to BCID ${existing.bcid}.`);
    }

    const nextBcid = this.generateNextBcid();
    const uuid = `bc-player-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const newPlayer: PlayerIdentity = {
      id: uuid,
      bcid: nextBcid,
      mobileNumber: cleanMobile,
      displayName: displayName.trim(),
      avatarUrl: avatarUrl || `https://api.dicebear.com/7.x/adventurer/svg?seed=${encodeURIComponent(displayName.trim())}`,
      isVerified: true
    };

    players.push(newPlayer);
    this.saveIdentities(players);
    return newPlayer;
  }

  /**
   * Update Player Identity details (Display Name, Profile Photo, Mobile Number)
   */
  static updateIdentity(id: string, updates: Partial<PlayerIdentity>): PlayerIdentity | null {
    const players = this.getIdentities();
    const index = players.findIndex(p => p.id === id);
    if (index === -1) return null;

    // Check mobile uniqueness if updating mobile
    if (updates.mobileNumber) {
      const cleanMobile = updates.mobileNumber.replace(/\D/g, "");
      const other = players.find(p => p.id !== id && p.mobileNumber.replace(/\D/g, "") === cleanMobile);
      if (other) {
        throw new Error("Mobile number already linked to another verified account.");
      }
      updates.mobileNumber = cleanMobile;
    }

    const updated = {
      ...players[index],
      ...updates
    };

    players[index] = updated;
    this.saveIdentities(players);
    return updated;
  }

  /**
   * OTP Verification Engine (Simulation)
   * Sends a 6-digit mock code (default '123456' for ease of testing, or randomized)
   */
  static sendOtp(mobileNumber: string, isRegistering: boolean, tempDisplayName?: string): string {
    const cleanMobile = mobileNumber.replace(/\D/g, "");
    if (!cleanMobile) throw new Error("Invalid mobile number format.");

    // Generate simulated 6-digit code
    // Let's make it 123456 for simple user walkthroughs, but we can generate random or let user know
    const otpCode = "123456"; 
    const session: OtpSession = {
      mobileNumber: cleanMobile,
      otpCode,
      expiresAt: Date.now() + 5 * 60 * 1000, // 5 min TTL
      isRegistering,
      tempDisplayName
    };

    localStorage.setItem(STORAGE_KEY_OTP_SESSION, JSON.stringify(session));
    return otpCode;
  }

  static getActiveOtpSession(): OtpSession | null {
    const stored = localStorage.getItem(STORAGE_KEY_OTP_SESSION);
    if (!stored) return null;
    try {
      const session: OtpSession = JSON.parse(stored);
      if (Date.now() > session.expiresAt) {
        localStorage.removeItem(STORAGE_KEY_OTP_SESSION);
        return null;
      }
      return session;
    } catch (e) {
      return null;
    }
  }

  static verifyOtp(mobileNumber: string, code: string, rawVerify: boolean = false): { success: boolean; error?: string; identity?: PlayerIdentity } {
    const session = this.getActiveOtpSession();
    if (!session) {
      return { success: false, error: "OTP request expired or does not exist. Please try sending a new one." };
    }

    const cleanMobile = mobileNumber.replace(/\D/g, "");
    if (session.mobileNumber !== cleanMobile) {
      return { success: false, error: "Mobile number mismatch. Please request a new OTP." };
    }

    if (session.otpCode !== code.trim()) {
      return { success: false, error: "Invalid verification code. Please enter 123456." };
    }

    // OTP Correct! Clear session.
    localStorage.removeItem(STORAGE_KEY_OTP_SESSION);

    if (rawVerify) {
      return { success: true };
    }

    let player = this.getIdentityByMobile(cleanMobile);
    if (session.isRegistering) {
      if (player) {
        return { success: false, error: "This mobile number is already registered. Please log in instead.", identity: player };
      }
      // Create new identity
      player = this.createIdentity(cleanMobile, session.tempDisplayName || `Player_${cleanMobile.substring(cleanMobile.length - 4)}`);
    } else {
      if (!player) {
        return { success: false, error: "No account exists for this mobile number. Please register instead." };
      }
    }

    return { success: true, identity: player };
  }

  /**
   * Team Invitations Workflow
   */
  static getInvitations(): TeamInvitation[] {
    const stored = localStorage.getItem(STORAGE_KEY_INVITES);
    if (!stored) return [];
    try {
      return JSON.parse(stored);
    } catch (e) {
      return [];
    }
  }

  static saveInvitations(invites: TeamInvitation[]): void {
    localStorage.setItem(STORAGE_KEY_INVITES, JSON.stringify(invites));
  }

  static createInvitation(
    teamId: string, 
    teamName: string, 
    captainId: string, 
    captainName: string, 
    invitedPlayerBcid: string
  ): TeamInvitation {
    const invites = this.getInvitations();
    const normalizedBcid = invitedPlayerBcid.toUpperCase().trim();

    // Prevent duplicate active (PENDING) invitations
    const existingActive = invites.find(inv => 
      inv.teamId === teamId && 
      inv.invitedPlayerBcid.toUpperCase() === normalizedBcid && 
      inv.status === 'PENDING'
    );
    if (existingActive) {
      throw new Error("An active invitation already exists for this player.");
    }

    const newInvite: TeamInvitation = {
      id: `invite-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`,
      teamId,
      teamName,
      captainId,
      captainName,
      invitedPlayerBcid: normalizedBcid,
      status: 'PENDING',
      createdAt: new Date().toISOString()
    };

    invites.push(newInvite);
    this.saveInvitations(invites);
    return newInvite;
  }

  static getInvitationsForPlayer(bcid: string): TeamInvitation[] {
    const invites = this.getInvitations();
    return invites.filter(inv => inv.invitedPlayerBcid.toUpperCase() === bcid.toUpperCase().trim() && inv.status === 'PENDING');
  }

  static updateInvitationStatus(id: string, status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED'): boolean {
    const invites = this.getInvitations();
    const idx = invites.findIndex(inv => inv.id === id);
    if (idx === -1) return false;

    invites[idx].status = status;
    this.saveInvitations(invites);
    return true;
  }
}
