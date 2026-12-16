/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { UserProfile } from "../types";

export interface PlayerIdentity {
  id: string;               // Internal UUID (matches UserProfile.id)
  bcid: string;             // BracTrac ID (e.g. BCP-000254)
  mobileNumber: string;     // Verified Mobile Number
  displayName: string;      // Display Name (corresponds to UserProfile.name)
  avatarUrl?: string;       // Profile Photo
  isVerified: boolean;      // Verified Badge status
}

export interface TeamInvitation {
  id: string;
  teamId: string;
  teamName: string;
  captainId: string;
  captainName: string;
  invitedPlayerBcid: string;
  status: 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'EXPIRED';
  createdAt: string;
}

export interface OtpSession {
  mobileNumber: string;
  otpCode: string;          // Sent OTP code
  expiresAt: number;        // Expiry timestamp
  isRegistering: boolean;   // SignUp vs SignIn
  tempDisplayName?: string;  // Temp holding for sign up flow
}
