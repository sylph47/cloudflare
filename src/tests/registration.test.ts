import { Participant, Tournament, TournamentStatus, TournamentFormat } from "../types";
import { assert, assertEquals } from "./assertions";

// Core business logic functions recreated or imported for testing
function registerParticipant(
  tournament: Tournament,
  id: string,
  name: string,
  email: string,
  inviteCodeEntered?: string,
  playersCount: number = 1
): Tournament {
  const isFull = tournament.participants.filter(p => p.registrationApproved).length >= tournament.maxParticipants;
  
  // Registration closed checks
  if (!tournament.isRegistrationOpen) {
    throw new Error("Registration is closed");
  }

  // Invite code checks
  if (tournament.registrationType === 'private') {
    if (inviteCodeEntered !== tournament.inviteCode) {
      throw new Error("Invalid invite code");
    }
  }

  const isAlreadyRegistered = tournament.participants.some(p => p.id === id);
  if (isAlreadyRegistered) {
    throw new Error("Already registered");
  }

  let status: 'Pending' | 'Approved' | 'Rejected' = 'Pending';
  let approved = false;

  if (isFull) {
    throw new Error("Tournament is full");
  } else {
    if (tournament.registrationType === 'approval') {
      status = 'Pending';
      approved = false;
    } else {
      status = 'Approved';
      approved = true;
    }
  }

  // Team eligibility check
  const isEligible = tournament.type === 'Individual' || playersCount >= (tournament.minTeamSize || 3);

  const newPart: Participant = {
    id,
    name,
    email,
    registrationApproved: approved,
    registrationStatus: status as any,
    registeredAt: new Date().toISOString(),
    isEligible,
    checkedIn: false
  };

  return {
    ...tournament,
    participants: [...tournament.participants, newPart]
  };
}

function approveParticipant(tournament: Tournament, participantId: string): Tournament {
  const approvedCount = tournament.participants.filter(p => p.registrationApproved).length;
  return {
    ...tournament,
    participants: tournament.participants.map(p => {
      if (p.id === participantId) {
        return {
          ...p,
          registrationApproved: true,
          registrationStatus: 'Approved',
          seed: approvedCount + 1
        };
      }
      return p;
    })
  };
}

function rejectParticipant(tournament: Tournament, participantId: string): Tournament {
  return {
    ...tournament,
    participants: tournament.participants.map(p => {
      if (p.id === participantId) {
        return {
          ...p,
          registrationApproved: false,
          registrationStatus: 'Rejected',
          seed: undefined
        };
      }
      return p;
    })
  };
}

function withdrawParticipant(tournament: Tournament, participantId: string): Tournament {
  const updatedParts = tournament.participants.filter(part => part.id !== participantId);
  return {
    ...tournament,
    participants: updatedParts
  };
}

function checkInParticipant(tournament: Tournament, participantId: string, checkedIn: boolean = true): Tournament {
  return {
    ...tournament,
    participants: tournament.participants.map(p => {
      if (p.id === participantId) {
        return {
          ...p,
          checkedIn,
          checkedInAt: checkedIn ? new Date().toISOString() : undefined,
          checkedOutAt: !checkedIn ? new Date().toISOString() : undefined
        };
      }
      return p;
    })
  };
}

function closeCheckInAndRunActions(tournament: Tournament): Tournament {
  let updatedParts = [...tournament.participants];
  
  // 1. Remove unchecked if configured
  if (tournament.removeUncheckedOnCheckInClose) {
    updatedParts = updatedParts.filter(p => !p.registrationApproved || p.checkedIn);
  }

  return {
    ...tournament,
    participants: updatedParts
  };
}

function validateTournamentStart(tournament: Tournament): { valid: boolean; message?: string } {
  if (tournament.isRegistrationOpen) {
    return { valid: false, message: "Cannot start tournament: Registration is still open. Please close registration first." };
  }

  const approvedCount = tournament.participants.filter(p => p.registrationApproved).length;
  const minRequired = tournament.format === TournamentFormat.DOUBLE_ELIMINATION ? 4 : 2;

  if (approvedCount < minRequired) {
    return { 
      valid: false, 
      message: `Cannot start tournament: Minimum participant count not reached. You have only ${approvedCount} approved participant(s) but need at least ${minRequired}.` 
    };
  }

  if (tournament.checkInEnabled) {
    const unchecked = tournament.participants.filter(p => p.registrationApproved && !p.checkedIn);
    if (unchecked.length > 0) {
      return { 
        valid: false, 
        message: `Cannot start tournament: ${unchecked.length} approved participant(s) have not checked in.` 
      };
    }
  }

  return { valid: true };
}

// Initial dummy tournament helper
function createMockTournament(fields: Partial<Tournament> = {}): Tournament {
  return {
    id: "t-mock",
    name: "Mock Tournament",
    game: "Chess",
    format: TournamentFormat.SINGLE_ELIMINATION,
    type: "Individual",
    maxParticipants: 4,
    isRegistrationOpen: true,
    startDate: "2026-07-01",
    description: "Mock",
    status: TournamentStatus.SETUP,
    organizerName: "Organizer",
    announcements: [],
    participants: [],
    rounds: [],
    registrationType: 'public',
    checkInEnabled: true,
    removeUncheckedOnCheckInClose: true,
    ...fields
  };
}

export const registrationTests = {
  name: "Tournament Registration & Check-In System",
  tests: [
    {
      name: "Public Registration auto-approves under capacity",
      fn: () => {
        let t = createMockTournament({ registrationType: 'public', maxParticipants: 4 });
        t = registerParticipant(t, "p1", "Player One", "p1@example.com");
        
        assertEquals(t.participants.length, 1, "Should have 1 participant");
        assertEquals(t.participants[0].registrationStatus, 'Approved', "Should be Approved");
        assert(t.participants[0].registrationApproved, "registrationApproved should be true");
      }
    },
    {
      name: "Approval Workflow requires manual intervention",
      fn: () => {
        let t = createMockTournament({ registrationType: 'approval' });
        t = registerParticipant(t, "p1", "Player One", "p1@example.com");

        assertEquals(t.participants[0].registrationStatus, 'Pending', "Should be Pending");
        assert(!t.participants[0].registrationApproved, "registrationApproved should be false");

        // Organizer approves
        t = approveParticipant(t, "p1");
        assertEquals(t.participants[0].registrationStatus, 'Approved', "Should be promoted to Approved");
        assert(t.participants[0].registrationApproved, "registrationApproved should be true");

        // Reject participant
        t = rejectParticipant(t, "p1");
        assertEquals(t.participants[0].registrationStatus, 'Rejected', "Should be Rejected");
        assert(!t.participants[0].registrationApproved, "registrationApproved should be false");
      }
    },
    {
      name: "Team Registration checks minimum roster size eligibility",
      fn: () => {
        let t = createMockTournament({ type: 'Team', minTeamSize: 3 });
        
        // Register under size
        t = registerParticipant(t, "t1", "Alpha Team", "alpha@example.com", undefined, 2);
        assertEquals(t.participants[0].isEligible, false, "Team Alpha should be ineligible (size 2 < 3)");

        // Register meeting size
        t = registerParticipant(t, "t2", "Beta Team", "beta@example.com", undefined, 3);
        assertEquals(t.participants[1].isEligible, true, "Team Beta should be eligible (size 3 >= 3)");
      }
    },
    {
      name: "Individual Registration with private invite code",
      fn: () => {
        let t = createMockTournament({ registrationType: 'private', inviteCode: "SECRET123" });
        
        // Joining with wrong code throws
        try {
          registerParticipant(t, "p1", "Player 1", "p1@example.com", "WRONGCODE");
          assert(false, "Should have thrown for wrong invite code");
        } catch (e: any) {
          assertEquals(e.message, "Invalid invite code", "Should throw invalid invite code");
        }

        // Joining with correct code works
        t = registerParticipant(t, "p1", "Player 1", "p1@example.com", "SECRET123");
        assertEquals(t.participants[0].registrationStatus, 'Approved', "Should be registered as Approved");
      }
    },
    {
      name: "Check-in workflow supports checkedIn and check-in times",
      fn: () => {
        let t = createMockTournament();
        t = registerParticipant(t, "p1", "Player 1", "p1@example.com");
        
        // Initially not checked in
        assertEquals(t.participants[0].checkedIn, false, "Should not be checked in yet");

        // Check in
        t = checkInParticipant(t, "p1", true);
        assertEquals(t.participants[0].checkedIn, true, "Should now be checked in");
        assert(!!t.participants[0].checkedInAt, "Should have check-in timestamp");
      }
    },
    {
      name: "Tournament Start Validation checks rules and check-ins",
      fn: () => {
        let t = createMockTournament({ isRegistrationOpen: true, checkInEnabled: true });
        t = registerParticipant(t, "p1", "Player 1", "p1@example.com");
        t = registerParticipant(t, "p2", "Player 2", "p2@example.com");

        // 1. Fails if registration is still open
        let validation = validateTournamentStart(t);
        assertEquals(validation.valid, false, "Should fail because registration is open");
        assert(validation.message?.includes("Registration is still open"), "Must report registration open");

        // Close registration
        t.isRegistrationOpen = false;

        // 2. Fails if check-in enabled but they haven't checked in
        validation = validateTournamentStart(t);
        assertEquals(validation.valid, false, "Should fail because participants didn't check in");
        assert(validation.message?.includes("have not checked in"), "Must report unchecked-in");

        // Check them in
        t = checkInParticipant(t, "p1", true);
        t = checkInParticipant(t, "p2", true);

        // 3. Succeeds now
        validation = validateTournamentStart(t);
        assertEquals(validation.valid, true, "Should succeed starting tournament");
      }
    },
    {
      name: "Organizer overrides: Force check-in",
      fn: () => {
        let t = createMockTournament({ maxParticipants: 2 });
        t = registerParticipant(t, "p1", "Player 1", "p1@example.com");
        
        // Force check-out
        t = checkInParticipant(t, "p1", false);
        assertEquals(t.participants[0].checkedIn, false, "Should be checked out");

        // Force check-in
        t = checkInParticipant(t, "p1", true);
        assertEquals(t.participants[0].checkedIn, true, "Organizer force check-in should work");
      }
    }
  ]
};
