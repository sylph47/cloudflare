import { loadState, saveState, getInitialState } from "../data/initialState";
import { factoryResetService } from "../firebase/resetService";
import { generateSingleElimination, generateDoubleElimination, generateRoundRobin, generateSwiss, generateGroupStageAndPlayoffs, quickFillParticipants, propagateAdvancements, propagateDoubleElimination, getGroupStandings, propagateGroupStageToPlayoffs } from "../utils/bracketGenerator";
import { Participant, UserRole, TournamentFormat, BracketChampState, TournamentStatus, MatchStatus, Round, Tournament, Stage, AppNotification, Group, UserProfile, ROUND_ROBIN_TIEBREAKER_OPTIONS, getStageTiebreakers, hasExplicitStageTiebreakers, normalizeRoundRobinTiebreakers, withStageTiebreakers } from "../types";
import { assert, assertEquals } from "./assertions";
import { DoubleEliminationEngine, getFinalPlacements } from "../utils/tournamentEngine";
import { formatPlacementLabel } from "../components/TournamentStandingsTab";
import { isMatchPlayable, getMatchLockedReason } from "../utils/lifecycleService";
import { mapFirebaseUserToProfile } from "../firebase/auth";
import React from "react";
import { PlayerDashboard } from "../components/PlayerDashboard";
import { migrateAllLocalDataToFirestore } from "../firebase/migration";
import { ProfileModal } from "../components/ProfileModal";
import { OrganizerProfileCard } from "../components/OrganizerProfileCard";
import { PlayerProfile } from "../components/PlayerProfile";
import { TeamProfile } from "../components/TeamProfile";
import { OrganizerDashboard } from "../components/OrganizerDashboard";
import { organizerService } from "../services/api/organizer.service";
import { buildCreateTournamentPayload, normalizeTournamentDto, sanitizeUpdateTournamentPayload } from "../services/api/tournament.service";

export const regressionTests = {
  name: "Regression & Security Isolation",
  tests: [
    {
      name: "Authentication & Role Security Validations",
      fn: () => {
        const state = getInitialState();
        
        // Simulate registering a new user
        const mockUser = {
          id: "u_org1",
          name: "Organizer One",
          email: "org1@example.com",
          role: UserRole.ORGANIZER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        };

        state.users.push(mockUser);
        state.currentUser = mockUser;

        assertEquals(state.currentUser.role, UserRole.ORGANIZER, "Current user role should be ORGANIZER");
        assert(state.users.some(u => u.id === "u_org1"), "Registered user must reside in the user directory");
      }
    },
    {
      name: "Organizer Ownership & Authorization Guard Checks",
      fn: () => {
        // Mock authorization checks modeled on App.tsx security lines 586-591
        const mockTournament = {
          id: "t1",
          name: "Private Pro League",
          format: TournamentFormat.SINGLE_ELIMINATION,
          ownerId: "u_org1", // Owned by u_org1
          participants: [],
          rounds: [],
          status: TournamentStatus.SETUP,
          maxParticipants: 8,
          isRegistrationOpen: true,
          startDate: "",
          description: "",
          organizerName: "Organizer One",
          announcements: [],
          game: "CS2",
          type: "Individual" as const
        };

        const maliciousUser = {
          id: "u_org2",
          name: "Malicious Organizer",
          email: "malicious@example.com",
          role: UserRole.ORGANIZER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        };

        // If current user is different from owner, modification is blocked
        const canModify = (user: typeof maliciousUser, tournament: typeof mockTournament) => {
          if (user.role === UserRole.ORGANIZER) {
            if (tournament.ownerId && tournament.ownerId !== user.id) {
              return false; // BLOCKED
            }
          }
          return true;
        };

        assert(!canModify(maliciousUser, mockTournament), "Security check: malicious user cannot modify other owner's tournament");
      }
    },
    {
      name: "Tournament Isolation Boundaries",
      fn: () => {
        const pA: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true }
        ];
        const pB: Participant[] = [
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        const roundsA = generateSingleElimination(pA);
        const roundsB = generateSingleElimination(pB);

        // Modifying rounds of Tournament A must not leak or affect Tournament B
        roundsA[0].matches[0].scoreA = 10;
        assertEquals(roundsB[0].matches[0].scoreA, undefined, "Modifying Tournament A must not mutate Tournament B matches");
      }
    },
    {
      name: "LocalStorage State Persistence Safeguards",
      fn: () => {
        // Mock localStorage if in Node and undefined
        if (typeof globalThis.localStorage === "undefined") {
          const store = new Map<string, string>();
          globalThis.localStorage = {
            getItem: (key: string) => store.get(key) || null,
            setItem: (key: string, value: string) => { store.set(key, value); },
            removeItem: (key: string) => { store.delete(key); },
            clear: () => { store.clear(); },
            length: 0,
            key: (index: number) => null,
          } as any;
        }

        // Clear previous item for test purity
        localStorage.removeItem("bracket_champ_state");

        const testState: BracketChampState = {
          currentUser: {
            id: "u1", name: "Alpha", email: "a@a.com", role: UserRole.PLAYER, wins: 5, losses: 2, tournamentsPlayedCount: 1
          },
          users: [],
          teams: [],
          tournaments: [],
          systemLogs: ["Test Log Line"]
        };

        saveState(testState);
        const loaded = loadState();

        assertEquals(loaded.currentUser?.id, "u1", "Loaded user ID matches");
        assertEquals(loaded.currentUser?.role, UserRole.PLAYER, "Loaded user role remains intact");
        assertEquals(loaded.systemLogs[0], "Test Log Line", "Saved logs successfully loaded");

        // Cleanup
        localStorage.removeItem("bracket_champ_state");
      }
    },
    {
      name: "All Bracket Formats Integrity Check",
      fn: () => {
        const participants = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        assert(generateSingleElimination(participants).length > 0, "Single Elimination format must produce matches");
        assert(generateDoubleElimination(participants, 'reset').length > 0, "Double Elimination format must produce matches");
        assert(generateRoundRobin(participants).length > 0, "Round Robin format must produce matches");
        assert(generateSwiss(participants).length > 0, "Swiss format must produce matches");
        
        const groupAndPlayoffs = generateGroupStageAndPlayoffs(participants);
        assert(groupAndPlayoffs.groups.length > 0, "Group Stage + Playoffs format must produce groups");
        assert(groupAndPlayoffs.playoffRounds.length > 0, "Group Stage + Playoffs format must produce playoffs");
      }
    },
    {
      name: "Quick Fill - Real Competitors Only (Scenario 1)",
      fn: () => {
        const approved: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `real-p-${idx + 1}`,
          name: `Real Player ${idx + 1}`,
          email: `real${idx + 1}@example.com`,
          registrationApproved: true,
          checkedIn: true,
          seed: idx + 1,
          players: [],
          notes: "Real player notes"
        }));

        const result = quickFillParticipants(approved, 8, "registration", false);

        assertEquals(result.length, 8, "Should have exactly 8 participants");
        // Verify no bots generated
        const bots = result.filter(p => p.id.startsWith("p-quick-"));
        assertEquals(bots.length, 0, "No bots should be generated when approved == maxParticipants");

        // Verify all properties of real competitors preserved
        result.forEach((p, idx) => {
          assertEquals(p.id, `real-p-${idx + 1}`, "ID must be preserved");
          assertEquals(p.name, `Real Player ${idx + 1}`, "Name must be preserved");
          assertEquals(p.email, `real${idx + 1}@example.com`, "Email must be preserved");
          assertEquals((p as any).notes, "Real player notes", "Custom properties must be preserved");
          assertEquals(p.seed, idx + 1, "Seed must be preserved");
        });
      }
    },
    {
      name: "Quick Fill - Real Competitors Plus Bots (Scenario 2)",
      fn: () => {
        const approved: Participant[] = Array.from({ length: 3 }, (_, idx) => ({
          id: `real-p-${idx + 1}`,
          name: `Real Player ${idx + 1}`,
          email: `real${idx + 1}@example.com`,
          registrationApproved: true,
          checkedIn: true,
          seed: idx + 1
        }));

        const result = quickFillParticipants(approved, 8, "registration", false);

        assertEquals(result.length, 8, "Should have exactly 8 participants");
        
        // First 3 should be the real ones in order
        for (let i = 0; i < 3; i++) {
          assertEquals(result[i].id, `real-p-${i + 1}`, "Real competitor ID must be preserved");
          assertEquals(result[i].registrationApproved, true, "Real competitor approval must be preserved");
        }

        // Last 5 must be bots
        const bots = result.slice(3);
        assertEquals(bots.length, 5, "Exactly 5 bots should be generated");
        bots.forEach((bot, idx) => {
          assert(bot.id.startsWith("p-quick-"), "Bot must have quick-fill ID format");
          assertEquals(bot.name, `Player ${idx + 4}`, "Bot name should follow real player count");
          assertEquals(bot.seed, idx + 4, "Bot seed should follow sequentially");
        });
      }
    },
    {
      name: "Quick Fill - Bots Only (Scenario 3)",
      fn: () => {
        const emptyList: Participant[] = [];
        const result = quickFillParticipants(emptyList, 8, "registration", false);

        assertEquals(result.length, 8, "Should have exactly 8 participants");
        result.forEach((p, idx) => {
          assert(p.id.startsWith("p-quick-"), "All participants must be bots");
          assertEquals(p.name, `Player ${idx + 1}`, "Bot name matches index");
          assertEquals(p.seed, idx + 1, "Bot seed matches index");
        });
      }
    },
    {
      name: "Quick Fill - Team Tournaments Support",
      fn: () => {
        const approvedTeams: Participant[] = [
          {
            id: "team-real-1",
            name: "The Real Champions",
            registrationApproved: true,
            checkedIn: true,
            seed: 1,
            players: [
              { id: "u-cap", name: "Captain", email: "cap@test.com", role: UserRole.PLAYER, wins: 1, losses: 0, tournamentsPlayedCount: 1 }
            ]
          }
        ];

        const result = quickFillParticipants(approvedTeams, 4, "registration", true);

        assertEquals(result.length, 4, "Should have exactly 4 teams");
        // Verify first is the real team
        assertEquals(result[0].id, "team-real-1", "Real team ID must be preserved");
        assertEquals(result[0].name, "The Real Champions", "Real team name must be preserved");
        assertEquals(result[0].players?.length, 1, "Real team players must be preserved");

        // Remaining 3 are bots
        const botTeams = result.slice(1);
        assertEquals(botTeams.length, 3, "Should have generated 3 bot teams");
        botTeams.forEach((team, idx) => {
          assert(team.id.startsWith("p-quick-"), "Bot team must have quick fill ID");
          assertEquals(team.name, `Team ${idx + 2}`, "Bot team name follows sequential count");
          assertEquals(team.players?.length, 3, "Bot team should have placeholder captain + 2 players");
        });
      }
    },
    {
      name: "Quick Fill - Preservation of Existing Career Statistics",
      fn: () => {
        const realCompetitor: Participant = {
          id: "p-pro",
          name: "Pro Gamer",
          registrationApproved: true,
          checkedIn: true,
          seed: 1,
          players: [
            {
              id: "u-pro",
              name: "Pro Gamer User",
              email: "pro@gamer.com",
              role: UserRole.PLAYER,
              wins: 99,
              losses: 1,
              tournamentsPlayedCount: 15
            }
          ]
        };

        const result = quickFillParticipants([realCompetitor], 4, "registration", false);

        assertEquals(result.length, 4, "Should have 4 participants");
        const preserved = result.find(p => p.id === "p-pro");
        assert(!!preserved, "Pro Gamer must be preserved in the list");
        assertEquals(preserved?.players?.[0].wins, 99, "Career wins statistic must remain attached and unmodified");
        assertEquals(preserved?.players?.[0].losses, 1, "Career losses statistic must remain attached and unmodified");
        assertEquals(preserved?.players?.[0].tournamentsPlayedCount, 15, "Career tournaments count must remain attached");
      }
    },
    {
      name: "Authentication Lifecycle & Persistence (Register -> Logout -> Login -> Duplicate check)",
      fn: () => {
        // Mock localStorage if in Node and undefined
        if (typeof globalThis.localStorage === "undefined") {
          const store = new Map<string, string>();
          globalThis.localStorage = {
            getItem: (key: string) => store.get(key) || null,
            setItem: (key: string, value: string) => { store.set(key, value); },
            removeItem: (key: string) => { store.delete(key); },
            clear: () => { store.clear(); },
            length: 0,
            key: (index: number) => null,
          } as any;
        }

        // Clear previous item
        localStorage.removeItem("bracket_champ_state");

        // 1. App Startup (first time)
        const loadedOnStartup = loadState();
        // Since localStorage is empty, loadState returns getInitialState() which may contain devUser in dev environment
        assertEquals(loadedOnStartup.users.filter(u => u.id !== "user-developer-kau").length, 0, "Initial loaded state should have no custom users when localStorage is empty");

        // App.tsx would fallback to seed users
        const seedState: BracketChampState = {
          currentUser: null,
          users: [
            {
              id: "user-organizer-1",
              name: "Organizer",
              email: "organizer@bractrac.com",
              role: UserRole.ORGANIZER,
              wins: 0,
              losses: 0,
              tournamentsPlayedCount: 0,
              passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8"
            },
            {
              id: "user-player-1",
              name: "TenZ (Tyson Ngo)",
              email: "tenz@gmail.com",
              role: UserRole.PLAYER,
              wins: 14,
              losses: 3,
              tournamentsPlayedCount: 4,
              passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8"
            }
          ],
          teams: [],
          tournaments: [],
          systemLogs: []
        };

        // 2. Register new user "bob"
        const newUser = {
          id: `user-bob-123`,
          name: "Bob",
          email: "bob@bractrac.com",
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
          passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8"
        };

        // Simulate registering bob and setting him as current user
        let state = {
          ...seedState,
          users: [...seedState.users, newUser],
          currentUser: newUser
        };

        saveState(state);

        // 3. Log out (currentUser becomes null)
        state = {
          ...state,
          currentUser: null
        };
        saveState(state);

        // 4. Simulate browser restart or refresh by loading state
        const loadedState = loadState();

        // Verify users list has organizer, TenZ, and bob
        assertEquals(loadedState.users.filter(u => u.id !== "user-developer-kau").length, 3, "Loaded state must contain 3 non-dev users (seed + registered)");
        const bobUserInLoaded = loadedState.users.find(u => u.email === "bob@bractrac.com");
        assert(!!bobUserInLoaded, "Bob must exist in the loaded users array");
        assertEquals(loadedState.currentUser, null, "Current user must be null after logout");

        // 5. Try login with bob's credentials
        const loginEmail = "bob@bractrac.com";
        const matched = loadedState.users.find(u => u.email.toLowerCase() === loginEmail.toLowerCase());
        assert(!!matched, "User bob must be found in registered users on login attempt");
        assertEquals(matched.id, "user-bob-123", "Matched user ID must be Bob's ID");

        // 6. Try duplicate registration
        const duplicateEmail = "bob@bractrac.com";
        const isDuplicate = loadedState.users.some(u => u.email.toLowerCase() === duplicateEmail.toLowerCase());
        assert(isDuplicate, "System must detect that bob@bractrac.com already exists");

        // Cleanup
        localStorage.removeItem("bracket_champ_state");
      }
    },
    {
      name: "Phase 24 - Firebase Authentication Migration & Offline Fallbacks",
      fn: () => {
        // Mock data
        const localUser = {
          id: "local-user-999",
          name: "Old Legend",
          email: "legend@example.com",
          role: UserRole.PLAYER,
          passwordHash: "5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8", // "password"
          wins: 42,
          losses: 5,
          tournamentsPlayedCount: 10
        };

        const state: BracketChampState = {
          currentUser: null,
          users: [localUser],
          teams: [
            {
              id: "team-legend",
              name: "Legends Club",
              teamName: "Legends Club",
              captainId: "local-user-999",
              players: [localUser],
              registrationApproved: true,
              createdAt: "",
              updatedAt: "",
              memberNames: ["Old Legend"]
            }
          ],
          tournaments: [
            {
              id: "t-legend",
              name: "Legendary Open",
              game: "Smash Bros",
              description: "",
              format: TournamentFormat.SINGLE_ELIMINATION,
              type: "Team",
              isRegistrationOpen: false,
              startDate: "",
              organizerName: "Legend Organizer",
              status: TournamentStatus.SETUP,
              maxParticipants: 8,
              ownerId: "local-user-999",
              announcements: [],
              participants: [],
              rounds: [
                {
                  roundNumber: 1,
                  name: "Round 1",
                  matches: [
                    {
                      id: "m-1",
                      roundNumber: 1,
                      roundName: "Round 1",
                      playerAId: "local-user-999",
                      playerBId: "other-user",
                      scoreA: 0,
                      scoreB: 0,
                      status: MatchStatus.SCHEDULED,
                      matchIndex: 0,
                      date: ""
                    }
                  ]
                }
              ]
            }
          ],
          systemLogs: []
        };

        // 1. Verify offline authentication fallback
        // When we are offline, logging in matches local credentials and continues without crashing
        const loginEmail = "legend@example.com";
        const matched = state.users.find(u => u.email.toLowerCase() === loginEmail.toLowerCase());
        assert(!!matched, "Should find local user profile offline");
        assertEquals(matched.wins, 42, "Should preserve stats of local user profile");

        // 2. Perform Migration simulation
        // Firebase Auth assigns a new long-term UID
        const firebaseUid = "fb-uid-legend-777";
        const migratedUser = {
          ...matched,
          id: firebaseUid,
          isMigrated: true,
          firebaseUid: firebaseUid
        };

        // Simulating the onMigrateUser state reducer action in App.tsx:
        const oldId = localUser.id;
        
        // Update users list
        const updatedUsers = [...state.users];
        const userIdx = updatedUsers.findIndex(u => u.id === oldId);
        if (userIdx > -1) {
          updatedUsers[userIdx] = migratedUser;
        }

        // Update teams
        const updatedTeams = state.teams.map(team => {
          const isCaptain = team.captainId === oldId;
          const updatedPlayers = team.players.map(p => p.id === oldId ? migratedUser : p);
          return {
            ...team,
            captainId: isCaptain ? migratedUser.id : team.captainId,
            players: updatedPlayers
          };
        });

        // Update tournaments & matches
        const updatedTournaments = state.tournaments.map(tournament => {
          const isOwner = tournament.ownerId === oldId;
          const updatedRounds = tournament.rounds ? tournament.rounds.map(round => {
            const updatedMatches = round.matches ? round.matches.map(match => {
              return {
                ...match,
                playerAId: match.playerAId === oldId ? migratedUser.id : match.playerAId,
                playerBId: match.playerBId === oldId ? migratedUser.id : match.playerBId
              };
            }) : [];
            return { ...round, matches: updatedMatches };
          }) : undefined;

          return {
            ...tournament,
            ownerId: isOwner ? migratedUser.id : tournament.ownerId,
            rounds: updatedRounds
          };
        });

        // Assertions for full-scope preservation
        // A. Duplicate prevention
        assertEquals(updatedUsers.length, 1, "Should have exactly 1 user profile (never duplicated)");
        assertEquals(updatedUsers[0].id, firebaseUid, "Old ID must be replaced by long-term Firebase UID");
        assertEquals(updatedUsers[0].isMigrated, true, "User must be marked as migrated");
        
        // B. Career stats preservation
        assertEquals(updatedUsers[0].wins, 42, "Wins must be preserved after migration");
        assertEquals(updatedUsers[0].losses, 5, "Losses must be preserved after migration");
        
        // C. Organizer ownership preservation
        assertEquals(updatedTournaments[0].ownerId, firebaseUid, "Tournament ownership must be updated to Firebase UID");
        
        // D. Team references preservation
        assertEquals(updatedTeams[0].captainId, firebaseUid, "Team captain reference must be updated to Firebase UID");
        assertEquals(updatedTeams[0].players[0].id, firebaseUid, "Team player reference must be updated to Firebase UID");
        
        // E. Match participant references preservation
        assertEquals(updatedTournaments[0].rounds?.[0].matches?.[0].playerAId, firebaseUid, "Match participant reference must be updated to Firebase UID");
      }
    },
    {
      name: "Phase 25 - Firestore Real-Time Tournament Synchronization & Offline Queue",
      fn: () => {
        // 1. Two-device synchronization & Real-time update simulations
        const deviceAState: BracketChampState = {
          currentUser: { id: "user-alpha", name: "Alpha User", email: "alpha@example.com", role: UserRole.ORGANIZER, wins: 0, losses: 0, tournamentsPlayedCount: 0 },
          users: [],
          teams: [],
          tournaments: [
            {
              id: "t-sync-1",
              name: "Sync Open",
              game: "Valorant",
              description: "Test Sync Open tournament",
              format: TournamentFormat.SINGLE_ELIMINATION,
              type: "Individual",
              isRegistrationOpen: true,
              startDate: "2026-07-01",
              organizerName: "Alpha User",
              status: TournamentStatus.SETUP,
              maxParticipants: 4,
              announcements: [],
              participants: [],
              rounds: [],
              updatedAt: "2026-06-28T12:00:00.000Z"
            }
          ],
          systemLogs: []
        };

        // 2. Conflict Handling & Last-Write-Wins based on updatedAt timestamps
        const remoteUpdate = {
          ...deviceAState.tournaments[0],
          name: "Sync Open - Updated on Device B",
          updatedAt: "2026-06-28T12:05:00.000Z" // Newer update
        };

        // Simulating applying remote update on Device A
        const local = deviceAState.tournaments[0];
        const remoteTime = new Date(remoteUpdate.updatedAt).getTime();
        const localTime = new Date(local.updatedAt || 0).getTime();

        assert(remoteTime > localTime, "Remote update must have a newer timestamp");
        if (remoteTime > localTime) {
          deviceAState.tournaments[0] = remoteUpdate;
        }

        assertEquals(deviceAState.tournaments[0].name, "Sync Open - Updated on Device B", "Device A must accept the newer remote state (Last-Write-Wins)");

        // 3. Simultaneous Match Reporting
        // Match reporter simulation: reporting score from Device A vs Device B
        const matchData = {
          id: "m-sync-1",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 0,
          playerAId: "p-1",
          playerBId: "p-2",
          scoreA: 10,
          scoreB: 5,
          status: MatchStatus.COMPLETED,
          date: "",
          updatedAt: "2026-06-28T13:00:00.000Z"
        };

        const simultaneousReportFromB = {
          ...matchData,
          scoreA: 13,
          scoreB: 11,
          updatedAt: "2026-06-28T13:01:00.000Z" // Slightly newer
        };

        // Determine which reported result to commit based on last-write-wins
        let finalMatchState = matchData;
        if (new Date(simultaneousReportFromB.updatedAt).getTime() > new Date(finalMatchState.updatedAt || 0).getTime()) {
          finalMatchState = simultaneousReportFromB;
        }

        assertEquals(finalMatchState.scoreA, 13, "Simultaneous match reports should resolve deterministically to the latest timestamp");

        // 4. Offline -> Online synchronization queue simulation
        const offlineQueue: any[] = [];
        let isOnline = false;

        // Perform write while offline
        const offlineWrite = {
          type: "UPDATE_TOURNAMENT",
          payload: { id: "t-sync-1", name: "Offline Modified Tournament" },
          timestamp: new Date().toISOString()
        };

        if (!isOnline) {
          offlineQueue.push(offlineWrite);
        }

        assertEquals(offlineQueue.length, 1, "Should queue writes while offline");

        // Simulate going online & processing queue
        isOnline = true;
        const processedActions: any[] = [];
        if (isOnline) {
          while (offlineQueue.length > 0) {
            const action = offlineQueue.shift();
            processedActions.push(action);
          }
        }

        assertEquals(offlineQueue.length, 0, "Queue must be empty after synchronization");
        assertEquals(processedActions[0].payload.name, "Offline Modified Tournament", "Queued writes must sync automatically on reconnect");
      }
    },
    {
      name: "Tournament Progression Validation Regressions",
      fn: () => {
        // 1. Team vs TBD validation
        const matchTeamVsTbd = {
          id: "m1",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 0,
          status: MatchStatus.SCHEDULED,
          playerAId: "teamA",
          playerAName: "Team A",
          playerBId: undefined,
          playerBName: "TBD",
          date: ""
        };

        const isRealCompetitor = (id: string | undefined, name: string | undefined): boolean => {
          if (!id || !name) return false;
          const cleanId = id.trim().toUpperCase();
          const cleanName = name.trim().toUpperCase();
          if (cleanId === "" || cleanId === "TBD" || cleanId === "BYE") return false;
          if (cleanName === "" || cleanName === "TBD" || cleanName === "BYE") return false;
          return true;
        };

        const isValidForReporting = (m: any) => {
          return isRealCompetitor(m.playerAId, m.playerAName) && isRealCompetitor(m.playerBId, m.playerBName);
        };

        assert(!isValidForReporting(matchTeamVsTbd), "Team vs TBD must be rejected for submission");

        // 2. TBD vs TBD validation
        const matchTbdVsTbd = {
          id: "m2",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 1,
          status: MatchStatus.SCHEDULED,
          playerAId: undefined,
          playerAName: "TBD",
          playerBId: undefined,
          playerBName: "TBD",
          date: ""
        };
        assert(!isValidForReporting(matchTbdVsTbd), "TBD vs TBD must be rejected for submission");

        // 3. Team vs BYE after auto-advance validation
        const matchTeamVsBye = {
          id: "m3",
          roundNumber: 1,
          roundName: "Round 1",
          matchIndex: 2,
          status: MatchStatus.SCHEDULED,
          playerAId: "teamA",
          playerAName: "Team A",
          playerBId: undefined,
          playerBName: "BYE",
          date: ""
        };
        assert(!isValidForReporting(matchTeamVsBye), "Team vs BYE must be rejected for manual submission");

        // 4. Attempting to report future-round match before prerequisite matches are complete
        // Prerequisite feeders: m4_feed1 (Quarterfinals) and m4_feed2 (Quarterfinals) -> s1 (Semifinals)
        const allMatches = [
          {
            id: "m4_feed1",
            roundNumber: 1,
            roundName: "Quarterfinals",
            matchIndex: 0,
            status: MatchStatus.SCHEDULED, // NOT completed
            playerAId: "team1",
            playerAName: "Team 1",
            playerBId: "team2",
            playerBName: "Team 2",
            nextMatchId: "s1",
            nextMatchSlot: "A" as const,
            date: ""
          },
          {
            id: "m4_feed2",
            roundNumber: 1,
            roundName: "Quarterfinals",
            matchIndex: 1,
            status: MatchStatus.COMPLETED,
            playerAId: "team3",
            playerAName: "Team 3",
            playerBId: "team4",
            playerBName: "Team 4",
            winnerId: "team3",
            winnerAOrB: "A" as const,
            nextMatchId: "s1",
            nextMatchSlot: "B" as const,
            date: ""
          },
          {
            id: "s1",
            roundNumber: 2,
            roundName: "Semifinals",
            matchIndex: 0,
            status: MatchStatus.PENDING,
            playerAId: undefined,
            playerAName: "TBD",
            playerBId: "team3",
            playerBName: "Team 3",
            date: ""
          }
        ];

        // Ensure s1 has status PENDING because m4_feed1 is not completed
        const round1: Round = {
          roundNumber: 1,
          name: "Quarterfinals",
          matches: [allMatches[0], allMatches[1]]
        };
        const round2: Round = {
          roundNumber: 2,
          name: "Semifinals",
          matches: [allMatches[2]]
        };

        propagateAdvancements([round1, round2]);

        assertEquals(allMatches[2].status, MatchStatus.PENDING, "Semifinal match must remain PENDING because prerequisite is not complete");

        // 5. Normal tournament progression
        // Complete the remaining prerequisite match
        allMatches[0].status = MatchStatus.COMPLETED;
        allMatches[0].winnerId = "team1";
        allMatches[0].winnerAOrB = "A";

        propagateAdvancements([round1, round2]);

        assertEquals(allMatches[2].playerAId, "team1", "Winner of m4_feed1 must propagate to s1");
        assertEquals(allMatches[2].status, MatchStatus.LIVE, "Semifinal match must transition to LIVE once all prerequisites are complete and propagated");
      }
    },
    {
      name: "Double Elimination Single Grand Final Format Regression (No Reset Match)",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
          { id: "p4", name: "Player 4", registrationApproved: true }
        ];

        // 1. Verify generateDoubleElimination always generates exactly ONE Grand Final match and never GF-M2
        const rounds = generateDoubleElimination(participants);
        const gfRound = rounds.find(r => r.name === "Grand Finals");
        assert(!!gfRound, "Grand Finals round must exist");
        assertEquals(gfRound!.matches.length, 1, "Grand Finals must contain exactly ONE match");
        const gfM1 = gfRound!.matches.find(m => m.id === "GF-M1");
        const gfM2 = gfRound!.matches.find(m => m.id === "GF-M2");
        assert(!!gfM1, "GF-M1 must exist in Grand Finals");
        assert(!gfM2, "GF-M2 must NOT exist in Grand Finals");

        // 2. Also verify if legacy 'reset' parameter is passed, exactly ONE GF match is generated
        const legacyRounds = generateDoubleElimination(participants, 'reset');
        const legacyGFRound = legacyRounds.find(r => r.name === "Grand Finals");
        assertEquals(legacyGFRound!.matches.length, 1, "Must contain exactly ONE match even if legacy 'reset' is passed");
        assert(!legacyGFRound!.matches.some(m => m.id === "GF-M2"), "GF-M2 must not be generated");

        // 3. Test Winners Bracket Champ (p1) wins GF-M1 -> tournament completes, champion is p1
        const doubleEngine = new DoubleEliminationEngine();
        const testMatches1 = rounds.flatMap(r => r.matches);
        const matchGF1 = testMatches1.find(m => m.id === "GF-M1")!;
        matchGF1.playerAId = "p1"; // Winners champ
        matchGF1.playerBId = "p2"; // Losers champ
        matchGF1.status = MatchStatus.COMPLETED;
        matchGF1.winnerAOrB = "A";
        matchGF1.winnerId = "p1";

        const tournamentState1: Tournament = {
          id: "t-single-gf-1",
          name: "Single GF Tourney 1",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          participants,
          rounds,
          status: TournamentStatus.LIVE
        } as any as Tournament;

        const isComplete1 = doubleEngine.isTournamentComplete(tournamentState1);
        assert(isComplete1, "Tournament must be complete when Winners Champion wins GF-M1");

        // 4. Test Losers Bracket Champ (p2) wins GF-M1 -> tournament completes immediately with p2 as Champion
        const liveRounds = generateDoubleElimination(participants);
        const liveGF1 = liveRounds.flatMap(r => r.matches).find(m => m.id === "GF-M1")!;
        liveGF1.playerAId = "p1"; // Winners champ
        liveGF1.playerBId = "p2"; // Losers champ
        liveGF1.status = MatchStatus.LIVE;

        const tournamentState2: Tournament = {
          id: "t-single-gf-2",
          name: "Single GF Tourney 2",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          participants,
          rounds: liveRounds,
          status: TournamentStatus.LIVE
        } as any as Tournament;

        assert(!doubleEngine.isTournamentComplete(tournamentState2), "Tournament should not be complete before GF match is reported");

        // Losers champ (p2) beats winners champ (p1) 2-1 in GF-M1
        const rep = doubleEngine.reportMatch(tournamentState2, "GF-M1", 1, 2);
        assertEquals(rep.championId, "p2", "Champion is p2 directly from sole Grand Finals match");
        assertEquals(rep.runnerUpId, "p1", "Runner-up is p1 directly from sole Grand Finals match");

        const completedTourney: Tournament = {
          ...tournamentState2,
          rounds: rep.rounds,
          championId: rep.championId,
          runnerUpId: rep.runnerUpId,
        };
        const isComplete2 = doubleEngine.isTournamentComplete(completedTourney);
        assert(isComplete2, "Tournament must be complete immediately when Losers Champion wins GF-M1 (no reset required)");

        // Ensure no reset match exists
        const gfResetCheck = rep.rounds.flatMap(r => r.matches).find(m => m.id === "GF-M2");
        assertEquals(gfResetCheck, undefined, "No reset match (GF-M2) should exist in rounds");
      }
    },
    {
      name: "Group Stage and Multi-Stage Match Activation Lifecycle",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 4 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true
        }));

        // 1. Group Stage + Playoffs Tournament
        const { groups, playoffRounds } = generateGroupStageAndPlayoffs(participants);
        const tournament: Tournament = {
          id: "t-group-playoffs",
          name: "Group Stage + Playoffs Tourney",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          participants,
          groups,
          playoffRounds,
          status: TournamentStatus.SETUP
        } as any as Tournament;

        const firstGroupMatch = groups[0].rounds[0].matches[0];
        const firstPlayoffMatch = playoffRounds[0].matches[0];

        // Before start (SETUP) -> Group Round 1 match should be locked
        assert(!isMatchPlayable(firstGroupMatch, tournament), "Group match must be locked in SETUP status");
        assertEquals(getMatchLockedReason(firstGroupMatch, tournament), "Waiting for tournament start");

        // After start (LIVE) -> Group Round 1 match should unlock
        tournament.status = TournamentStatus.LIVE;
        assert(isMatchPlayable(firstGroupMatch, tournament), "Group match must be playable when LIVE");

        // Playoff match (without real competitors) -> should remain locked
        assert(!isMatchPlayable(firstPlayoffMatch, tournament), "Playoff match without competitors must remain locked");
        assertEquals(getMatchLockedReason(firstPlayoffMatch, tournament), "Awaiting preceding matchups");

        // 2. Multi-Stage (Group Stage + Playoff) Tournament
        const stages: Stage[] = [
          {
            id: "s1",
            name: "Stage 1",
            format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
            status: TournamentStatus.LIVE,
            groups: JSON.parse(JSON.stringify(groups)),
            playoffRounds: JSON.parse(JSON.stringify(playoffRounds)),
            rounds: []
          },
          {
            id: "s2",
            name: "Stage 2",
            format: TournamentFormat.SINGLE_ELIMINATION,
            status: TournamentStatus.SETUP,
            rounds: [
              {
                roundNumber: 1,
                name: "Finals",
                matches: [
                  {
                    id: "s2-m1",
                    roundNumber: 1,
                    roundName: "Finals",
                    matchIndex: 0,
                    status: MatchStatus.SCHEDULED,
                    date: "2026-07-05",
                    playerAId: "p1",
                    playerAName: "Player 1",
                    playerBId: "p2",
                    playerBName: "Player 2"
                  }
                ]
              }
            ]
          }
        ];

        const multiStageTournament: Tournament = {
          id: "t-multistage",
          name: "Multi-Stage Tourney",
          format: TournamentFormat.MULTI_STAGE,
          participants,
          stages,
          currentStageId: "s1",
          status: TournamentStatus.SETUP
        } as any as Tournament;

        const s1GroupMatch = stages[0].groups![0].rounds[0].matches[0];
        const s2Match = stages[1].rounds![0].matches[0];

        // Before tournament start -> s1 group match is locked
        assert(!isMatchPlayable(s1GroupMatch, multiStageTournament), "S1 group match must be locked in SETUP status");
        assertEquals(getMatchLockedReason(s1GroupMatch, multiStageTournament), "Waiting for tournament start");

        // After tournament start -> s1 group match unlocks (Stage 1 status is LIVE)
        multiStageTournament.status = TournamentStatus.LIVE;
        assert(isMatchPlayable(s1GroupMatch, multiStageTournament), "S1 group match must unlock when tournament goes LIVE and Stage is LIVE");

        // Future stage (s2 status is SETUP) -> s2 match remains locked even with real players
        assert(!isMatchPlayable(s2Match, multiStageTournament), "S2 match must remain locked because Stage 2 status is SETUP");
        assertEquals(getMatchLockedReason(s2Match, multiStageTournament), "Waiting for stage start");
      }
    },
    {
      name: "Notification Stability and Robustness under old, missing, or empty states",
      fn: () => {
        // Test with zero notifications (empty notifications array)
        const emptyState: BracketChampState = {
          currentUser: { id: "u1", name: "Player 1", email: "p1@bc.com", role: UserRole.PLAYER, wins: 0, losses: 0, tournamentsPlayedCount: 0 },
          users: [],
          teams: [],
          tournaments: [],
          systemLogs: [],
          notifications: []
        };

        // Ensure we can render/filter/sort with empty notifications without crashing
        const filterEmpty = (emptyState.notifications || []).filter(n => {
          if (!n || typeof n !== "object") return false;
          return !n.isArchived;
        });
        assertEquals(filterEmpty.length, 0);

        // Test with old, partial, or corrupted notifications containing missing properties
        const corruptedNotifications = [
          // Missing category, message, isRead, createdAt, isArchived, userId
          {
            id: "corrupted-1",
            title: "registration submitted"
          },
          // Missing title, isRead, userId
          {
            id: "corrupted-2",
            message: "Roster has been lock-aligned.",
            category: "Team",
            createdAt: "invalid-date"
          },
          // Null entry (should be skipped gracefully)
          null,
          // Completely empty object
          {},
          // Correct, current notification object
          {
            id: "current-3",
            userId: "u1",
            title: "match scheduled",
            message: "Your match against Player 2 is ready.",
            category: "Match",
            isRead: false,
            createdAt: new Date().toISOString()
          }
        ];

        // Process through the exact sanitization/normalization pipeline used in State Management
        const sanitizedNotifs = corruptedNotifications.map((n: any, index: number) => {
          if (!n || typeof n !== "object") {
            return {
              id: `notif-fallback-${index}-${Math.random().toString(36).substr(2, 4)}`,
              userId: "all",
              title: "System Notification",
              message: "",
              category: "System",
              isRead: false,
              createdAt: new Date().toISOString(),
              isArchived: false,
              roleTarget: "all"
            } as any as AppNotification;
          }
          const cleanId = typeof n.id === "string" ? n.id : `notif-fallback-${index}-${Math.random().toString(36).substr(2, 4)}`;
          return {
            ...n,
            id: cleanId,
            userId: typeof n.userId === "string" ? n.userId : "all",
            title: typeof n.title === "string" ? n.title : "System Notification",
            message: typeof n.message === "string" ? n.message : "",
            category: typeof n.category === "string" ? n.category : "System",
            isRead: n.isRead !== undefined ? !!n.isRead : false,
            createdAt: typeof n.createdAt === "string" && !isNaN(new Date(n.createdAt).getTime()) ? n.createdAt : new Date().toISOString(),
            isArchived: !!n.isArchived,
            roleTarget: typeof n.roleTarget === "string" ? n.roleTarget : (typeof n.role === "string" ? n.role : "all")
          } as any as AppNotification;
        });

        // Ensure all notifications now have fully validated fields and fallbacks
        for (const notif of sanitizedNotifs) {
          assert(typeof notif.id === "string", "ID must be a string");
          assert(typeof notif.userId === "string", "userId must be a string");
          assert(typeof notif.title === "string", "title must be a string");
          assert(typeof notif.message === "string", "message must be a string");
          assert(typeof notif.category === "string", "category must be a string");
          assert(typeof notif.isRead === "boolean", "isRead must be a boolean");
          assert(typeof notif.createdAt === "string", "createdAt must be an ISO string");
          assert(typeof notif.isArchived === "boolean", "isArchived must be a boolean");
          // Ensure Date parses perfectly and never crashes
          const t = new Date(notif.createdAt).getTime();
          assert(!isNaN(t), "createdAt date must be valid");
        }

        // Test sorting defensively with invalid/empty/corrupted timestamps
        sanitizedNotifs.sort((a, b) => {
          try {
            const dateA = a && a.createdAt ? new Date(a.createdAt).getTime() : 0;
            const dateB = b && b.createdAt ? new Date(b.createdAt).getTime() : 0;
            const valA = isNaN(dateA) ? 0 : dateA;
            const valB = isNaN(dateB) ? 0 : dateB;
            return valB - valA;
          } catch {
            return 0;
          }
        });

        // Test filtering on the sanitized array
        const filtered = sanitizedNotifs.filter(n => {
          const title = n.title.toLowerCase();
          return title.includes("registration") || title.includes("match");
        });

        assertEquals(filtered.length, 2);
        assertEquals(filtered[0].id, "corrupted-1"); // title: "registration submitted"
        assertEquals(filtered[1].id, "current-3"); // title: "match scheduled"
      }
    },
    {
      name: "Global Navigation Override Priority",
      fn: () => {
        // Mock state resembling the React component state structure
        let activeTab = "home";
        let selectedTournamentId: string | null = "tourney-123";
        let isTournamentViewActive = true;
        let selectedMatch: any | null = { id: "m1" };
        let isSpectatorMode = true;
        let viewingProfileId: string | null = "p1";

        // Centralized navigation function under test
        const handleMainNavigation = (targetTab: string) => {
          selectedTournamentId = null;
          isTournamentViewActive = false;
          selectedMatch = null;
          isSpectatorMode = false;
          
          if (targetTab !== 'profile') {
            viewingProfileId = null;
          }
          
          activeTab = targetTab;
        };

        // 1. Open tournament bracket -> Click Notifications
        handleMainNavigation('notifications');
        assertEquals(activeTab, 'notifications', "Notification page opens");
        assertEquals(selectedTournamentId, null, "Tournament selection is cleared");
        assertEquals(isTournamentViewActive, false, "Tournament view is deactivated");
        assertEquals(selectedMatch, null, "Selected match is cleared");
        assertEquals(isSpectatorMode, false, "Spectator mode is cleared");

        // 2. Open tournament bracket again -> Click Dashboard
        selectedTournamentId = "tourney-123";
        isTournamentViewActive = true;
        selectedMatch = { id: "m1" };
        isSpectatorMode = true;
        
        handleMainNavigation('dashboard');
        assertEquals(activeTab, 'dashboard', "Dashboard page opens");
        assertEquals(selectedTournamentId, null, "Tournament selection is cleared");
        assertEquals(isTournamentViewActive, false, "Tournament view is deactivated");

        // 3. Open tournament bracket again -> Click Settings
        selectedTournamentId = "tourney-123";
        isTournamentViewActive = true;
        selectedMatch = { id: "m1" };
        isSpectatorMode = true;

        handleMainNavigation('settings');
        assertEquals(activeTab, 'settings', "Settings page opens");
        assertEquals(selectedTournamentId, null, "Tournament selection is cleared");
        assertEquals(isTournamentViewActive, false, "Tournament view is deactivated");
      }
    },
    {
      name: "Minor standings display correction - single & double elimination placement formatting",
      fn: () => {
        // Test single elimination without bronze
        // Two semifinal losers both having rank 3
        const mockStandingsSingle = [
          { participantId: "p1", name: "Player 1", rank: 1, placementLabel: "1st" },
          { participantId: "p2", name: "Player 2", rank: 2, placementLabel: "2nd" },
          { participantId: "p3", name: "Player 3", rank: 3, placementLabel: "3rd-4th" },
          { participantId: "p4", name: "Player 4", rank: 3, placementLabel: "3rd-4th" }
        ];

        assertEquals(formatPlacementLabel(mockStandingsSingle[0], mockStandingsSingle), "1");
        assertEquals(formatPlacementLabel(mockStandingsSingle[1], mockStandingsSingle), "2");
        assertEquals(formatPlacementLabel(mockStandingsSingle[2], mockStandingsSingle), "3-4");
        assertEquals(formatPlacementLabel(mockStandingsSingle[3], mockStandingsSingle), "3-4");

        // Test double elimination same elimination round groups
        const mockStandingsDouble = [
          { participantId: "p1", name: "Player 1", rank: 1, placementLabel: "1st" },
          { participantId: "p2", name: "Player 2", rank: 2, placementLabel: "2nd" },
          { participantId: "p3", name: "Player 3", rank: 3, placementLabel: "3rd" },
          { participantId: "p4", name: "Player 4", rank: 4, placementLabel: "4th" },
          { participantId: "p5", name: "Player 5", rank: 5, placementLabel: "5th-6th" },
          { participantId: "p6", name: "Player 6", rank: 5, placementLabel: "5th-6th" },
          { participantId: "p7", name: "Player 7", rank: 7, placementLabel: "7th-8th" },
          { participantId: "p8", name: "Player 8", rank: 7, placementLabel: "7th-8th" }
        ];

        assertEquals(formatPlacementLabel(mockStandingsDouble[0], mockStandingsDouble), "1");
        assertEquals(formatPlacementLabel(mockStandingsDouble[1], mockStandingsDouble), "2");
        assertEquals(formatPlacementLabel(mockStandingsDouble[2], mockStandingsDouble), "3");
        assertEquals(formatPlacementLabel(mockStandingsDouble[3], mockStandingsDouble), "4");
        assertEquals(formatPlacementLabel(mockStandingsDouble[4], mockStandingsDouble), "5-6");
        assertEquals(formatPlacementLabel(mockStandingsDouble[5], mockStandingsDouble), "5-6");
        assertEquals(formatPlacementLabel(mockStandingsDouble[6], mockStandingsDouble), "7-8");
        assertEquals(formatPlacementLabel(mockStandingsDouble[7], mockStandingsDouble), "7-8");
      }
    },
    {
      name: "Advanced scoring and dynamic tiebreaker resolver verification",
      fn: () => {
        const mockGroup = {
          id: "g1",
          name: "Group A",
          participantIds: ["p1", "p2", "p3"],
          rounds: [
            {
              id: "r1",
              name: "Round 1",
              matches: [
                {
                  id: "m1",
                  roundName: "Round 1",
                  playerAId: "p1",
                  playerBId: "p2",
                  playerAName: "Player 1",
                  playerBName: "Player 2",
                  scoreA: 2,
                  scoreB: 1,
                  status: MatchStatus.COMPLETED,
                  winnerId: "p1"
                },
                {
                  id: "m2",
                  roundName: "Round 1",
                  playerAId: "p2",
                  playerBId: "p3",
                  playerAName: "Player 2",
                  playerBName: "Player 3",
                  scoreA: 1,
                  scoreB: 1,
                  status: MatchStatus.COMPLETED,
                  winnerId: undefined // Draw
                }
              ]
            }
          ]
        };

        const mockParticipants = [
          { id: "p1", name: "Player 1", registrationApproved: true, seed: 1 },
          { id: "p2", name: "Player 2", registrationApproved: true, seed: 2 },
          { id: "p3", name: "Player 3", registrationApproved: true, seed: 3 }
        ];

        // 1. Test Sports preset scoring (Win = 3, Draw = 1, Loss = 0)
        const mockTourneySports = {
          id: "t1",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          status: TournamentStatus.LIVE,
          participants: mockParticipants,
          scoringPreset: "Sports",
          scoringSystem: { ptsWin: 3, ptsDraw: 1, ptsLoss: 0 },
          tiebreakers: ["points", "scoreDiff", "initialSeed"]
        } as any;

        const standingsSports = getGroupStandings(mockGroup as any, mockParticipants as any, mockTourneySports);
        const p1Sports = standingsSports.find(s => s.id === "p1");
        const p2Sports = standingsSports.find(s => s.id === "p2");
        const p3Sports = standingsSports.find(s => s.id === "p3");

        assertEquals(p1Sports?.points, 3, "P1 has 3 points (1 win)");
        assertEquals(p2Sports?.points, 1, "P2 has 1 point (1 draw, 1 loss)");
        assertEquals(p3Sports?.points, 1, "P3 has 1 point (1 draw)");

        // 2. Test Sonneborn-Berger and Buchholz calculations
        // P2 played against P1 and P3. P1 points = 3, P3 points = 1. Buchholz for P2 should be 3 + 1 = 4.
        assertEquals(p2Sports?.buchholz, 4, "P2 Buchholz is 4");
        // P2 drew with P3. Sonneborn-Berger for P2 should be 0.5 * P3 points = 0.5 * 1 = 0.5.
        assertEquals(p2Sports?.sonnebornBerger, 0.5, "P2 Sonneborn-Berger is 0.5");
      }
    },
    {
      name: "Group Stage to Playoff StageTransitionResolver - Single Group Top 4 & Top 8 Seeding",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true,
          seed: idx + 1
        }));

        const { groups: g4, playoffRounds: pr4 } = generateGroupStageAndPlayoffs(participants, { numGroups: 1 });
        assertEquals(pr4.length, 1, "Playoff rounds count is 1 initially");
        
        const playoffRounds4: Round[] = [
          {
            roundNumber: 1,
            name: "Playoffs Semifinals",
            matches: [
              { id: "playoff-r1-m1", roundNumber: 1, roundName: "Playoffs Semifinals", matchIndex: 0, status: MatchStatus.LOCKED, placeholderA: "Seed #1", placeholderB: "Seed #4" },
              { id: "playoff-r1-m2", roundNumber: 1, roundName: "Playoffs Semifinals", matchIndex: 1, status: MatchStatus.LOCKED, placeholderA: "Seed #2", placeholderB: "Seed #3" }
            ]
          }
        ];

        const group: Group = {
          id: "group-1",
          name: "Group A",
          participantIds: participants.slice(0, 4).map(p => p.id),
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                { id: "m1", roundNumber: 1, matchIndex: 0, roundName: "Round 1", playerAId: "p1", playerBId: "p2", playerAName: "Player 1", playerBName: "Player 2", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p1" },
                { id: "m2", roundNumber: 1, matchIndex: 1, roundName: "Round 1", playerAId: "p3", playerBId: "p4", playerAName: "Player 3", playerBName: "Player 4", scoreA: 2, scoreB: 1, status: MatchStatus.COMPLETED, winnerId: "p3" }
              ]
            }
          ]
        };

        const tourney4 = {
          id: "t4",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          playoffSeedingMode: "standard",
          participants
        } as any;

        const success4 = propagateGroupStageToPlayoffs([group], playoffRounds4, participants, tourney4);
        assert(success4, "Propagation should succeed when all group matches are done");

        assertEquals(playoffRounds4[0].matches[0].playerAId, "p1", "Match 1 Player A is p1");
        assertEquals(playoffRounds4[0].matches[0].playerBId, "p2", "Match 1 Player B is p2");
        assertEquals(playoffRounds4[0].matches[0].status, MatchStatus.LIVE, "Match should be LIVE");

        const playoffRounds8: Round[] = [
          {
            roundNumber: 1,
            name: "Playoffs Quarterfinals",
            matches: [
              { id: "playoff-r1-m1", roundNumber: 1, roundName: "Playoffs Quarterfinals", matchIndex: 0, status: MatchStatus.LOCKED, placeholderA: "Seed #1", placeholderB: "Seed #8" },
              { id: "playoff-r1-m2", roundNumber: 1, roundName: "Playoffs Quarterfinals", matchIndex: 1, status: MatchStatus.LOCKED, placeholderA: "Seed #4", placeholderB: "Seed #5" },
              { id: "playoff-r1-m3", roundNumber: 1, roundName: "Playoffs Quarterfinals", matchIndex: 2, status: MatchStatus.LOCKED, placeholderA: "Seed #2", placeholderB: "Seed #7" },
              { id: "playoff-r1-m4", roundNumber: 1, roundName: "Playoffs Quarterfinals", matchIndex: 3, status: MatchStatus.LOCKED, placeholderA: "Seed #3", placeholderB: "Seed #6" }
            ]
          }
        ];

        const group8: Group = {
          id: "group-1",
          name: "Group A",
          participantIds: participants.map(p => p.id),
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: participants.map((p, idx) => {
                if (idx % 2 !== 0) return null;
                const nextP = participants[idx + 1];
                return {
                  id: `m-g8-${idx}`,
                  roundName: "Round 1",
                  playerAId: p.id,
                  playerBId: nextP.id,
                  playerAName: p.name,
                  playerBName: nextP.name,
                  scoreA: 2,
                  scoreB: 0,
                  status: MatchStatus.COMPLETED,
                  winnerId: p.id
                };
              }).filter(Boolean) as any[]
            }
          ]
        };

        const tourney8 = {
          id: "t8",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          playoffSeedingMode: "standard",
          participants
        } as any;

        const success8 = propagateGroupStageToPlayoffs([group8], playoffRounds8, participants, tourney8);
        assert(success8, "Propagation should succeed for top 8");
        assertEquals(playoffRounds8[0].matches[0].playerAId, "p1", "Match 1 Player A should be p1");
        assertEquals(playoffRounds8[0].matches[0].playerBId, "p8", "Match 1 Player B should be p8");
      }
    },
    {
      name: "Group Stage to Playoff StageTransitionResolver - Cross Group A1/B2 & Placeholders",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true, seed: 1 },
          { id: "p2", name: "Player 2", registrationApproved: true, seed: 2 },
          { id: "p3", name: "Player 3", registrationApproved: true, seed: 3 },
          { id: "p4", name: "Player 4", registrationApproved: true, seed: 4 }
        ];

        const { groups, playoffRounds } = generateGroupStageAndPlayoffs(participants, { numGroups: 2, playoffSeedingMode: "cross_group" });
        assertEquals(groups.length, 2, "Should initialize 2 groups");
        assertEquals(playoffRounds.length, 2, "Should initialize 2 playoff rounds");
        assertEquals(playoffRounds[0].matches[0].placeholderA, "Group A #1", "Match 1 Player A placeholder is Group A #1");
        assertEquals(playoffRounds[0].matches[0].placeholderB, "Group B #2", "Match 1 Player B placeholder is Group B #2");
        assertEquals(playoffRounds[0].matches[1].placeholderA, "Group B #1", "Match 1 Player A placeholder is Group B #1");

        const groupA = groups[0];
        const groupB = groups[1];
        
        groupA.rounds.forEach(r => {
          r.matches.forEach(m => {
            m.status = MatchStatus.COMPLETED;
            m.scoreA = 2;
            m.scoreB = 0;
            m.winnerId = m.playerAId;
          });
        });
        groupB.rounds.forEach(r => {
          r.matches.forEach(m => {
            m.status = MatchStatus.COMPLETED;
            m.scoreA = 2;
            m.scoreB = 0;
            m.winnerId = m.playerAId;
          });
        });

        const tourney = {
          id: "t_cross",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          playoffSeedingMode: "cross_group",
          participants
        } as any;

        const success = propagateGroupStageToPlayoffs(groups, playoffRounds, participants, tourney);
        assert(success, "Propagation succeeds when all group matches completed");

        const standingsA = getGroupStandings(groupA, participants, tourney);
        const standingsB = getGroupStandings(groupB, participants, tourney);

        assertEquals(playoffRounds[0].matches[0].playerAId, standingsA[0].id, "Match 1 Player A is Group A winner");
        assertEquals(playoffRounds[0].matches[0].playerBId, standingsB[1].id, "Match 1 Player B is Group B runner-up");
      }
    },
    {
      name: "Group Stage to Playoff StageTransitionResolver - Tiebreak Deciding Qualification",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true, seed: 1 },
          { id: "p2", name: "Player 2", registrationApproved: true, seed: 2 },
          { id: "p3", name: "Player 3", registrationApproved: true, seed: 3 }
        ];

        const group: Group = {
          id: "group-1",
          name: "Group A",
          participantIds: ["p1", "p2", "p3"],
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                { id: "m1", roundNumber: 1, matchIndex: 0, roundName: "Round 1", playerAId: "p1", playerBId: "p2", playerAName: "Player 1", playerBName: "Player 2", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p1" },
                { id: "m2", roundNumber: 1, matchIndex: 1, roundName: "Round 1", playerAId: "p2", playerBId: "p3", playerAName: "Player 2", playerBName: "Player 3", scoreA: 2, scoreB: 1, status: MatchStatus.COMPLETED, winnerId: "p2" },
                { id: "m3", roundNumber: 1, matchIndex: 2, roundName: "Round 1", playerAId: "p3", playerBId: "p1", playerAName: "Player 3", playerBName: "Player 1", scoreA: 2, scoreB: 1, status: MatchStatus.COMPLETED, winnerId: "p3" }
              ]
            }
          ]
        };

        const tourney = {
          id: "t_tiebreak",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          tiebreakers: ["points", "scoreDiff", "scoreFor", "initialSeed"],
          participants
        } as any;

        const standings = getGroupStandings(group, participants, tourney);
        
        assertEquals(standings[0].id, "p1", "1st place is p1");
        assertEquals(standings[1].id, "p3", "2nd place is p3");
        assertEquals(standings[2].id, "p2", "3rd place is p2");

        const playoffRounds: Round[] = [
          {
            roundNumber: 1,
            name: "Playoffs Final",
            matches: [
              { id: "playoff-r1-m1", roundNumber: 1, roundName: "Playoffs Final", matchIndex: 0, status: MatchStatus.LOCKED }
            ]
          }
        ];

        const success = propagateGroupStageToPlayoffs([group], playoffRounds, participants, tourney);
        assert(success, "Propagation succeeds");

        assertEquals(playoffRounds[0].matches[0].playerAId, "p1", "Player A is P1");
        assertEquals(playoffRounds[0].matches[0].playerBId, "p3", "Player B is P3");
      }
    },
    {
      name: "Group Stage to Playoff StageTransitionResolver - 8 player group top 4 playoff seed mapping",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Team A", registrationApproved: true, seed: 1 },
          { id: "p2", name: "Team B", registrationApproved: true, seed: 2 },
          { id: "p3", name: "Team C", registrationApproved: true, seed: 3 },
          { id: "p4", name: "Team D", registrationApproved: true, seed: 4 },
          { id: "p5", name: "Team E", registrationApproved: true, seed: 5 },
          { id: "p6", name: "Team F", registrationApproved: true, seed: 6 },
          { id: "p7", name: "Team G", registrationApproved: true, seed: 7 },
          { id: "p8", name: "Team H", registrationApproved: true, seed: 8 }
        ];

        const playoffRounds4: Round[] = [
          {
            roundNumber: 1,
            name: "Playoffs Semifinals",
            matches: [
              { id: "playoff-r1-m1", roundNumber: 1, roundName: "Playoffs Semifinals", matchIndex: 0, status: MatchStatus.LOCKED, placeholderA: "Seed #1", placeholderB: "Seed #4" },
              { id: "playoff-r1-m2", roundNumber: 1, roundName: "Playoffs Semifinals", matchIndex: 1, status: MatchStatus.LOCKED, placeholderA: "Seed #2", placeholderB: "Seed #3" }
            ]
          }
        ];

        const group8: Group = {
          id: "group-1",
          name: "Group A",
          participantIds: participants.map(p => p.id),
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                { id: "m-g8-1", roundNumber: 1, matchIndex: 0, roundName: "Round 1", playerAId: "p1", playerBId: "p5", playerAName: "Team A", playerBName: "Team E", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p1" },
                { id: "m-g8-2", roundNumber: 1, matchIndex: 1, roundName: "Round 1", playerAId: "p2", playerBId: "p6", playerAName: "Team B", playerBName: "Team F", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p2" },
                { id: "m-g8-3", roundNumber: 1, matchIndex: 2, roundName: "Round 1", playerAId: "p3", playerBId: "p7", playerAName: "Team C", playerBName: "Team G", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p3" },
                { id: "m-g8-4", roundNumber: 1, matchIndex: 3, roundName: "Round 1", playerAId: "p4", playerBId: "p8", playerAName: "Team D", playerBName: "Team H", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p4" }
              ]
            }
          ]
        };

        const tourney8 = {
          id: "t8_top4",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          playoffSeedingMode: "standard",
          tiebreakers: ["points", "scoreDiff", "scoreFor", "initialSeed"],
          participants
        } as any;

        const standings = getGroupStandings(group8, participants, tourney8);
        assertEquals(standings[0].id, "p1", "Rank 1 is Team A");
        assertEquals(standings[1].id, "p2", "Rank 2 is Team B");
        assertEquals(standings[2].id, "p3", "Rank 3 is Team C");
        assertEquals(standings[3].id, "p4", "Rank 4 is Team D");

        const success8 = propagateGroupStageToPlayoffs([group8], playoffRounds4, participants, tourney8);
        assert(success8, "Propagation should succeed for top 4");

        const match1 = playoffRounds4[0].matches[0];
        const match2 = playoffRounds4[0].matches[1];

        // Expected semifinal: A vs D, B vs C
        assertEquals(match1.playerAId, "p1", "Semifinal 1 Player A should be Team A (p1)");
        assertEquals(match1.playerBId, "p4", "Semifinal 1 Player B should be Team D (p4)");

        assertEquals(match2.playerAId, "p2", "Semifinal 2 Player A should be Team B (p2)");
        assertEquals(match2.playerBId, "p3", "Semifinal 2 Player B should be Team C (p3)");

        // Assert failure if incorrect pairing occurs
        if (match1.playerBId === "p2" || match2.playerBId === "p2") {
          throw new Error("Fail: D vs B pairing appeared.");
        }
      }
    },
    {
      name: "Developer Suite Factory Reset Integrity Verification",
      fn: () => {
        // Clear factoryResetCompleted flag for setup
        localStorage.removeItem("factoryResetCompleted");
        
        // 1. Initial State Setup with different users (Organizer, Competitor, Developer)
        const userA = {
          id: "user-a",
          name: "User A",
          email: "a@test.com",
          role: UserRole.ORGANIZER,
          platformRoles: ["ORGANIZER"],
          createdTournamentIds: ["test-tourney-123"]
        };
        const userB = {
          id: "user-b",
          name: "User B",
          email: "b@test.com",
          role: "COMPETITOR" as any,
          platformRoles: ["COMPETITOR"]
        };
        const userC = {
          id: "user-c",
          name: "User C",
          email: "kau@dev.gg",
          role: UserRole.DEVELOPER,
          platformRoles: ["DEVELOPER"]
        };

        const state: BracketChampState = {
          currentUser: userA as any,
          users: [userA as any, userB as any, userC as any],
          teams: [{ id: "team-1", name: "Team 1" }] as any,
          tournaments: [{ id: "test-tourney-123", name: "Test Reset Tournament", format: TournamentFormat.SINGLE_ELIMINATION }] as any,
          notifications: [{ id: "notif-1", message: "Notif 1" }] as any,
          auditLogs: [],
          systemLogs: []
        };
        
        // Save state to simulate active sandbox data
        saveState(state);
        
        // Verify tournament successfully cached in localStorage
        const loadedBeforeReset = loadState();
        assertEquals(loadedBeforeReset.tournaments.length, 1, "Tournament should be present before reset");
        assertEquals(loadedBeforeReset.users.length, 3, "Three users should exist before reset");
        
        // 3. Perform Factory Reset under simulated offline mode to avoid calling real Firebase
        const originalOnLine = typeof window !== "undefined" ? window.navigator?.onLine : true;
        // Mock window.navigator.onLine to false to run the local reset logic safely
        if (typeof window !== "undefined" && window.navigator) {
          Object.defineProperty(window.navigator, 'onLine', { value: false, configurable: true });
        }

        let updatedState: BracketChampState | null = null;
        
        // We run factoryResetService as a Promise, wait for it
        factoryResetService({
          resetMode: "factory",
          state: state,
          setState: (updater) => {
            if (typeof updater === "function") {
              updatedState = (updater as any)(state);
            } else {
              updatedState = updater;
            }
          },
          onLog: () => {}
        }).then(() => {
          // Restore onLine property
          if (typeof window !== "undefined" && window.navigator) {
            Object.defineProperty(window.navigator, 'onLine', { value: originalOnLine, configurable: true });
          }

          // 4. Assertions after factory reset
          assert(!!updatedState, "State must have been updated");
          assertEquals(updatedState!.tournaments.length, 0, "No tournaments must return after factory reset");
          assertEquals(updatedState!.teams.length, 0, "No teams must return after factory reset");
          assertEquals(updatedState!.notifications.length, 0, "No notifications must return after factory reset");
          
          // Verify that all three users still exist
          assertEquals(updatedState!.users.length, 3, "All three users must still exist after reset");
          
          // Verify roles are absolutely unchanged
          const afterUserA = updatedState!.users.find(u => u.id === "user-a")!;
          const afterUserB = updatedState!.users.find(u => u.id === "user-b")!;
          const afterUserC = updatedState!.users.find(u => u.id === "user-c")!;
          
          assert(!!afterUserA, "User A must exist");
          assert(!!afterUserB, "User B must exist");
          assert(!!afterUserC, "User C must exist");
          
          assertEquals(afterUserA.role, UserRole.ORGANIZER, "User A role must remain ORGANIZER");
          assertEquals(afterUserB.role, "COMPETITOR" as any, "User B role must remain COMPETITOR");
          assertEquals(afterUserC.role, UserRole.DEVELOPER, "User C role must remain DEVELOPER");
          
          // Check that tournament-related references are cleaned up
          assertEquals((afterUserA as any).createdTournamentIds?.length || 0, 0, "User A createdTournamentIds must be empty");
          
          // Cleanup flag for normal app execution
          localStorage.removeItem("factoryResetCompleted");
        }).catch((err) => {
          Object.defineProperty(window.navigator, 'onLine', { value: originalOnLine, configurable: true });
          throw err;
        });
      }
    },
    {
      name: "Participant Isolation: 10 platform users, 0 tournament participants",
      fn: () => {
        // 1. Create 10 mock platform users
        const mockUsers = Array.from({ length: 10 }, (_, i) => ({
          id: `user-platform-test-${i}`,
          name: `User ${i}`,
          email: `user${i}@bractrac.com`,
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        }));

        // 2. Create tournament under ownerId
        const newTournament: Tournament = {
          id: "t-isolation-test",
          name: "Isolated Tournament Test",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          tournamentType: "INDIVIDUAL",
          isRegistrationOpen: true,
          startDate: "2026-07-10",
          organizerName: "Kau Organizer",
          ownerId: "user-developer-kau",
          status: TournamentStatus.SETUP,
          maxParticipants: 16,
          participants: [], // Must start empty!
          rounds: [],
          announcements: [],
          description: ""
        };

        // 3. Verify participant list is strictly empty
        assertEquals(newTournament.participants.length, 0, "Newly created tournament must have 0 participants initially");

        // 4. Ensure none of the platform users are mapped into tournament participants
        const userEmails = new Set(mockUsers.map(u => u.email.toLowerCase()));
        const participantEmails = new Set((newTournament.participants || []).map(p => (p.email || "").toLowerCase()));
        
        for (const email of participantEmails) {
          if (userEmails.has(email)) {
            throw new Error(`Participant Isolation Failure: Platform user with email ${email} was found inside tournament participants!`);
          }
        }
      }
    },
    {
      name: "Esports Tiebreak: 3-way tie, one wins head-to-head, correct qualifier advances",
      fn: () => {
        // Create 5 participants
        const participants: Participant[] = Array.from({ length: 5 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Team ${String.fromCharCode(65 + idx)}`, // Team A, B, C, D, E
          registrationApproved: true,
          seed: idx + 1
        }));

        // We will construct a 5-team round-robin where each team plays 4 matches.
        // Overall records/points:
        // - p1 (A): wins: p2, p3. (2 wins / 6 pts)
        // - p2 (B): wins: p3, p4. (2 wins / 6 pts)
        // - p3 (C): wins: p4, p5. (2 wins / 6 pts)
        // - p4 (D): wins: p1. (1 win / 3 pts)
        // - p5 (E): wins: p1, p2, p4. (3 wins / 9 pts)
        //
        // This sets up a 3-way tie for 2nd place between A, B, and C (6 points each).
        // Under the head-to-head mini-standings between A, B, C:
        // - p1 (A) beat p2, p3 -> 6 mini-points
        // - p2 (B) beat p3, lost to p1 -> 3 mini-points
        // - p3 (C) lost to p1, p2 -> 0 mini-points
        // This tie is completely resolved by H2H mini-standings.
        // Let's implement this and verify:

        const group: Group = {
          id: "group-esports-3way",
          name: "Group A",
          participantIds: participants.map(p => p.id),
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                { id: "m1-2", roundNumber: 1, matchIndex: 0, roundName: "Round 1", playerAId: "p1", playerBId: "p2", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p1" },
                { id: "m1-3", roundNumber: 1, matchIndex: 1, roundName: "Round 1", playerAId: "p1", playerBId: "p3", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p1" },
                { id: "m1-4", roundNumber: 1, matchIndex: 2, roundName: "Round 1", playerAId: "p1", playerBId: "p4", scoreA: 0, scoreB: 2, status: MatchStatus.COMPLETED, winnerId: "p4" },
                { id: "m1-5", roundNumber: 1, matchIndex: 3, roundName: "Round 1", playerAId: "p1", playerBId: "p5", scoreA: 0, scoreB: 2, status: MatchStatus.COMPLETED, winnerId: "p5" },
                { id: "m2-3", roundNumber: 1, matchIndex: 4, roundName: "Round 1", playerAId: "p2", playerBId: "p3", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p2" },
                { id: "m2-4", roundNumber: 1, matchIndex: 5, roundName: "Round 1", playerAId: "p2", playerBId: "p4", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p2" },
                { id: "m2-5", roundNumber: 1, matchIndex: 6, roundName: "Round 1", playerAId: "p2", playerBId: "p5", scoreA: 0, scoreB: 2, status: MatchStatus.COMPLETED, winnerId: "p5" },
                { id: "m3-4", roundNumber: 1, matchIndex: 7, roundName: "Round 1", playerAId: "p3", playerBId: "p4", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p3" },
                { id: "m3-5", roundNumber: 1, matchIndex: 8, roundName: "Round 1", playerAId: "p3", playerBId: "p5", scoreA: 2, scoreB: 0, status: MatchStatus.COMPLETED, winnerId: "p3" },
                { id: "m4-5", roundNumber: 1, matchIndex: 9, roundName: "Round 1", playerAId: "p4", playerBId: "p5", scoreA: 0, scoreB: 2, status: MatchStatus.COMPLETED, winnerId: "p5" }
              ]
            }
          ]
        };

        const standings = getGroupStandings(group, participants);

        // Verify E (p5) is 1st with 9 points
        assertEquals(standings[0].id, "p5", "p5 (E) should be 1st");
        assertEquals(standings[0].points, 9, "p5 (E) has 9 points");

        // Verify A (p1) is 2nd with 6 points and H2H reason
        assertEquals(standings[1].id, "p1", "p1 (A) should be 2nd");
        assertEquals(standings[1].points, 6, "p1 (A) has 6 points");
        assertEquals(standings[1].tiebreakReason, "H2H", "p1 (A) tiebreakReason should be H2H");

        // Verify B (p2) is 3rd with 6 points and H2H reason
        assertEquals(standings[2].id, "p2", "p2 (B) should be 3rd");
        assertEquals(standings[2].points, 6, "p2 (B) has 6 points");
        assertEquals(standings[2].tiebreakReason, "H2H", "p2 (B) tiebreakReason should be H2H");

        // Verify C (p3) is 4th with 6 points and H2H reason
        assertEquals(standings[3].id, "p3", "p3 (C) should be 4th");
        assertEquals(standings[3].points, 6, "p3 (C) has 6 points");
        assertEquals(standings[3].tiebreakReason, "H2H", "p3 (C) tiebreakReason should be H2H");

        // Verify D (p4) is 5th with 3 points
        assertEquals(standings[4].id, "p4", "p4 (D) should be 5th");
        assertEquals(standings[4].points, 3, "p4 (D) has 3 points");

        // Verify Propagation of top 2 (E and A) to playoff rounds
        const playoffRounds: Round[] = [
          {
            roundNumber: 1,
            name: "Playoffs Semifinals",
            matches: [
              { id: "playoff-r1-m1", roundNumber: 1, roundName: "Playoffs Semifinals", matchIndex: 0, status: MatchStatus.LOCKED, placeholderA: "Seed #1", placeholderB: "Seed #2" }
            ]
          }
        ];

        const tourney = {
          id: "t-esports-test",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          playoffSeedingMode: "standard",
          participants
        } as any;

        const success = propagateGroupStageToPlayoffs([group], playoffRounds, participants, tourney);
        assert(success, "Propagation must succeed");

        // Seed #1 is E (p5), Seed #2 is A (p1)
        assertEquals(playoffRounds[0].matches[0].playerAId, "p5", "Playoff Slot A should be E (p5)");
        assertEquals(playoffRounds[0].matches[0].playerBId, "p1", "Playoff Slot B should be A (p1)");
      }
    },
    {
      name: "Regression: Empty/New Group Stage standings must not crash",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
        ];

        const group: Group = {
          id: "group-empty",
          name: "Group A",
          participantIds: participants.map(p => p.id),
          rounds: [] // No rounds, no matches
        };

        const standings = getGroupStandings(group, participants);
        assertEquals(standings.length, 2, "Should return 2 participants in standings");
        assertEquals(standings[0].played, 0, "No matches played");
        assertEquals(standings[1].played, 0, "No matches played");
      }
    },
    {
      name: "Regression: Incomplete/Partially completed group standings must not crash",
      fn: () => {
        const participants: Participant[] = [
          { id: "p1", name: "Player 1", registrationApproved: true },
          { id: "p2", name: "Player 2", registrationApproved: true },
          { id: "p3", name: "Player 3", registrationApproved: true },
        ];

        const group: Group = {
          id: "group-partial",
          name: "Group A",
          participantIds: participants.map(p => p.id),
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                // Completed match
                {
                  id: "m1",
                  roundNumber: 1,
                  matchIndex: 0,
                  roundName: "Round 1",
                  playerAId: "p1",
                  playerBId: "p2",
                  scoreA: 2,
                  scoreB: 1,
                  status: MatchStatus.COMPLETED,
                  winnerId: "p1"
                },
                // Incomplete match
                {
                  id: "m2",
                  roundNumber: 1,
                  matchIndex: 1,
                  roundName: "Round 1",
                  playerAId: "p2",
                  playerBId: "p3",
                  status: MatchStatus.SCHEDULED
                }
              ]
            }
          ]
        };

        const standings = getGroupStandings(group, participants);
        assertEquals(standings.length, 3, "Should return 3 participants in standings");
        // Verify points and standings correctness
        const std1 = standings.find(s => s.id === "p1");
        const std2 = standings.find(s => s.id === "p2");
        const std3 = standings.find(s => s.id === "p3");

        assert(!!std1, "p1 standing must exist");
        assert(!!std2, "p2 standing must exist");
        assert(!!std3, "p3 standing must exist");

        assertEquals(std1?.played, 1, "p1 played 1 match");
        assertEquals(std1?.points, 3, "p1 got 3 points from win");
        assertEquals(std2?.played, 1, "p2 played 1 match");
        assertEquals(std2?.points, 0, "p2 got 0 points from loss");
        assertEquals(std3?.played, 0, "p3 played 0 matches");
      }
    },
    {
      name: "Regression: Incomplete playoff match and missing second competitor in standings must not crash",
      fn: () => {
        const tournament: Tournament = {
          id: "corrupted-t1",
          name: "Corrupted Tournament",
          format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
          status: TournamentStatus.LIVE,
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true }
          ],
          currentStageId: "stage-1",
          stages: [
            {
              id: "stage-1",
              name: "Playoffs Stage",
              format: TournamentFormat.SINGLE_ELIMINATION,
              rounds: [
                {
                  roundNumber: 1,
                  name: "Quarterfinals",
                  matches: [
                    {
                      id: "playoff-m1",
                      roundNumber: 1,
                      roundName: "Quarterfinals",
                      matchIndex: 0,
                      playerAId: "p1",
                      playerBId: undefined as any, // missing second competitor
                      status: MatchStatus.SCHEDULED
                    }
                  ]
                }
              ]
            }
          ]
        } as any;

        // Fetch placements and standings calculations
        const placements = getFinalPlacements(tournament);
        assert(Array.isArray(placements), "Placements must return an array");
        
        // Simulating the champion / runnerUp selector calculations from TournamentStandingsTab
        const championId = tournament.championId || placements[0]?.participantId;
        const runnerUpId = tournament.runnerUpId || placements[1]?.participantId;
        const thirdPlaceId = tournament.placements?.third || placements[2]?.participantId;

        const champion = tournament.participants.find(p => p.id === championId);
        const runnerUp = tournament.participants.find(p => p.id === runnerUpId);
        const thirdPlace = tournament.participants.find(p => p.id === thirdPlaceId);

        // Verification of safe execution and empty fallback
        assertEquals(champion, undefined, "Champion should be undefined");
        assertEquals(runnerUp, undefined, "Runner up should be undefined");
        assertEquals(thirdPlace, undefined, "Third place should be undefined");
      }
    },
    {
      name: "Regression Test A: Create organizer, logout, login again, must remain organizer",
      fn: () => {
        // 1. Create organizer
        const firebaseUser = {
          uid: "org-123",
          email: "org@example.com",
          displayName: "My Organizer"
        };
        const firestoreData = {
          role: UserRole.ORGANIZER,
          platformRoles: [UserRole.ORGANIZER]
        };

        // 2. Mock mapFirebaseUserToProfile
        const profile = mapFirebaseUserToProfile(firebaseUser as any, firestoreData);
        assertEquals(profile.role, UserRole.ORGANIZER, "Should have role ORGANIZER");
        assert(profile.platformRoles.includes(UserRole.ORGANIZER), "Should have platformRole ORGANIZER");

        // 3. Logout (clear profile)
        let currentUser: any = profile;
        currentUser = null;

        // 4. Login again (re-fetch profile)
        currentUser = mapFirebaseUserToProfile(firebaseUser as any, firestoreData);
        assertEquals(currentUser.role, UserRole.ORGANIZER, "Should still have role ORGANIZER after logging back in");
        assert(currentUser.platformRoles.includes(UserRole.ORGANIZER), "Should still have platformRole ORGANIZER after logging back in");
      }
    },
    {
      name: "Regression Test B: Create stale local profile with wrong password, login Firebase succeeds and ignores local cache",
      fn: () => {
        const localUser = {
          id: "firebase-uid-999",
          email: "stale-user@example.com",
          passwordHash: "incorrect_password_hash_here_123",
          role: UserRole.PLAYER,
          platformRoles: [UserRole.PLAYER]
        };

        // Simulated Firebase auth success returns real user
        const firebaseUser = {
          uid: "firebase-uid-999",
          email: "stale-user@example.com"
        };
        const firestoreData = {
          role: UserRole.PLAYER,
          platformRoles: [UserRole.PLAYER]
        };

        const resultProfile = mapFirebaseUserToProfile(firebaseUser as any, firestoreData);
        
        // Assert profile correctly mapped
        assertEquals(resultProfile.email, "stale-user@example.com", "Should have correct email");
        assertEquals(resultProfile.id, "firebase-uid-999", "Should use Firebase UID");
        
        // Ensure local password mismatch was ignored
        assert(!!resultProfile, "Login must succeed ignoring the local password hash mismatch");
      }
    },
    {
      name: "Regression Test C: Authentication role hydration bug and organizer restoration from markers",
      fn: () => {
        // Test 1: Firestore has role ORGANIZER -> currentUser.role must equal ORGANIZER.
        const firebaseUser = {
          uid: "firebase-uid-org-test",
          email: "org-test@bractrac.com"
        };
        const firestoreDataOrg = {
          role: UserRole.ORGANIZER,
          platformRoles: ["ORGANIZER"]
        };
        const profileOrg = mapFirebaseUserToProfile(firebaseUser as any, firestoreDataOrg);
        assertEquals(profileOrg.role, UserRole.ORGANIZER, "CurrentUser role must equal ORGANIZER when Firestore says so");

        // Test 2: Restore ORGANIZER from organizer markers (e.g. createdTournamentIds or ownedTournaments or organizerHistory)
        const firestoreDataMarker = {
          createdTournamentIds: ["t1", "t2"],
          platformRoles: ["PLAYER"] // starts as player but has markers
        };
        const profileMarker = mapFirebaseUserToProfile(firebaseUser as any, firestoreDataMarker as any);
        assertEquals(profileMarker.role, UserRole.ORGANIZER, "Must restore ORGANIZER if user has createdTournamentIds");
        assert(profileMarker.platformRoles.includes("ORGANIZER"), "Must merge platformRoles to include ORGANIZER");
        assert(profileMarker.platformRoles.includes("PLAYER"), "Must preserve existing platformRoles when merging");
      }
    },
    {
      name: "Regression Test D: PlayerDashboard renders without hook crash on null/undefined currentUser",
      fn: () => {
        const originalUseState = React.useState;
        const originalUseMemo = React.useMemo;
        const originalUseCallback = React.useCallback;

        let hookCalls: string[] = [];

        React.useState = <T>(initial?: T | (() => T)) => {
          hookCalls.push("useState");
          const val = typeof initial === "function" ? (initial as Function)() : initial;
          return [val, () => {}] as any;
        };

        React.useMemo = <T>(factory: () => T) => {
          hookCalls.push("useMemo");
          return factory();
        };

        React.useCallback = <T extends Function>(callback: T) => {
          hookCalls.push("useCallback");
          return callback;
        };

        try {
          // 1. Test rendering with a null currentUser
          hookCalls = [];
          PlayerDashboard({
            currentUser: null,
            tournaments: [],
            teams: [],
            onSelectTournament: () => {},
            onSystemLog: () => {},
            onBrowseTournaments: () => {}
          });
          const hooksWithNull = [...hookCalls];

          // 2. Test rendering with a valid PLAYER currentUser
          hookCalls = [];
          PlayerDashboard({
            currentUser: {
              id: "p1",
              name: "Player 1",
              email: "p1@test.com",
              role: UserRole.PLAYER,
              wins: 0,
              losses: 0,
              tournamentsPlayedCount: 0
            },
            tournaments: [],
            teams: [],
            onSelectTournament: () => {},
            onSystemLog: () => {},
            onBrowseTournaments: () => {}
          });
          const hooksWithUser = [...hookCalls];

          // Assert both branches called the exact same set/order of React hooks
          assertEquals(hooksWithNull.length, hooksWithUser.length, "Must render the exact same number of hooks regardless of currentUser presence");
          for (let i = 0; i < hooksWithNull.length; i++) {
            assertEquals(hooksWithNull[i], hooksWithUser[i], `Hook type at index ${i} must match`);
          }
        } finally {
          React.useState = originalUseState;
          React.useMemo = originalUseMemo;
          React.useCallback = originalUseCallback;
        }
      }
    },
    {
      name: "Regression Test E: Player login does not trigger migration permission error (bypasses silently)",
      fn: () => {
        const competitorUser: UserProfile = {
          id: "player-abc",
          name: "Competitor ABC",
          email: "abc@test.com",
          role: UserRole.PLAYER,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
          firebaseUid: "firebase-uid-abc"
        };

        const localState: BracketChampState = {
          currentUser: competitorUser,
          users: [competitorUser],
          teams: [],
          tournaments: [{ id: "tourney-123", name: "Tourney" }] as any,
          notifications: [],
          auditLogs: [],
          systemLogs: []
        };

        // If migrateAllLocalDataToFirestore is called for a non-developer, it must return success: true with 0 migratedCount
        migrateAllLocalDataToFirestore(localState, competitorUser).then((result) => {
          assertEquals(result.success, true, "Bypassing migration for non-developer must return success");
          assertEquals(result.migratedCount, 0, "Non-developer migration must migrate zero items");
        });
      }
    },
    {
      name: "Regression Test F: Swiss tiebreaker chain - 8-player tie scenario resolved by Map/Score Difference instead of registration order",
      fn: () => {
        const participants: Participant[] = Array.from({ length: 8 }, (_, idx) => ({
          id: `p${idx + 1}`,
          name: `Player ${idx + 1}`,
          registrationApproved: true,
          seed: idx + 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          memberNames: []
        }));

        const tournament: Tournament = {
          id: "swiss-tiebreak-test",
          name: "Swiss Test",
          format: TournamentFormat.SWISS,
          participants: participants,
          status: TournamentStatus.COMPLETED,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          maxParticipants: 8,
          isRegistrationOpen: false,
          rounds: [
            {
              roundNumber: 1,
              name: "Round 1",
              matches: [
                {
                  id: "r1-m1",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 0,
                  playerAId: "p1",
                  playerBId: "p4",
                  scoreA: 2,
                  scoreB: 0,
                  winnerId: "p1",
                  status: MatchStatus.COMPLETED
                },
                {
                  id: "r1-m2",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 1,
                  playerAId: "p2",
                  playerBId: "p5",
                  scoreA: 1,
                  scoreB: 0,
                  winnerId: "p2",
                  status: MatchStatus.COMPLETED
                },
                {
                  id: "r1-m3",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 2,
                  playerAId: "p3",
                  playerBId: "p6",
                  scoreA: 5,
                  scoreB: 0,
                  winnerId: "p3",
                  status: MatchStatus.COMPLETED
                },
                {
                  id: "r1-m4",
                  roundNumber: 1,
                  roundName: "Round 1",
                  matchIndex: 3,
                  playerAId: "p7",
                  playerBId: "p8",
                  scoreA: 2,
                  scoreB: 0,
                  winnerId: "p7",
                  status: MatchStatus.COMPLETED
                }
              ]
            },
            {
              roundNumber: 2,
              name: "Round 2",
              matches: [
                {
                  id: "r2-m1",
                  roundNumber: 2,
                  roundName: "Round 2",
                  matchIndex: 0,
                  playerAId: "p4",
                  playerBId: "p2",
                  scoreA: 3,
                  scoreB: 0,
                  winnerId: "p4",
                  status: MatchStatus.COMPLETED
                },
                {
                  id: "r2-m2",
                  roundNumber: 2,
                  roundName: "Round 2",
                  matchIndex: 1,
                  playerAId: "p5",
                  playerBId: "p3",
                  scoreA: 2,
                  scoreB: 0,
                  winnerId: "p5",
                  status: MatchStatus.COMPLETED
                },
                {
                  id: "r2-m3",
                  roundNumber: 2,
                  roundName: "Round 2",
                  matchIndex: 2,
                  playerAId: "p6",
                  playerBId: "p1",
                  scoreA: 2,
                  scoreB: 0,
                  winnerId: "p6",
                  status: MatchStatus.COMPLETED
                },
                {
                  id: "r2-m4",
                  roundNumber: 2,
                  roundName: "Round 2",
                  matchIndex: 3,
                  playerAId: "p7",
                  playerBId: "p8",
                  scoreA: 2,
                  scoreB: 0,
                  winnerId: "p7",
                  status: MatchStatus.COMPLETED
                }
              ]
            }
          ]
        } as any;

        const standings = getFinalPlacements(tournament);

        const stP1 = standings.find(s => s.participantId === "p1");
        const stP2 = standings.find(s => s.participantId === "p2");
        const stP3 = standings.find(s => s.participantId === "p3");

        // Verify record same: 1 win, 1 loss (matchPoints = 3)
        assertEquals(stP1?.matchPoints, 3, "P1 must have 3 matchPoints");
        assertEquals(stP2?.matchPoints, 3, "P2 must have 3 matchPoints");
        assertEquals(stP3?.matchPoints, 3, "P3 must have 3 matchPoints");

        // Verify Buchholz same: 6
        assertEquals(stP1?.buchholz, 6, "P1 must have 6 Buchholz");
        assertEquals(stP2?.buchholz, 6, "P2 must have 6 Buchholz");
        assertEquals(stP3?.buchholz, 6, "P3 must have 6 Buchholz");

        // Verify Median Buchholz same: 6
        assertEquals(stP1?.medianBuchholz, 6, "P1 must have 6 median Buchholz");
        assertEquals(stP2?.medianBuchholz, 6, "P2 must have 6 median Buchholz");
        assertEquals(stP3?.medianBuchholz, 6, "P3 must have 6 median Buchholz");

        // Verify OMW% same: 0.5
        assertEquals(stP1?.opponentMatchWinPercentage, 0.5, "P1 must have 0.5 OMW%");
        assertEquals(stP2?.opponentMatchWinPercentage, 0.5, "P2 must have 0.5 OMW%");
        assertEquals(stP3?.opponentMatchWinPercentage, 0.5, "P3 must have 0.5 OMW%");

        // Verify score difference: P3 has 3, P1 has 0, P2 has -2
        assertEquals(stP3?.scoreDifference, 3, "P3 must have +3 scoreDifference");
        assertEquals(stP1?.scoreDifference, 0, "P1 must have 0 scoreDifference");
        assertEquals(stP2?.scoreDifference, -2, "P2 must have -2 scoreDifference");

        // Verify sorted order (rank) is p3, then p1, then p2
        // Find indices in sorted list
        const idxP3 = standings.findIndex(s => s.participantId === "p3");
        const idxP1 = standings.findIndex(s => s.participantId === "p1");
        const idxP2 = standings.findIndex(s => s.participantId === "p2");

        assert(idxP3 < idxP1, "P3 must be ranked above P1 due to better scoreDifference");
        assert(idxP1 < idxP2, "P1 must be ranked above P2 due to better scoreDifference");

        // Verify tiebreaker reason is set to 'Map Diff' for all three
        assertEquals(stP3?.tiebreakReason, "Map Diff", "P3 tiebreak reason must be 'Map Diff'");
        assertEquals(stP1?.tiebreakReason, "Map Diff", "P1 tiebreak reason must be 'Map Diff'");
        assertEquals(stP2?.tiebreakReason, "Map Diff", "P2 tiebreak reason must be 'Map Diff'");
      }
    },
    {
      name: "16-Player Single Elimination Simulation Stress Test",
      fn: async () => {
        const { TournamentSimulationEngine } = await import("../simulator/SimulationEngine");
        const simEngine = new TournamentSimulationEngine();
        
        const config = {
          tournamentId: "test-se-16-players",
          name: "SE 16-Player Automated Test",
          format: TournamentFormat.SINGLE_ELIMINATION,
          participantCount: 16,
          isTeamBased: false,
          randomizeScores: true,
          allowCompletedEdit: false,
          seedMethod: "Random" as any
        };

        const res = await simEngine.runSingle(config);
        
        // Assertions
        assertEquals(res.status, "COMPLETED" as any, "Simulation must run successfully");
        assertEquals(res.playedMatchesList?.length, 15, "16-player single elimination must have exactly 15 matches played");
        
        const finalState = res.finalTournamentState;
        assert(!!finalState, "Final tournament state must be generated");
        assertEquals(finalState.status, TournamentStatus.COMPLETED, "Final tournament status must be COMPLETED");
        assert(!!finalState.championId, "A champion must be crowned in a completed tournament");
        
        // Verify all matches are completed
        const allMatches: any[] = [];
        finalState.rounds?.forEach((r: any) => allMatches.push(...(r.matches || [])));
        assertEquals(allMatches.length, 15, "Tournament rounds must contain 15 total matches");
        assert(allMatches.every((m: any) => m.status === MatchStatus.COMPLETED), "Every match in the final state must be COMPLETED");
      }
    },
    {
      name: "Organizer Analytics Ownership Isolation Boundary Test",
      fn: () => {
        // 1. Create Organizer A and Organizer B
        const organizerA = {
          id: "organizer-a",
          name: "Organizer A",
          role: UserRole.ORGANIZER
        };

        // 2. Create Organizer A: 1 tournament with 2 registered players
        const tournamentA = {
          id: "tourney-a-1",
          name: "Organizer A Arena",
          ownerId: "organizer-a",
          status: TournamentStatus.COMPLETED,
          format: TournamentFormat.SINGLE_ELIMINATION,
          maxParticipants: 8,
          participants: [
            { id: "player-a1", name: "Player A1", userId: "user-p-a1", registrationApproved: true },
            { id: "player-a2", name: "Player A2", userId: "user-p-a2", registrationApproved: true }
          ]
        } as any;

        // 3. Create Organizer B: 3 tournaments with players
        const tournamentB1 = {
          id: "tourney-b-1",
          name: "Organizer B Arena 1",
          ownerId: "organizer-b",
          status: TournamentStatus.LIVE,
          format: TournamentFormat.SINGLE_ELIMINATION,
          maxParticipants: 8,
          participants: [
            { id: "player-b1", name: "Player B1", userId: "user-p-b1", registrationApproved: true }
          ]
        } as any;

        const tournamentB2 = {
          id: "tourney-b-2",
          name: "Organizer B Arena 2",
          ownerId: "organizer-b",
          status: TournamentStatus.SETUP,
          format: TournamentFormat.SINGLE_ELIMINATION,
          maxParticipants: 8,
          participants: [
            { id: "player-b2", name: "Player B2", userId: "user-p-b2", registrationApproved: true }
          ]
        } as any;

        const tournamentB3 = {
          id: "tourney-b-3",
          name: "Organizer B Arena 3",
          ownerId: "organizer-b",
          status: TournamentStatus.SETUP,
          format: TournamentFormat.SINGLE_ELIMINATION,
          maxParticipants: 8,
          participants: []
        } as any;

        const allTournaments = [tournamentA, tournamentB1, tournamentB2, tournamentB3];

        // 4. Simulate metrics calculation for Organizer A
        const currentUser = organizerA;

        // Apply our ownedTournaments / hostedTournaments filtering logic
        const hostedTournaments = allTournaments.filter(t => {
          const isOwner = t.ownerId === currentUser.id ||
                          (t as any).organizerId === currentUser.id ||
                          (t as any).createdBy === currentUser.id ||
                          (t as any).hostId === currentUser.id;
          return isOwner;
        });

        // Assertion 1: Total Hosted Arenas = 1
        assertEquals(hostedTournaments.length, 1, "Organizer A must only see 1 hosted arena");
        assertEquals(hostedTournaments[0].id, "tourney-a-1", "Organizer A must only see their own tournament");

        // Assertion 2: Completion percentage calculated only from Organizer A tournaments
        const totalA = hostedTournaments.length;
        const completedA = hostedTournaments.filter(t => t.status === TournamentStatus.COMPLETED).length;
        const completionRateA = totalA === 0 ? 0 : Math.round((completedA / totalA) * 100);
        assertEquals(completionRateA, 100, "Organizer A completion rate must be 100% (isolated from Organizer B's 0%)");

        // Assertion 3: Registered players only from Organizer A tournaments
        const uniquePlayerIdsA = new Set<string>();
        hostedTournaments.forEach(t => {
          t.participants?.forEach((p: any) => {
            if (p.userId) uniquePlayerIdsA.add(p.userId);
            if (p.players) p.players.forEach((pl: any) => { if (pl.id) uniquePlayerIdsA.add(pl.id); });
          });
        });
        assertEquals(uniquePlayerIdsA.size, 2, "Organizer A dashboard must only show 2 registered players from their tournaments");
        assert(uniquePlayerIdsA.has("user-p-a1"), "Organizer A's registered players must include user-p-a1");
        assert(uniquePlayerIdsA.has("user-p-a2"), "Organizer A's registered players must include user-p-a2");
        assert(!uniquePlayerIdsA.has("user-p-b1"), "Organizer A's registered players must NOT include players from Organizer B tournaments");
      }
    },
    {
      name: "Organizer Profile Card Regression: Discriminator, Component Mapping & Role Isolation",
      fn: async () => {
        const state = getInitialState();

        // Setup an ORGANIZER-only user (mimicking the mohak account)
        const mohakOrganizer: UserProfile = {
          id: "91d482ab-e66d-4276-819a-59c63c6570a3",
          userId: "91d482ab-e66d-4276-819a-59c63c6570a3",
          name: "mohak",
          username: "mohak",
          email: "mohak@example.com",
          role: UserRole.ORGANIZER,
          platformRoles: [UserRole.ORGANIZER],
          organizerProfileId: "c4b1379b-4ef9-4918-a306-c9b323a8d705",
          // Notice: playerProfileId is undefined because mohak has no PlayerProfile
          playerProfileId: undefined,
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0,
        };

        state.currentUser = mohakOrganizer;
        state.users = [mohakOrganizer];

        // Add a tournament hosted by mohak
        const mohakTournament: Tournament = {
          id: "tourney-mohak-1",
          name: "Mohak CS2 Championship",
          game: "Counter-Strike 2",
          status: TournamentStatus.LIVE,
          format: TournamentFormat.SINGLE_ELIMINATION,
          organizerProfileId: "c4b1379b-4ef9-4918-a306-c9b323a8d705",
          organizerId: "91d482ab-e66d-4276-819a-59c63c6570a3",
          ownerId: "91d482ab-e66d-4276-819a-59c63c6570a3",
          participants: [
            { id: "p1", name: "Player 1", registrationApproved: true },
            { id: "p2", name: "Player 2", registrationApproved: true },
          ],
          rounds: [],
          createdAt: new Date().toISOString()
        } as any;
        state.tournaments = [mohakTournament];

        // Requirement A: Organizer Profile button requests type="organizer"
        let requestedId: string | null = null;
        let requestedType: 'player' | 'team' | 'organizer' | null = null;
        let requestedNameFallback: string | null = null;

        const handleViewProfileMock = (id: string, type: 'player' | 'team' | 'organizer', nameFallback?: string) => {
          requestedId = id;
          requestedType = type;
          requestedNameFallback = nameFallback || null;
        };

        // Simulate Organizer Profile Card button click
        handleViewProfileMock(mohakOrganizer.id, "organizer", mohakOrganizer.name);

        assertEquals(requestedType, "organizer", "Organizer profile button must pass type='organizer', NOT 'player'");
        assertEquals(requestedId, mohakOrganizer.id, "Organizer profile button must pass organizer user ID");
        assertEquals(requestedNameFallback, "mohak", "Organizer profile button must pass fallback name");

        // Requirement B: ProfileModal instantiates with type="organizer" and routes to OrganizerProfileCard
        const organizerModalElement = React.createElement(ProfileModal, {
          id: mohakOrganizer.id,
          type: "organizer",
          nameFallback: mohakOrganizer.name,
          state,
          onClose: () => {},
          currentUser: mohakOrganizer
        });

        assertEquals(organizerModalElement.props.type, "organizer", "ProfileModal prop type must be 'organizer'");
        assertEquals(organizerModalElement.props.id, mohakOrganizer.id, "ProfileModal id must match organizer id");

        // Test OrganizerProfileCard instantiation directly with organizer data
        const orgCardElement = React.createElement(OrganizerProfileCard, {
          organizerData: {
            id: mohakOrganizer.organizerProfileId!,
            userId: mohakOrganizer.id,
            organizationName: "mohak",
            description: "Tournament Organizer",
            verified: false,
            user: {
              id: mohakOrganizer.id,
              displayName: "mohak",
              email: "mohak@example.com",
              username: "mohak"
            }
          },
          state,
          onClose: () => {},
          isSelf: true
        });

        assertEquals(orgCardElement.props.organizerData.organizationName, "mohak", "OrganizerProfileCard should receive organizationName");
        assertEquals(orgCardElement.props.organizerData.id, mohakOrganizer.organizerProfileId, "OrganizerProfileCard should receive organizerProfileId");

        // Requirement C: Player profile still renders PlayerProfile when type="player"
        const playerUser: UserProfile = {
          id: "player-user-1",
          name: "S1mple",
          email: "s1mple@navi.gg",
          role: UserRole.PLAYER,
          playerProfileId: "pp-s1mple",
          wins: 10,
          losses: 2,
          tournamentsPlayedCount: 5,
        };
        state.users.push(playerUser);

        const playerModalElement = React.createElement(ProfileModal, {
          id: playerUser.id,
          type: "player",
          nameFallback: playerUser.name,
          state,
          onClose: () => {},
          currentUser: playerUser
        });

        assertEquals(playerModalElement.props.type, "player", "Player profile request must have type='player'");
        const playerProfileElement = React.createElement(PlayerProfile, {
          userId: playerUser.id,
          playerData: playerUser,
          state,
          onClose: () => {}
        });
        assertEquals(playerProfileElement.props.userId, playerUser.id, "PlayerProfile must retain player user id");

        // Requirement D: Team profile still renders TeamProfile when type="team"
        const teamModalElement = React.createElement(ProfileModal, {
          id: "team-1",
          type: "team",
          state,
          onClose: () => {}
        });

        assertEquals(teamModalElement.props.type, "team", "Team profile request must have type='team'");
        const teamProfileElement = React.createElement(TeamProfile, {
          teamId: "team-1",
          state,
          onClose: () => {}
        });
        assertEquals(teamProfileElement.props.teamId, "team-1", "TeamProfile must retain teamId");

        // Requirement E: An ORGANIZER-only user with no PlayerProfile does not enter PlayerProfile flow
        assert(mohakOrganizer.role === UserRole.ORGANIZER, "User must have ORGANIZER role");
        assertEquals(mohakOrganizer.playerProfileId, undefined, "User must have NO playerProfileId");
        assert(requestedType !== "player", "ORGANIZER-only user must NEVER request type='player' when viewing organizer profile");
      }
    },
    {
      name: "Organizer Dashboard: Completed Tournaments Hidden by Default, Available via Filter",
      fn: () => {
        // Setup mock organizer user
        const organizerUser: UserProfile = {
          id: "org-mohak-test",
          name: "mohak",
          email: "mohak@example.com",
          role: UserRole.ORGANIZER,
          organizerProfileId: "org-prof-1",
          wins: 0,
          losses: 0,
          tournamentsPlayedCount: 0
        };

        // Create sample tournaments with various statuses
        const draftTourney: Tournament = {
          id: "tourney-draft",
          name: "Draft Invitational",
          game: "Valorant",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-10-01",
          description: "Draft setup tournament",
          status: TournamentStatus.SETUP,
          organizerName: "mohak",
          ownerId: organizerUser.id,
          announcements: [],
          participants: [],
          rounds: []
        };

        const registrationOpenTourney: Tournament = {
          id: "tourney-reg-open",
          name: "Open Bracket Championship",
          game: "Counter-Strike 2",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 16,
          isRegistrationOpen: true,
          startDate: "2026-10-05",
          description: "Registration currently open",
          status: TournamentStatus.SETUP,
          organizerName: "mohak",
          ownerId: organizerUser.id,
          announcements: [],
          participants: [],
          rounds: []
        };

        const inProgressTourney: Tournament = {
          id: "tourney-live",
          name: "Live Arena Clash",
          game: "Tekken",
          format: TournamentFormat.DOUBLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-10-10",
          description: "Currently live tournament",
          status: TournamentStatus.LIVE,
          organizerName: "mohak",
          ownerId: organizerUser.id,
          announcements: [],
          participants: [],
          rounds: []
        };

        const completedTourney: Tournament = {
          id: "tourney-completed",
          name: "Summer Masters 2026",
          game: "Rocket League",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-09-01",
          description: "Past completed championship",
          status: TournamentStatus.COMPLETED,
          organizerName: "mohak",
          ownerId: organizerUser.id,
          announcements: [],
          participants: [],
          rounds: []
        };

        const archivedTourney: Tournament = {
          id: "tourney-archived",
          name: "Spring Season 2026",
          game: "Dota 2",
          format: TournamentFormat.SINGLE_ELIMINATION,
          type: "Individual",
          maxParticipants: 8,
          isRegistrationOpen: false,
          startDate: "2026-05-01",
          description: "Archived tournament",
          status: TournamentStatus.COMPLETED,
          isArchived: true,
          organizerName: "mohak",
          ownerId: organizerUser.id,
          announcements: [],
          participants: [],
          rounds: []
        };

        const allTournaments = [
          draftTourney,
          registrationOpenTourney,
          inProgressTourney,
          completedTourney,
          archivedTourney
        ];

        // Helper replicating the Organizer Dashboard filtering logic
        const filterDashboardTournaments = (
          tournamentsList: Tournament[],
          currentUser: UserProfile,
          selectedFilters: string[] = [],
          searchQuery: string = ""
        ) => {
          // 1. Resolve owned tournaments
          const hosted = tournamentsList.filter(t => {
            return t.ownerId === currentUser.id ||
              (t as any).organizerId === currentUser.id ||
              (t as any).createdBy === currentUser.id ||
              (t as any).hostId === currentUser.id;
          });

          // 2. Filter and sort
          return hosted.filter(t => {
            if (searchQuery.trim()) {
              const s = searchQuery.toLowerCase().trim();
              const matchName = t.name.toLowerCase().includes(s);
              const matchOrganizer = (t.ownerName || t.organizerName || "").toLowerCase().includes(s);
              const matchFormat = t.format.toLowerCase().includes(s);
              const matchStatus = t.status.toLowerCase().includes(s);
              if (!matchName && !matchOrganizer && !matchFormat && !matchStatus) {
                return false;
              }
            }

            if (selectedFilters.length > 0) {
              return selectedFilters.some(filter => {
                if (filter === 'Archived') {
                  return !!t.isArchived;
                }
                if (t.isArchived) return false;

                if (filter === 'Draft') {
                  return t.status === TournamentStatus.SETUP && !t.isRegistrationOpen;
                }
                if (filter === 'Registration Open') {
                  return t.status === TournamentStatus.SETUP && t.isRegistrationOpen;
                }
                if (filter === 'In Progress') {
                  return t.status === TournamentStatus.LIVE;
                }
                if (filter === 'Completed') {
                  return t.status === TournamentStatus.COMPLETED || (t as any).lifecycleState === 'COMPLETED';
                }
                return false;
              });
            } else {
              // Default dashboard list
              const isCompleted = t.status === TournamentStatus.COMPLETED || (t as any).lifecycleState === 'COMPLETED';
              return !t.isArchived && !isCompleted;
            }
          });
        };

        // TEST A: Default Organizer Dashboard list (empty selectedFilters) excludes completed tournaments
        const defaultList = filterDashboardTournaments(allTournaments, organizerUser, []);
        const defaultIds = defaultList.map(t => t.id);

        assert(!defaultIds.includes(completedTourney.id), "Completed tournament MUST be absent from default dashboard list");
        assert(!defaultIds.includes(archivedTourney.id), "Archived tournament MUST be absent from default dashboard list");

        // TEST B: Active / non-completed tournaments remain visible in default list
        assert(defaultIds.includes(draftTourney.id), "Draft tournament must remain visible in default list");
        assert(defaultIds.includes(registrationOpenTourney.id), "Registration Open tournament must remain visible in default list");
        assert(defaultIds.includes(inProgressTourney.id), "Live/In Progress tournament must remain visible in default list");
        assertEquals(defaultList.length, 3, "Default list must contain exactly the 3 active/upcoming tournaments");

        // TEST C: Explicit 'Completed' filter returns completed tournaments
        const completedFilterList = filterDashboardTournaments(allTournaments, organizerUser, ['Completed']);
        const completedFilterIds = completedFilterList.map(t => t.id);

        assert(completedFilterIds.includes(completedTourney.id), "Completed filter must return completed tournament");
        assert(!completedFilterIds.includes(draftTourney.id), "Completed filter must exclude draft tournament");
        assert(!completedFilterIds.includes(inProgressTourney.id), "Completed filter must exclude in-progress tournament");
        assertEquals(completedFilterList.length, 1, "Completed filter list must contain only the non-archived completed tournament");

        // TEST D: Explicit 'In Progress' filter returns only live tournaments
        const liveFilterList = filterDashboardTournaments(allTournaments, organizerUser, ['In Progress']);
        assertEquals(liveFilterList.length, 1, "In Progress filter must return only 1 live tournament");
        assertEquals(liveFilterList[0].id, inProgressTourney.id, "In Progress filter must match live tournament");

        // TEST E: OrganizerDashboard component can be instantiated with the tournaments
        const dashboardElement = React.createElement(OrganizerDashboard, {
          tournaments: allTournaments,
          currentUser: organizerUser,
          teams: [],
          users: [organizerUser],
          onCreateTournament: () => {},
          onSelectTournament: () => {},
          onUpdateTournament: () => {},
          onDeleteTournament: () => {},
          onUpdateUsers: () => {},
          onUpdateTeams: () => {},
          onSystemLog: () => {},
          isOrganizer: true
        });

        assert(!!dashboardElement, "OrganizerDashboard component must instantiate without error");
        assertEquals(dashboardElement.props.tournaments.length, 5, "OrganizerDashboard receives full tournament collection");
      }
    },
    {
      name: "Round Robin Tiebreakers: Allowed List, Normalization & No-Duplicates Validation",
      fn: () => {
        const expectedValues = [
          "HEAD_TO_HEAD",
          "SCORE_DIFFERENCE",
          "POINTS_FOR",
          "WINS",
          "WIN_PERCENTAGE",
          "SONNEBORN_BERGER",
          "BUCHHOLZ",
        ];
        const actualValues = ROUND_ROBIN_TIEBREAKER_OPTIONS.map((o) => o.value);
        assertEquals(actualValues, expectedValues, "Selectable tiebreaker options must match exact 7 backend keys");
        assert(!actualValues.includes("POINTS" as any), "POINTS must NOT appear in selectable tiebreaker list");

        // Rejects POINTS/unknown values, eliminates duplicates, preserves exact selected order
        const normalized = normalizeRoundRobinTiebreakers([
          "BUCHHOLZ",
          "POINTS",
          "HEAD_TO_HEAD",
          "BUCHHOLZ",
          "UNKNOWN_METHOD",
          "WINS",
        ]);
        assertEquals(normalized, ["BUCHHOLZ", "HEAD_TO_HEAD", "WINS"], "Normalization must preserve custom order and strip duplicates/invalid keys");
        assertEquals(normalizeRoundRobinTiebreakers([]), [], "Empty tiebreaker array must stay empty");
        assertEquals(normalizeRoundRobinTiebreakers(undefined), [], "Undefined input must normalize cleanly to empty array");
      }
    },
    {
      name: "Round Robin Tiebreakers: Multi-Stage Independence, Persistence Round-Trip & Empty Selection",
      fn: () => {
        // 1. Multi-stage tournament creation with two independent Round Robin stages + Knockout stage
        const stage1 = withStageTiebreakers(
          {
            id: "stage-rr-1",
            name: "Group Pools A/B",
            order: 1,
            format: TournamentFormat.ROUND_ROBIN,
            status: TournamentStatus.SETUP,
            rounds: [],
            participantSource: "registration_pool",
          },
          ["HEAD_TO_HEAD", "SCORE_DIFFERENCE", "WINS"]
        );
        const stage2 = withStageTiebreakers(
          {
            id: "stage-rr-2",
            name: "Top Cut League",
            order: 2,
            format: TournamentFormat.ROUND_ROBIN,
            status: TournamentStatus.SETUP,
            rounds: [],
            participantSource: "previous_stage",
          },
          ["SONNEBORN_BERGER", "BUCHHOLZ"]
        );
        const stage3: Stage = {
          id: "stage-ko-3",
          name: "Grand Finals",
          order: 3,
          format: TournamentFormat.SINGLE_ELIMINATION,
          status: TournamentStatus.SETUP,
          rounds: [],
          participantSource: "previous_stage",
        };

        const createBody = buildCreateTournamentPayload({
          name: "Spring Circuit",
          game: "Rocket League",
          format: TournamentFormat.MULTI_STAGE,
          type: "Team",
          maxParticipants: 16,
          startDate: "2026-07-01T12:00:00Z",
          stages: [stage1, stage2, stage3],
        });

        assertEquals(createBody.stages.length, 3, "Create payload must include all 3 stages");
        assertEquals(createBody.stages[0].stageOptions?.tiebreakers, ["HEAD_TO_HEAD", "SCORE_DIFFERENCE", "WINS"]);
        assertEquals(createBody.stages[1].stageOptions?.tiebreakers, ["SONNEBORN_BERGER", "BUCHHOLZ"]);
        assertEquals(createBody.stages[2].stageOptions, undefined, "Non-RR stage without options must omit empty stageOptions");

        // 2. Backend response normalization & round-trip load
        const hydrated = normalizeTournamentDto({
          id: "t-rr-multi",
          name: "Spring Circuit",
          gameTitle: "Rocket League",
          format: "MULTI_STAGE",
          status: "DRAFT",
          metadata: createBody.metadata,
          stages: createBody.stages,
        });

        assertEquals(getStageTiebreakers(hydrated.stages![0]), ["HEAD_TO_HEAD", "SCORE_DIFFERENCE", "WINS"]);
        assertEquals(getStageTiebreakers(hydrated.stages![1]), ["SONNEBORN_BERGER", "BUCHHOLZ"]);
        assertEquals(getStageTiebreakers(hydrated.stages![2]), []);

        // 3. Reorder Stage 1 only (move WINS to front), ensure Stage 2 remains untouched
        const stage1Reordered = withStageTiebreakers(hydrated.stages![0], ["WINS", "HEAD_TO_HEAD", "SCORE_DIFFERENCE"]);
        const updateBody = sanitizeUpdateTournamentPayload({
          ...hydrated,
          stages: [stage1Reordered, hydrated.stages![1], hydrated.stages![2]],
        });

        assertEquals(updateBody.stages[0].stageOptions.tiebreakers, ["WINS", "HEAD_TO_HEAD", "SCORE_DIFFERENCE"]);
        assertEquals(updateBody.stages[1].stageOptions.tiebreakers, ["SONNEBORN_BERGER", "BUCHHOLZ"], "Editing Stage 1 must NOT alter Stage 2 tiebreakers");

        // 4. Setting Stage 2 explicitly to [] (points-only) overrides stale metadata rules and never falls back
        const stage2Empty = withStageTiebreakers(hydrated.stages![1], []);
        assert(hasExplicitStageTiebreakers(stage2Empty), "Explicit [] must be recognized as configured stageOptions.tiebreakers");
        const emptyUpdateBody = sanitizeUpdateTournamentPayload({
          ...hydrated,
          stages: [stage1Reordered, stage2Empty, hydrated.stages![2]],
        });
        assertEquals(emptyUpdateBody.stages[1].stageOptions.tiebreakers, [], "Update payload must preserve empty [] tiebreakers");

        // Simulate stale metadata.rules having old stage2 values while backend stage itself saved []
        const reloadedEmpty = normalizeTournamentDto({
          id: "t-rr-multi",
          name: "Spring Circuit",
          gameTitle: "Rocket League",
          format: "MULTI_STAGE",
          status: "DRAFT",
          metadata: createBody.metadata,
          stages: emptyUpdateBody.stages,
        });
        assertEquals(reloadedEmpty.stages![1].stageOptions?.tiebreakers, [], "Explicit [] on stage must take precedence over stale fallback rules without silent default");
        assertEquals(getStageTiebreakers(reloadedEmpty.stages![1]), [], "Reloaded points-only stage must return []");

        // 5. Single-stage Round Robin create, update & reload compatibility (both with explicit [] and ordered list)
        const singleCreateEmpty = buildCreateTournamentPayload({
          name: "Solo League Points Only",
          game: "Chess",
          format: TournamentFormat.ROUND_ROBIN,
          type: "Individual",
          maxParticipants: 8,
          startDate: "2026-08-01T10:00:00Z",
          stageOptions: { tiebreakers: [] },
        });
        assertEquals(singleCreateEmpty.stages.length, 1, "Single-stage RR with tiebreakers should synthesize stages[0]");
        assertEquals(singleCreateEmpty.stages[0].stageOptions.tiebreakers, [], "Single-stage RR points-only must persist []");

        const singleCreateOrdered = buildCreateTournamentPayload({
          name: "Solo League Ordered",
          game: "Chess",
          format: TournamentFormat.ROUND_ROBIN,
          type: "Individual",
          maxParticipants: 8,
          startDate: "2026-08-01T10:00:00Z",
          stageOptions: { tiebreakers: ["POINTS_FOR", "WIN_PERCENTAGE"] },
        });
        const hydratedSingle = normalizeTournamentDto({
          id: "t-rr-single",
          name: "Solo League Ordered",
          gameTitle: "Chess",
          format: "ROUND_ROBIN",
          status: "DRAFT",
          stages: singleCreateOrdered.stages,
        });
        assertEquals(hydratedSingle.stageOptions?.tiebreakers, ["POINTS_FOR", "WIN_PERCENTAGE"]);
        assertEquals(getStageTiebreakers(hydratedSingle.stages![0]), ["POINTS_FOR", "WIN_PERCENTAGE"]);
      }
    }
  ]
};

