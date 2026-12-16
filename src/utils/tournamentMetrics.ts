import { Tournament } from "../types";

export interface TournamentMetrics {
  totalRegistrations: number;
  approvedRegistrations: number;
  pendingRegistrations: number;
  checkedInCount: number;
  capacity: number;
  availableSlots: number;
  registrationProgress: number; // registeredCount / capacity (as a percentage, e.g. 0-100)
  checkInProgress: number; // checkedInCount / approvedCount (as a percentage, e.g. 0-100)
}

export function getTournamentMetrics(tournament: Tournament | null | undefined): TournamentMetrics {
  if (!tournament) {
    return {
      totalRegistrations: 0,
      approvedRegistrations: 0,
      pendingRegistrations: 0,
      checkedInCount: 0,
      capacity: 8,
      availableSlots: 8,
      registrationProgress: 0,
      checkInProgress: 0,
    };
  }

  const participants = tournament.participants || [];
  const capacity = tournament.maxParticipants || 8;

  // Authoritative total count from backend currentParticipantCount, falling back to participants.length
  const totalRegistrations = typeof tournament.currentParticipantCount === "number"
    ? tournament.currentParticipantCount
    : participants.length;
  const approvedRegistrations = participants.filter(p => p.registrationApproved).length;
  const pendingRegistrations = Math.max(0, totalRegistrations - approvedRegistrations);
  const checkedInCount = participants.filter(p => p.registrationApproved && p.checkedIn).length;

  const availableSlots = Math.max(0, capacity - approvedRegistrations);
  const registrationProgress = capacity > 0 ? Math.round((totalRegistrations / capacity) * 100) : 0;
  const checkInProgress = approvedRegistrations > 0 ? Math.round((checkedInCount / approvedRegistrations) * 100) : 0;

  return {
    totalRegistrations,
    approvedRegistrations,
    pendingRegistrations,
    checkedInCount,
    capacity,
    availableSlots,
    registrationProgress,
    checkInProgress,
  };
}
