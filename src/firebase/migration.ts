/**
 * Migration helper functions (stubs for NestJS architecture)
 */

import { BracketChampState, Tournament, Team, UserProfile } from "../types";

export function isDemoUser(u: UserProfile): boolean {
  if (u.isMock) return true;
  const demoIds = ["user-organizer-1", "user-player-1", "user-player-zellsis", "user-player-johnqt"];
  if (demoIds.includes(u.id)) return true;
  if (u.email) {
    const demoEmails = ["organizer@bractrac.com", "tenz@gmail.com", "zellsis@gmail.com", "johnqt@gmail.com"];
    if (demoEmails.includes(u.email.toLowerCase())) return true;
  }
  if (u.id.startsWith("mock-") || u.id.startsWith("p-quick-") || u.id.startsWith("u-placeholder-")) return true;
  return false;
}

export function isDemoTeam(team: Team): boolean {
  if (team.isMock) return true;
  const demoIds = ["team-1"];
  if (demoIds.includes(team.id)) return true;
  if (team.name === "Sentinels Esports" || team.teamName === "Sentinels Esports") return true;
  if (team.id.startsWith("team-quick-") || team.id.startsWith("team-mock-") || team.id.startsWith("p-quick-") || team.id.startsWith("mock-")) return true;
  return false;
}

export function isDemoTournament(t: Tournament): boolean {
  if (t.isMock) return true;
  const demoIds = ["t-1"];
  if (demoIds.includes(t.id)) return true;
  if (t.name === "Challengers Masters 2026") return true;
  if (t.ownerId === "user-organizer-1") return true;
  if (t.id.startsWith("t-quick-") || t.id.startsWith("t-mock-") || t.id.startsWith("mock-")) return true;
  return false;
}

export async function migrateAllLocalDataToFirestore(
  _localState: BracketChampState, 
  _currentUser: UserProfile
): Promise<{ success: boolean; migratedCount: number }> {
  return { success: true, migratedCount: 0 };
}
