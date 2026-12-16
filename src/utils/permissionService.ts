/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Tournament, StaffRole, StaffMember, Match, UserProfile } from "../types";

/**
 * Helper to get the effective StaffRole of a user in a tournament.
 */
export function getStaffRole(userId: string | undefined, tournament: Tournament): StaffRole | null {
  if (!userId || !tournament) return null;
  
  // If the user is explicitly set as the tournament owner or organizer, they are OWNER.
  const isOwnerOrOrganizer =
    tournament.ownerId === userId ||
    tournament.organizerId === userId ||
    tournament.organizerProfile?.userId === userId ||
    (tournament as any).organizerProfileId === userId ||
    (tournament as any).createdBy === userId ||
    (tournament as any).userId === userId;

  if (isOwnerOrOrganizer) {
    return StaffRole.OWNER;
  }

  // Look up in staff array
  const staff = tournament.staff || [];
  const member = staff.find(s => s.userId === userId);
  return member ? member.role : null;
}

/**
 * Matrix Permissions Check Functions
 */

/**
 * OWNER: Full access, change settings, assign/remove staff, transfer ownership.
 * ADMIN, MODERATOR, SCOREKEEPER, VIEWER: No.
 */
export function canEditTournament(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER;
}

/**
 * OWNER: Yes.
 * ADMIN: Yes.
 * MODERATOR, SCOREKEEPER, VIEWER: No.
 */
export function canGenerateBracket(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN;
}

/**
 * OWNER: Yes.
 * ADMIN: Yes.
 * MODERATOR, SCOREKEEPER, VIEWER: No.
 */
export function canResetTournament(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN;
}

/**
 * OWNER: Yes.
 * ADMIN: Yes.
 * MODERATOR: Yes.
 * SCOREKEEPER: Yes.
 * VIEWER: No.
 */
export function canReportScore(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return (
    role === StaffRole.OWNER ||
    role === StaffRole.ADMIN ||
    role === StaffRole.MODERATOR ||
    role === StaffRole.SCOREKEEPER
  );
}

/**
 * OWNER: Yes.
 * ADMIN: Yes.
 * MODERATOR, SCOREKEEPER, VIEWER: No. (Only OWNER and ADMIN can edit/undo completed scores)
 */
export function canUndoScore(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN;
}

/**
 * OWNER: Yes.
 * ADMIN: Yes.
 * MODERATOR: Yes.
 * SCOREKEEPER, VIEWER: No.
 */
export function canApproveRegistration(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN || role === StaffRole.MODERATOR;
}

/**
 * OWNER: Yes.
 * ADMIN: Yes.
 * MODERATOR: Yes (only check-in/approve/reject registrations)
 * SCOREKEEPER, VIEWER: No.
 */
export function canManageCheckIn(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN || role === StaffRole.MODERATOR;
}

/**
 * OWNER: Yes.
 * ADMIN: Yes. (Can add/remove participants manually, edit seeds, check-in, etc.)
 * MODERATOR: No (Can approve/reject or check-in, but not delete/add manually or edit seeds).
 * SCOREKEEPER, VIEWER: No.
 */
export function canManageTeams(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN;
}

/**
 * OWNER: Yes.
 * Others: No.
 */
export function canDeleteTournament(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER;
}

/**
 * OWNER: Yes.
 * Others: No.
 */
export function canManageStaff(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER;
}

/**
 * Quick-Fill & Generate permission
 * OWNER, ADMIN: Yes.
 */
export function canQuickFill(userId: string | undefined, tournament: Tournament): boolean {
  const role = getStaffRole(userId, tournament);
  return role === StaffRole.OWNER || role === StaffRole.ADMIN;
}

/**
 * Checks if a user is explicitly assigned as an official/referee for a match.
 * Scoped strictly to the specific match.
 */
export interface MatchOfficiatingStatus {
  type: 'ORGANIZER_MANAGED' | 'OVERRIDE' | 'DEFAULT' | 'UNASSIGNED';
  label: string;
  refereeName?: string;
  refereeId?: string;
}

/**
 * Determines whether a match uses a specific referee override, organizer-managed restriction,
 * or tournament-wide default officiating.
 */
export function getMatchOfficiatingStatus(
  match: Match | null | undefined,
  tournament?: Tournament | null
): MatchOfficiatingStatus {
  if (!match) {
    return { type: 'UNASSIGNED', label: 'Unassigned' };
  }

  // 1. Check for Organizer-Managed match override
  const isOrganizerManaged =
    (match as any).isOrganizerManaged === true ||
    match.referee === 'Organizer Managed' ||
    match.referee === 'ORGANIZER_MANAGED' ||
    (Array.isArray(match.officialAssignments) &&
      match.officialAssignments.some((a: any) => a?.role === 'ORGANIZER_MANAGED' || a?.role === 'ORGANIZER'));

  if (isOrganizerManaged) {
    return {
      type: 'ORGANIZER_MANAGED',
      label: 'Organizer-Managed',
      refereeName: 'Tournament Organizer',
    };
  }

  // 2. Check for Match-Specific Referee Override
  const tournamentOfficials = (tournament as any)?.officials || (tournament as any)?.tournamentOfficials || [];
  let overrideRefName: string | undefined;
  let overrideRefId: string | undefined;

  if (Array.isArray(match.officialAssignments) && match.officialAssignments.length > 0) {
    const activeAssignment = match.officialAssignments.find(
      (a: any) => a && a.role !== 'ORGANIZER_MANAGED' && a.role !== 'ORGANIZER' && a.role !== 'TOURNAMENT_DEFAULT' && a.role !== 'DEFAULT'
    );
    if (activeAssignment) {
      const assignedTOId = activeAssignment.tournamentOfficialId || activeAssignment.officialId;
      const assignedTO = (Array.isArray(tournamentOfficials) ? tournamentOfficials.find((o: any) =>
        (assignedTOId && (o.id === assignedTOId || o.userId === assignedTOId)) ||
        (activeAssignment.userId && (o.userId === activeAssignment.userId || o.id === activeAssignment.userId))
      ) : null) || activeAssignment.tournamentOfficial;

      overrideRefId =
        assignedTO?.userId ||
        assignedTO?.user?.id ||
        assignedTO?.id ||
        activeAssignment.tournamentOfficial?.userId ||
        activeAssignment.tournamentOfficial?.user?.id ||
        activeAssignment.userId ||
        activeAssignment.officialId ||
        activeAssignment.tournamentOfficialId;

      overrideRefName =
        assignedTO?.user?.displayName ||
        assignedTO?.user?.username ||
        assignedTO?.name ||
        activeAssignment.tournamentOfficial?.user?.displayName ||
        activeAssignment.tournamentOfficial?.user?.username ||
        activeAssignment.name ||
        match.referee;
    }
  }

  const refLower = match.referee?.trim().toLowerCase() || '';
  const isDefaultOrPlaceholderRef =
    !refLower ||
    refLower === 'organizer managed' ||
    refLower === 'organizer_managed' ||
    refLower === 'tournament default' ||
    refLower.startsWith('tournament default') ||
    refLower === 'default' ||
    refLower === 'unassigned' ||
    refLower === 'none' ||
    refLower === 'tbd' ||
    refLower === '-' ||
    refLower === '—';

  const refIdLower = match.refereeId?.trim().toLowerCase() || '';
  const isDefaultOrPlaceholderRefId =
    !refIdLower ||
    refIdLower === 'default' ||
    refIdLower === 'tournament default' ||
    refIdLower === 'tournament-default' ||
    refIdLower === 'unassigned' ||
    refIdLower === 'none' ||
    refIdLower === 'null' ||
    refIdLower === 'undefined' ||
    refIdLower === 'organizer managed' ||
    refIdLower === 'organizer_managed';

  if (!overrideRefName && !isDefaultOrPlaceholderRef && match.referee?.trim()) {
    overrideRefName = match.referee.trim();
    overrideRefId = !isDefaultOrPlaceholderRefId ? match.refereeId : undefined;
  }

  if (overrideRefName) {
    return {
      type: 'OVERRIDE',
      label: `Override: ${overrideRefName}`,
      refereeName: overrideRefName,
      refereeId: overrideRefId,
    };
  }

  // 3. Check for Tournament-Wide Default Referees
  const hasTournamentOfficials = Array.isArray(tournamentOfficials) && tournamentOfficials.length > 0;

  if (hasTournamentOfficials) {
    return {
      type: 'DEFAULT',
      label: 'Tournament Default (All Officials)',
    };
  }

  return {
    type: 'DEFAULT',
    label: 'Tournament Default',
  };
}

/**
 * Checks if a user is authorized as an official/referee for a match.
 * Precedence rule:
 * 1. If match is explicitly organizer-managed, referees are NOT authorized.
 * 2. If match has a specific referee override, only that designated referee is authorized.
 * 3. If match has NO override, all active officials enrolled in the tournament are authorized by default.
 */
export function isAssignedMatchReferee(
  user: UserProfile | { id?: string; name?: string; username?: string; displayName?: string; email?: string } | null | undefined,
  match: Match | null | undefined,
  tournament?: Tournament | null
): boolean {
  if (!user || !match) return false;

  // 1. Check for explicit Organizer-Managed restriction on this match
  const isOrganizerManaged =
    (match as any).isOrganizerManaged === true ||
    match.referee === 'Organizer Managed' ||
    match.referee === 'ORGANIZER_MANAGED' ||
    (Array.isArray(match.officialAssignments) &&
      match.officialAssignments.some((a: any) => a?.role === 'ORGANIZER_MANAGED' || a?.role === 'ORGANIZER'));

  if (isOrganizerManaged) {
    return false;
  }

  const userId = user.id;
  const userProfile = user as any;
  const userUsername = userProfile.username || userProfile.displayName || userProfile.name;
  const userEmail = userProfile.email;
  const userFirebaseUid = userProfile.firebaseUid || userProfile.uid;

  // Resolve the authenticated user's canonical database ID and TournamentOfficial record from tournament roster
  const tournamentOfficials = (tournament as any)?.officials || (tournament as any)?.tournamentOfficials || [];
  const userOfficial = Array.isArray(tournamentOfficials) ? tournamentOfficials.find((o: any) => {
    const oUserId = o.userId || o.user?.id;
    if (userId && oUserId && (oUserId === userId || o.id === userId)) return true;
    if (userUsername && o.user?.username && userUsername.toLowerCase() === o.user.username.toLowerCase()) return true;
    if (userUsername && o.username && userUsername.toLowerCase() === o.username.toLowerCase()) return true;
    if (userEmail && o.user?.email && userEmail.toLowerCase() === o.user.email.toLowerCase()) return true;
    if (userEmail && o.email && userEmail.toLowerCase() === o.email.toLowerCase()) return true;
    if (userFirebaseUid && o.user?.firebaseUid && userFirebaseUid === o.user.firebaseUid) return true;
    if (userId && (o.id === userId || (o.userId && o.userId === userId))) return true;
    return false;
  }) : null;

  const userCanonicalDbId = userOfficial?.userId || userOfficial?.user?.id || userId;
  const userOfficialId = userOfficial?.id;
  const userCanonicalUsername = userOfficial?.user?.username || userProfile.username;
  const userCanonicalEmail = userOfficial?.user?.email || userProfile.email;

  // If official status is suspended/offline/unavailable, deny scoring
  if (userOfficial) {
    const status = (userOfficial.status || '').toLowerCase();
    if (['suspended', 'offline', 'unavailable', 'inactive'].includes(status)) {
      return false;
    }
  }

  // 2. Check for Match-Level Referee Override
  const assignments = Array.isArray(match.officialAssignments) ? match.officialAssignments : [];
  const realAssignments = assignments.filter((a: any) => {
    if (!a) return false;
    const roleUpper = (a.role || '').toUpperCase();
    if (roleUpper === 'ORGANIZER_MANAGED' || roleUpper === 'ORGANIZER') return false;
    if (roleUpper === 'TOURNAMENT_DEFAULT' || roleUpper === 'DEFAULT') return false;

    const refId =
      a.tournamentOfficial?.userId ||
      a.tournamentOfficial?.user?.id ||
      a.userId ||
      a.officialId ||
      a.tournamentOfficialId;
    const refIdLower = (refId || '').toLowerCase();
    if (
      !refId ||
      refIdLower === 'tournament-default' ||
      refIdLower === 'default' ||
      refIdLower === 'unassigned' ||
      refIdLower === 'none' ||
      refIdLower === 'null' ||
      refIdLower === 'undefined'
    ) {
      return false;
    }
    return true;
  });

  const matchRefLower = match.referee?.trim().toLowerCase() || '';
  const isDefaultRefString =
    !matchRefLower ||
    matchRefLower === 'organizer managed' ||
    matchRefLower === 'organizer_managed' ||
    matchRefLower === 'tournament default' ||
    matchRefLower.startsWith('tournament default') ||
    matchRefLower === 'default' ||
    matchRefLower === 'unassigned' ||
    matchRefLower === 'none' ||
    matchRefLower === 'tbd' ||
    matchRefLower === '-' ||
    matchRefLower === '—';

  const matchRefIdLower = match.refereeId?.trim().toLowerCase() || '';
  const isDefaultRefId =
    !matchRefIdLower ||
    matchRefIdLower === 'default' ||
    matchRefIdLower === 'tournament default' ||
    matchRefIdLower === 'tournament-default' ||
    matchRefIdLower === 'unassigned' ||
    matchRefIdLower === 'none' ||
    matchRefIdLower === 'null' ||
    matchRefIdLower === 'undefined' ||
    matchRefIdLower === 'organizer managed' ||
    matchRefIdLower === 'organizer_managed';

  const hasExplicitRefereeString = !isDefaultRefString;
  const hasExplicitRefereeId = Boolean(match.refereeId) && !isDefaultRefId;
  const hasMatchOverride = realAssignments.length > 0 || hasExplicitRefereeString || hasExplicitRefereeId;

  if (hasMatchOverride) {
    // MATCH-LEVEL OVERRIDE PRECEDENCE:
    // Only the referee specifically assigned to this match is authorized.

    // A. Check real official assignments array
    if (realAssignments.length > 0) {
      const isAssigned = realAssignments.some((a: any) => {
        const assignedTOId = a.tournamentOfficialId || a.officialId || a.tournamentOfficial?.id;
        const assignedTO = (Array.isArray(tournamentOfficials) ? tournamentOfficials.find((o: any) =>
          (assignedTOId && (o.id === assignedTOId || o.userId === assignedTOId)) ||
          (a.userId && (o.userId === a.userId || o.id === a.userId)) ||
          (a.tournamentOfficial?.userId && o.userId === a.tournamentOfficial.userId)
        ) : null) || a.tournamentOfficial;

        const assignedDbUserId = assignedTO?.userId || assignedTO?.user?.id || a.tournamentOfficial?.userId || a.userId;
        const assignedOfficialId = assignedTO?.id || assignedTOId;
        const assignedUsername = assignedTO?.user?.username || a.tournamentOfficial?.user?.username || a.username;
        const assignedEmail = assignedTO?.user?.email || a.tournamentOfficial?.user?.email || a.email;

        // Check canonical database user ID match
        if (userCanonicalDbId && assignedDbUserId && userCanonicalDbId === assignedDbUserId) return true;
        if (userId && assignedDbUserId && userId === assignedDbUserId) return true;
        if (userOfficialId && assignedOfficialId && userOfficialId === assignedOfficialId) return true;
        if (userCanonicalUsername && assignedUsername && userCanonicalUsername.toLowerCase() === assignedUsername.toLowerCase()) return true;
        if (userCanonicalEmail && assignedEmail && userCanonicalEmail.toLowerCase() === assignedEmail.toLowerCase()) return true;

        return false;
      });

      if (isAssigned) return true;
    }

    // B. Check match.refereeId
    if (hasExplicitRefereeId && match.refereeId) {
      const targetRefId = match.refereeId;
      if (userCanonicalDbId && targetRefId === userCanonicalDbId) return true;
      if (userId && targetRefId === userId) return true;
      if (userOfficialId && targetRefId === userOfficialId) return true;

      const assignedTO = Array.isArray(tournamentOfficials) ? tournamentOfficials.find((o: any) =>
        o.id === targetRefId || o.userId === targetRefId
      ) : null;
      if (assignedTO) {
        if (userCanonicalDbId && (assignedTO.userId === userCanonicalDbId || assignedTO.user?.id === userCanonicalDbId)) return true;
        if (userOfficialId && assignedTO.id === userOfficialId) return true;
      }
    }

    // C. Check match.referee by resolving against tournament officials
    if (hasExplicitRefereeString && match.referee) {
      const refStr = match.referee.trim().toLowerCase();
      const assignedTO = Array.isArray(tournamentOfficials) ? tournamentOfficials.find((o: any) => {
        const oName = (o.name || o.user?.displayName || o.user?.username || o.username || '').toLowerCase();
        return oName === refStr || (o.userId && o.userId.toLowerCase() === refStr) || (o.id && o.id.toLowerCase() === refStr);
      }) : null;

      if (assignedTO) {
        if (userCanonicalDbId && (assignedTO.userId === userCanonicalDbId || assignedTO.user?.id === userCanonicalDbId)) return true;
        if (userOfficialId && assignedTO.id === userOfficialId) return true;
        if (userCanonicalUsername && assignedTO.user?.username && userCanonicalUsername.toLowerCase() === assignedTO.user.username.toLowerCase()) return true;
      } else if (userOfficial) {
        // Caller is verified enrolled official in this tournament; check canonical user identifiers
        const userCandidates = [
          userCanonicalUsername,
          userProfile.username,
          userProfile.email,
          userCanonicalEmail,
          userId,
          userCanonicalDbId,
          userOfficialId,
        ].filter(Boolean).map((s: string) => String(s).trim().toLowerCase());

        if (userCandidates.includes(refStr)) {
          return true;
        }
      }
    }

    // Explicit override active and caller is NOT the designated referee
    return false;
  }

  // 3. TOURNAMENT-WIDE DEFAULT:
  // When an organizer adds a referee to a tournament, that official is eligible
  // to officiate all matches in that tournament by default.
  if (userOfficial) {
    return true;
  }

  if (tournament && Array.isArray(tournamentOfficials) && tournamentOfficials.length > 0) {
    const userCandidates = [
      userCanonicalUsername,
      userProfile.displayName,
      userProfile.name,
      userProfile.username,
      userProfile.email,
      userId,
      userCanonicalDbId,
    ].filter(Boolean).map((s: string) => String(s).trim().toLowerCase());

    const isEnrolled = tournamentOfficials.some((o: any) => {
      const oUserId = o.userId || o.user?.id;
      if (userId && (oUserId === userId || o.id === userId)) return true;
      if (userCanonicalDbId && (oUserId === userCanonicalDbId || o.id === userCanonicalDbId)) return true;

      const officialCandidates = [
        o.user?.displayName,
        o.user?.username,
        o.user?.name,
        o.user?.email,
        o.name,
        o.username,
        o.displayName,
        o.email,
        o.userId,
        o.user?.id,
        o.id,
      ].filter(Boolean).map((s: string) => String(s).trim().toLowerCase());

      return userCandidates.some(uName => officialCandidates.includes(uName));
    });

    if (isEnrolled) return true;
  }

  // Fallback: Check if user has platform-level official role
  if (
    userProfile.currentRole === 'OFFICIAL' ||
    userProfile.role === 'OFFICIAL' ||
    userProfile.role === 'referee' ||
    (Array.isArray(userProfile.platformRoles) && userProfile.platformRoles.includes('REFEREE'))
  ) {
    return true;
  }

  return false;
}

/**
 * Checks if a user is authorized to report or submit scores for a specific match.
 * Authorized if:
 * 1. User has organizer/staff score reporting permissions for the tournament (Owner, Admin, Moderator, Scorekeeper), OR
 * 2. User is authorized as a referee for this match (via tournament-wide default or match-level override).
 */
export function canReportScoreForMatch(
  userId: string | undefined,
  match: Match | null | undefined,
  tournament: Tournament | null | undefined,
  userProfile?: UserProfile | null
): boolean {
  if (!userId) return false;
  if (tournament && canReportScore(userId, tournament)) {
    return true;
  }
  const profile = userProfile || { id: userId };
  return isAssignedMatchReferee(profile, match, tournament);
}
