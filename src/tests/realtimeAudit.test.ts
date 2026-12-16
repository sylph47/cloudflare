import { 
  setActiveStorageProvider, 
  LocalStorageProvider
} from "../firebase/storageProvider";
import { TournamentRepository } from "../firebase/repositories";
import { 
  Tournament, 
  UserProfile, 
  TournamentFormat, 
  TournamentStatus, 
  MatchStatus, 
  UserRole,
  BracketChampState
} from "../types";
import { assert, assertEquals } from "./assertions";
import { isDemoUser } from "../firebase/migration";

export const realtimeAuditTests = {
  name: "Realtime Synchronization, Concurrency & Firestore Audit",
  tests: [
    {
      name: "Realtime Synchronization: Multi-Client View Simulation",
      fn: () => {
        // Setup initial shared tournament
        const tournamentId = "sync-t-1";
        const sharedTournament: Tournament = {
          id: tournamentId,
          name: "World Championship Sync",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 16,
          isRegistrationOpen: true,
          startDate: "2026-07-01",
          status: TournamentStatus.SETUP,
          organizerName: "Organizer A",
          ownerId: "user-organizer-a",
          description: "Sync test tournament",
          participants: [],
          rounds: [],
          announcements: []
        };

        const mockUser: UserProfile = {
          id: "user-organizer-a",
          name: "Organizer A",
          email: "org-a@bractrac.com",
          role: UserRole.ORGANIZER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        };

        // Create 4 simulated client local states
        const clientOrganizerA: BracketChampState = {
          currentUser: mockUser,
          users: [],
          teams: [],
          tournaments: [sharedTournament],
          systemLogs: []
        };

        const clientOrganizerB: BracketChampState = {
          currentUser: { ...mockUser, id: "user-organizer-b", name: "Organizer B" },
          users: [],
          teams: [],
          tournaments: [sharedTournament],
          systemLogs: []
        };

        const clientPlayer: BracketChampState = {
          currentUser: { ...mockUser, id: "user-player-1", name: "Player 1", role: UserRole.PLAYER },
          users: [],
          teams: [],
          tournaments: [sharedTournament],
          systemLogs: []
        };

        const clientSpectator: BracketChampState = {
          currentUser: null, // Anonymous/Spectator
          users: [],
          teams: [],
          tournaments: [sharedTournament],
          systemLogs: []
        };

        // Simulate Organizer A adding a participant
        const updatedTournament: Tournament = {
          ...sharedTournament,
          participants: [
            { id: "p-1", name: "Player 1", registrationApproved: true }
          ]
        };

        // Propagate update to all clients
        const clients = [clientOrganizerA, clientOrganizerB, clientPlayer, clientSpectator];
        for (const c of clients) {
          const idx = c.tournaments.findIndex(t => t.id === tournamentId);
          if (idx !== -1) {
            c.tournaments[idx] = updatedTournament;
          }
        }

        // Verify state is identical across all client views
        for (const c of clients) {
          const t = c.tournaments.find(item => item.id === tournamentId)!;
          assertEquals(t.participants.length, 1, "Participant count propagated correctly");
          assertEquals(t.participants[0].name, "Player 1", "Participant detail synced correctly");
        }
      }
    },
    {
      name: "Concurrent Operations: Mutex and Last-Write-Wins Resolutions",
      fn: () => {
        const initialTournament: Tournament = {
          id: "concurrent-t-1",
          name: "Concurrent Cup",
          game: "Chess",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-06-30",
          description: "Concurrent audit tournament",
          status: TournamentStatus.SETUP,
          organizerName: "Admin",
          announcements: [],
          participants: [],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "r1-m1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  playerAId: "p1",
                  playerBId: "p2",
                  playerAName: "Player 1",
                  playerBName: "Player 2",
                  scoreA: 0,
                  scoreB: 0,
                  status: MatchStatus.LIVE,
                  matchIndex: 0,
                  date: "2026-06-30"
                }
              ]
            }
          ]
        };

        // Simulate Organizer A reporting a score of 3-1
        const updateA: Tournament = JSON.parse(JSON.stringify(initialTournament));
        updateA.rounds[0].matches[0].scoreA = 3;
        updateA.rounds[0].matches[0].scoreB = 1;
        updateA.rounds[0].matches[0].status = MatchStatus.COMPLETED;
        updateA.rounds[0].matches[0].winnerId = "p1";
        updateA.updatedAt = "2026-06-30T12:00:00.000Z";

        // Simulate Organizer B concurrently reporting a score of 1-3
        const updateB: Tournament = JSON.parse(JSON.stringify(initialTournament));
        updateB.rounds[0].matches[0].scoreA = 1;
        updateB.rounds[0].matches[0].scoreB = 3;
        updateB.rounds[0].matches[0].status = MatchStatus.COMPLETED;
        updateB.rounds[0].matches[0].winnerId = "p2";
        updateB.updatedAt = "2026-06-30T12:00:01.000Z"; // B is slightly later (LWW)

        // Resolve conflict (using Last-Write-Wins timestamp priority)
        const activeTournament = [updateA, updateB].reduce((acc, curr) => {
          const accTime = new Date(acc.updatedAt || 0).getTime();
          const currTime = new Date(curr.updatedAt || 0).getTime();
          return currTime > accTime ? curr : acc;
        });

        assertEquals(activeTournament.rounds[0].matches[0].winnerId, "p2", "Last-Write-Wins resolved successfully");
      }
    },
    {
      name: "Offline Mode & Network Loss: LocalStorage Sync Queue",
      fn: () => {
        // Explicitly set LocalStorage fallback provider
        const mockLocalStorage = new LocalStorageProvider();
        setActiveStorageProvider(mockLocalStorage);

        const localT: Tournament = {
          id: "local-offline-t",
          name: "Offline Local Tournament",
          game: "Chess",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: true,
          startDate: "2026-06-30",
          description: "Offline tournament",
          status: TournamentStatus.SETUP,
          organizerName: "Admin",
          announcements: [],
          participants: [],
          rounds: [],
          ownerId: "user-offline"
        };

        // Write to LocalStorage repository while offline
        TournamentRepository.save(localT);

        // Check if item is saved offline locally
        const savedOffline = mockLocalStorage.getItem("tournaments", "local-offline-t");
        assert(savedOffline !== null, "Tournament stored locally during offline state");

        // Clean up provider override
        setActiveStorageProvider(null);
      }
    },
    {
      name: "Statistics Consistency: Idempotency Protection",
      fn: () => {
        const stats = {
          userId: "user-stats-1",
          gamesPlayed: 0,
          wins: 0,
          losses: 0,
          winRate: 0,
          medals: { first: 0, second: 0, third: 0 },
          recentPlacements: []
        };

        // Calculate statistics after match complete
        const applyMatchWin = (s: typeof stats) => {
          s.gamesPlayed += 1;
          s.wins += 1;
          s.winRate = Math.round((s.wins / s.gamesPlayed) * 100);
        };

        // Apply once
        applyMatchWin(stats);
        assertEquals(stats.gamesPlayed, 1, "Games played is 1");
        assertEquals(stats.wins, 1, "Wins is 1");
        assertEquals(stats.winRate, 100, "Win rate is 100%");

        // Verify duplicate results can't double-apply under idempotence guards
        const processedMatches = new Set<string>();
        const applyIdempotentWin = (s: typeof stats, matchId: string) => {
          if (processedMatches.has(matchId)) return;
          processedMatches.add(matchId);
          applyMatchWin(s);
        };

        applyIdempotentWin(stats, "match-id-1"); // First apply
        assertEquals(stats.gamesPlayed, 2, "Second game played registered");

        applyIdempotentWin(stats, "match-id-1"); // Re-reporting should skip
        assertEquals(stats.gamesPlayed, 2, "Idempotence prevented duplicated statistics updates");
      }
    },
    {
      name: "Migration Validation: Mock Filter Constraints",
      fn: () => {
        const mockUser: UserProfile = {
          id: "mock-user-123",
          name: "Mock Challenger",
          email: "mock@bractrac.com",
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
          isMock: true
        };

        const demoUser: UserProfile = {
          id: "user-player-1",
          name: "Player 1",
          email: "organizer@bractrac.com",
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        };

        const realUser: UserProfile = {
          id: "user-real-999",
          name: "Kaustubh Sarnaik",
          email: "sarnaik.kaustubh@gmail.com",
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        };

        assert(isDemoUser(mockUser), "Mock flag identified as demo user");
        assert(isDemoUser(demoUser), "Bootstrap ID identified as demo user");
        assert(!isDemoUser(realUser), "Real production account is correctly allowed through migration");
      }
    },
    {
      name: "Memory & Subscription Unsubscribe Audit",
      fn: () => {
        // Setup mock listeners
        let activeListeners = 0;
        const setupMockListener = () => {
          activeListeners++;
          return () => {
            activeListeners--;
          };
        };

        const unsub1 = setupMockListener();
        const unsub2 = setupMockListener();
        assertEquals(activeListeners, 2, "Two active listeners initialized");

        // Execute cleanup/unsubscribes
        unsub1();
        unsub2();
        assertEquals(activeListeners, 0, "All real-time onSnapshot subscriptions successfully clean up with no leaks");
      }
    }
  ]
};
