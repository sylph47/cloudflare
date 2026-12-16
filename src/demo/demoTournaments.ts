/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Tournament, TournamentFormat, TournamentStatus, MatchStatus } from "../types";
import { demoTeams } from "./demoTeams";
import { createDemoMatch } from "./demoMatches";

// Helper to find a team by ID
const findDemoTeam = (id: string) => {
  return demoTeams.find(t => t.id === id) || demoTeams[0];
};

export const demoTournaments: Tournament[] = [
  // 1. Single Elimination (Completed, Final Completed)
  {
    id: "demo-t-1-single",
    name: "Valorant Showcase Masters",
    game: "Valorant",
    category: "ESPORTS",
    format: TournamentFormat.SINGLE_ELIMINATION,
    type: "Team",
    tournamentType: "TEAM",
    maxParticipants: 8,
    isRegistrationOpen: false,
    startDate: "2026-07-01",
    description: "The ultimate Valorant tournament featuring the top showcase teams.",
    status: TournamentStatus.COMPLETED,
    lifecycleState: "COMPLETED",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: true,
    championId: "demo-team-apex",
    runnerUpId: "demo-team-vortex",
    announcements: [
      {
        id: "a-1",
        title: "Tournament Finished!",
        content: "Congratulations to Apex Gaming for winning the showcase!",
        date: "2026-07-03T20:00:00Z"
      }
    ],
    participants: [
      { id: "demo-team-apex", name: "Apex Gaming", registrationApproved: true, teamName: "Apex Gaming", players: findDemoTeam("demo-team-apex").players, seed: 1, checkedIn: true },
      { id: "demo-team-vortex", name: "Vortex Esports", registrationApproved: true, teamName: "Vortex Esports", players: findDemoTeam("demo-team-vortex").players, seed: 2, checkedIn: true },
      { id: "demo-team-valkyries", name: "Valkyries", registrationApproved: true, teamName: "Valkyries", players: findDemoTeam("demo-team-valkyries").players, seed: 3, checkedIn: true },
      { id: "demo-team-spectres", name: "Spectres Clan", registrationApproved: true, teamName: "Spectres Clan", players: findDemoTeam("demo-team-spectres").players, seed: 4, checkedIn: true },
      { id: "demo-team-t5", name: "Sentinels Esports", registrationApproved: true, teamName: "Sentinels Esports", seed: 5, checkedIn: true },
      { id: "demo-team-t6", name: "Paper Rex", registrationApproved: true, teamName: "Paper Rex", seed: 6, checkedIn: true },
      { id: "demo-team-t7", name: "Fnatic", registrationApproved: true, teamName: "Fnatic", seed: 7, checkedIn: true },
      { id: "demo-team-t8", name: "NAVI Esports", registrationApproved: true, teamName: "NAVI Esports", seed: 8, checkedIn: true }
    ],
    rounds: [
      // Round 1 (Quarterfinals)
      {
        roundNumber: 1,
        name: "Quarterfinals",
        matches: [
          { ...createDemoMatch("r1-m1", 1, "Quarterfinals", 0, "demo-team-apex", "demo-team-t8", "Apex Gaming", "NAVI Esports", MatchStatus.COMPLETED, 2, 0, 'A', "demo-team-apex"), nextMatchId: "r2-m1", nextMatchSlot: 'A' },
          { ...createDemoMatch("r1-m2", 1, "Quarterfinals", 1, "demo-team-spectres", "demo-team-t5", "Spectres Clan", "Sentinels Esports", MatchStatus.COMPLETED, 1, 2, 'B', "demo-team-t5"), nextMatchId: "r2-m1", nextMatchSlot: 'B' },
          { ...createDemoMatch("r1-m3", 1, "Quarterfinals", 2, "demo-team-vortex", "demo-team-t7", "Vortex Esports", "Fnatic", MatchStatus.COMPLETED, 2, 1, 'A', "demo-team-vortex"), nextMatchId: "r2-m2", nextMatchSlot: 'A' },
          { ...createDemoMatch("r1-m4", 1, "Quarterfinals", 3, "demo-team-valkyries", "demo-team-t6", "Valkyries", "Paper Rex", MatchStatus.COMPLETED, 2, 0, 'A', "demo-team-valkyries"), nextMatchId: "r2-m2", nextMatchSlot: 'B' }
        ]
      },
      // Round 2 (Semifinals)
      {
        roundNumber: 2,
        name: "Semifinals",
        matches: [
          { ...createDemoMatch("r2-m1", 2, "Semifinals", 0, "demo-team-apex", "demo-team-t5", "Apex Gaming", "Sentinels Esports", MatchStatus.COMPLETED, 2, 1, 'A', "demo-team-apex"), nextMatchId: "r3-m1", nextMatchSlot: 'A' },
          { ...createDemoMatch("r2-m2", 2, "Semifinals", 1, "demo-team-vortex", "demo-team-valkyries", "Vortex Esports", "Valkyries", MatchStatus.COMPLETED, 2, 0, 'A', "demo-team-vortex"), nextMatchId: "r3-m1", nextMatchSlot: 'B' }
        ]
      },
      // Round 3 (Grand Finals)
      {
        roundNumber: 3,
        name: "Grand Finals",
        matches: [
          { ...createDemoMatch("r3-m1", 3, "Grand Finals", 0, "demo-team-apex", "demo-team-vortex", "Apex Gaming", "Vortex Esports", MatchStatus.COMPLETED, 3, 1, 'A', "demo-team-apex") }
        ]
      }
    ]
  },

  // 2. Double Elimination (Live, Playoffs Running / Bracket Generated)
  {
    id: "demo-t-2-double",
    name: "Rocket League Pro Cup",
    game: "Rocket League",
    category: "ESPORTS",
    format: TournamentFormat.DOUBLE_ELIMINATION,
    type: "Team",
    tournamentType: "TEAM",
    maxParticipants: 8,
    isRegistrationOpen: false,
    startDate: "2026-07-10",
    description: "Double elimination bracket for extreme high-intensity aerial play.",
    status: TournamentStatus.LIVE,
    lifecycleState: "LIVE",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: true,
    announcements: [
      {
        id: "a-2",
        title: "Losers Bracket Intensifies!",
        content: "Don't miss the current matches live on the viewer.",
        date: "2026-07-11T21:00:00Z"
      }
    ],
    participants: [
      { id: "demo-team-apex", name: "Apex Gaming", registrationApproved: true, teamName: "Apex Gaming", players: findDemoTeam("demo-team-apex").players, seed: 1, checkedIn: true },
      { id: "demo-team-vortex", name: "Vortex Esports", registrationApproved: true, teamName: "Vortex Esports", players: findDemoTeam("demo-team-vortex").players, seed: 2, checkedIn: true },
      { id: "demo-team-valkyries", name: "Valkyries", registrationApproved: true, teamName: "Valkyries", players: findDemoTeam("demo-team-valkyries").players, seed: 3, checkedIn: true },
      { id: "demo-team-spectres", name: "Spectres Clan", registrationApproved: true, teamName: "Spectres Clan", players: findDemoTeam("demo-team-spectres").players, seed: 4, checkedIn: true },
      { id: "demo-team-t5", name: "G2 Stride", registrationApproved: true, teamName: "G2 Stride", seed: 5, checkedIn: true },
      { id: "demo-team-t6", name: "Team Vitality", registrationApproved: true, teamName: "Team Vitality", seed: 6, checkedIn: true },
      { id: "demo-team-t7", name: "Karmine Corp", registrationApproved: true, teamName: "Karmine Corp", seed: 7, checkedIn: true },
      { id: "demo-team-t8", name: "BDS Esports", registrationApproved: true, teamName: "BDS Esports", seed: 8, checkedIn: true }
    ],
    rounds: [
      // Winners Round 1
      {
        roundNumber: 1,
        name: "Winners Round 1",
        matches: [
          { ...createDemoMatch("w-r1-m1", 1, "Winners Round 1", 0, "demo-team-apex", "demo-team-t8", "Apex Gaming", "BDS Esports", MatchStatus.COMPLETED, 3, 1, 'A', "demo-team-apex"), nextMatchId: "w-r2-m1", nextMatchSlot: 'A', losersNextMatchId: "l-r1-m1", losersNextMatchSlot: 'A' },
          { ...createDemoMatch("w-r1-m2", 1, "Winners Round 1", 1, "demo-team-spectres", "demo-team-t5", "Spectres Clan", "G2 Stride", MatchStatus.COMPLETED, 2, 3, 'B', "demo-team-t5"), nextMatchId: "w-r2-m1", nextMatchSlot: 'B', losersNextMatchId: "l-r1-m1", losersNextMatchSlot: 'B' },
          { ...createDemoMatch("w-r1-m3", 1, "Winners Round 1", 2, "demo-team-vortex", "demo-team-t7", "Vortex Esports", "Karmine Corp", MatchStatus.COMPLETED, 3, 0, 'A', "demo-team-vortex"), nextMatchId: "w-r2-m2", nextMatchSlot: 'A', losersNextMatchId: "l-r1-m2", losersNextMatchSlot: 'A' },
          { ...createDemoMatch("w-r1-m4", 1, "Winners Round 1", 3, "demo-team-valkyries", "demo-team-t6", "Valkyries", "Team Vitality", MatchStatus.COMPLETED, 3, 2, 'A', "demo-team-valkyries"), nextMatchId: "w-r2-m2", nextMatchSlot: 'B', losersNextMatchId: "l-r1-m2", losersNextMatchSlot: 'B' }
        ]
      },
      // Winners Round 2 (Winners Semis)
      {
        roundNumber: 2,
        name: "Winners Semifinals",
        matches: [
          { ...createDemoMatch("w-r2-m1", 2, "Winners Semifinals", 0, "demo-team-apex", "demo-team-t5", "Apex Gaming", "G2 Stride", MatchStatus.READY), nextMatchId: "w-r3-m1", nextMatchSlot: 'A', losersNextMatchId: "l-r2-m1", losersNextMatchSlot: 'A' },
          { ...createDemoMatch("w-r2-m2", 2, "Winners Semifinals", 1, "demo-team-vortex", "demo-team-valkyries", "Vortex Esports", "Valkyries", MatchStatus.READY), nextMatchId: "w-r3-m1", nextMatchSlot: 'B', losersNextMatchId: "l-r2-m2", losersNextMatchSlot: 'A' }
        ]
      },
      // Losers Round 1
      {
        roundNumber: 1,
        name: "Losers Round 1",
        isLosersBracket: true,
        matches: [
          { ...createDemoMatch("l-r1-m1", 1, "Losers Round 1", 0, "demo-team-t8", "demo-team-spectres", "BDS Esports", "Spectres Clan", MatchStatus.LIVE, 1, 1), nextMatchId: "l-r2-m1", nextMatchSlot: 'B' },
          { ...createDemoMatch("l-r1-m2", 1, "Losers Round 1", 1, "demo-team-t7", "demo-team-t6", "Karmine Corp", "Team Vitality", MatchStatus.READY), nextMatchId: "l-r2-m2", nextMatchSlot: 'B' }
        ]
      }
    ]
  },

  // 3. Swiss (Live, Tie-break Stage / Round 3 Live)
  {
    id: "demo-t-3-swiss",
    name: "Grandmaster Chess Showcase",
    game: "Chess",
    category: "SPORTS",
    format: TournamentFormat.SWISS,
    type: "Individual",
    tournamentType: "INDIVIDUAL",
    maxParticipants: 8,
    isRegistrationOpen: false,
    startDate: "2026-07-10",
    description: "Swiss system chess tournament showing competitive standings and ratings.",
    status: TournamentStatus.LIVE,
    lifecycleState: "LIVE",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: true,
    announcements: [],
    participants: [
      { id: "demo-player-alex", name: "Alex Johnson", registrationApproved: true, seed: 1, checkedIn: true },
      { id: "demo-player-sarah", name: "Sarah Smith", registrationApproved: true, seed: 2, checkedIn: true },
      { id: "demo-player-david", name: "David Miller", registrationApproved: true, seed: 3, checkedIn: true },
      { id: "demo-player-emma", name: "Emma Davis", registrationApproved: true, seed: 4, checkedIn: true },
      { id: "demo-player-james", name: "James Wilson", registrationApproved: true, seed: 5, checkedIn: true },
      { id: "demo-player-olivia", name: "Olivia Martinez", registrationApproved: true, seed: 6, checkedIn: true },
      { id: "demo-player-robert", name: "Robert Taylor", registrationApproved: true, seed: 7, checkedIn: true },
      { id: "demo-player-sophia", name: "Sophia Anderson", registrationApproved: true, seed: 8, checkedIn: true }
    ],
    rounds: [
      // Swiss Round 1
      {
        roundNumber: 1,
        name: "Round 1",
        matches: [
          createDemoMatch("swiss-r1-m1", 1, "Round 1", 0, "demo-player-alex", "demo-player-sophia", "Alex Johnson", "Sophia Anderson", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-alex"),
          createDemoMatch("swiss-r1-m2", 1, "Round 1", 1, "demo-player-sarah", "demo-player-robert", "Sarah Smith", "Robert Taylor", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-sarah"),
          createDemoMatch("swiss-r1-m3", 1, "Round 1", 2, "demo-player-david", "demo-player-olivia", "David Miller", "Olivia Martinez", MatchStatus.COMPLETED, 0, 1, 'B', "demo-player-olivia"),
          createDemoMatch("swiss-r1-m4", 1, "Round 1", 3, "demo-player-emma", "demo-player-james", "Emma Davis", "James Wilson", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-emma")
        ]
      },
      // Swiss Round 2
      {
        roundNumber: 2,
        name: "Round 2",
        matches: [
          // Winners play Winners (1-0 records)
          createDemoMatch("swiss-r2-m1", 2, "Round 2", 0, "demo-player-alex", "demo-player-sarah", "Alex Johnson", "Sarah Smith", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-alex"),
          createDemoMatch("swiss-r2-m2", 2, "Round 2", 1, "demo-player-olivia", "demo-player-emma", "Olivia Martinez", "Emma Davis", MatchStatus.COMPLETED, 0, 1, 'B', "demo-player-emma"),
          // Losers play Losers (0-1 records)
          createDemoMatch("swiss-r2-m3", 2, "Round 2", 2, "demo-player-sophia", "demo-player-robert", "Sophia Anderson", "Robert Taylor", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-sophia"),
          createDemoMatch("swiss-r2-m4", 2, "Round 2", 3, "demo-player-david", "demo-player-james", "David Miller", "James Wilson", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-david")
        ]
      },
      // Swiss Round 3 (Live Round, Tie-break stage visible)
      {
        roundNumber: 3,
        name: "Round 3",
        matches: [
          // 2-0 records play for final stand
          createDemoMatch("swiss-r3-m1", 3, "Round 3", 0, "demo-player-alex", "demo-player-emma", "Alex Johnson", "Emma Davis", MatchStatus.LIVE, 0, 0),
          // 1-1 records
          createDemoMatch("swiss-r3-m2", 3, "Round 3", 1, "demo-player-sarah", "demo-player-olivia", "Sarah Smith", "Olivia Martinez", MatchStatus.READY),
          createDemoMatch("swiss-r3-m3", 3, "Round 3", 2, "demo-player-sophia", "demo-player-david", "Sophia Anderson", "David Miller", MatchStatus.READY),
          // 0-2 records
          createDemoMatch("swiss-r3-m4", 3, "Round 3", 3, "demo-player-robert", "demo-player-james", "Robert Taylor", "James Wilson", MatchStatus.READY)
        ]
      }
    ]
  },

  // 4. Round Robin (Live, Bracket Generated / Match schedule in-progress)
  {
    id: "demo-t-4-rr",
    name: "FIFA Pro League",
    game: "FIFA 23",
    category: "SPORTS",
    format: TournamentFormat.ROUND_ROBIN,
    type: "Individual",
    tournamentType: "INDIVIDUAL",
    maxParticipants: 6,
    isRegistrationOpen: false,
    startDate: "2026-07-09",
    description: "Standard Round Robin league where everyone plays everyone once.",
    status: TournamentStatus.LIVE,
    lifecycleState: "LIVE",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: true,
    announcements: [],
    participants: [
      { id: "demo-player-alex", name: "Alex Johnson", registrationApproved: true, seed: 1, checkedIn: true },
      { id: "demo-player-sarah", name: "Sarah Smith", registrationApproved: true, seed: 2, checkedIn: true },
      { id: "demo-player-david", name: "David Miller", registrationApproved: true, seed: 3, checkedIn: true },
      { id: "demo-player-emma", name: "Emma Davis", registrationApproved: true, seed: 4, checkedIn: true },
      { id: "demo-player-james", name: "James Wilson", registrationApproved: true, seed: 5, checkedIn: true },
      { id: "demo-player-olivia", name: "Olivia Martinez", registrationApproved: true, seed: 6, checkedIn: true }
    ],
    rounds: [
      {
        roundNumber: 1,
        name: "Round 1",
        matches: [
          createDemoMatch("rr-r1-m1", 1, "Round 1", 0, "demo-player-alex", "demo-player-olivia", "Alex Johnson", "Olivia Martinez", MatchStatus.COMPLETED, 3, 1, 'A', "demo-player-alex"),
          createDemoMatch("rr-r1-m2", 1, "Round 1", 1, "demo-player-sarah", "demo-player-james", "Sarah Smith", "James Wilson", MatchStatus.COMPLETED, 2, 2, 'draw', undefined),
          createDemoMatch("rr-r1-m3", 1, "Round 1", 2, "demo-player-david", "demo-player-emma", "David Miller", "Emma Davis", MatchStatus.COMPLETED, 1, 4, 'B', "demo-player-emma")
        ]
      },
      {
        roundNumber: 2,
        name: "Round 2",
        matches: [
          createDemoMatch("rr-r2-m1", 2, "Round 2", 0, "demo-player-alex", "demo-player-james", "Alex Johnson", "James Wilson", MatchStatus.LIVE, 1, 0),
          createDemoMatch("rr-r2-m2", 2, "Round 2", 1, "demo-player-olivia", "demo-player-emma", "Olivia Martinez", "Emma Davis", MatchStatus.READY),
          createDemoMatch("rr-r2-m3", 2, "Round 2", 2, "demo-player-sarah", "demo-player-david", "Sarah Smith", "David Miller", MatchStatus.READY)
        ]
      },
      {
        roundNumber: 3,
        name: "Round 3",
        matches: [
          createDemoMatch("rr-r3-m1", 3, "Round 3", 0, "demo-player-alex", "demo-player-emma", "Alex Johnson", "Emma Davis", MatchStatus.READY),
          createDemoMatch("rr-r3-m2", 3, "Round 3", 1, "demo-player-james", "demo-player-david", "James Wilson", "David Miller", MatchStatus.READY),
          createDemoMatch("rr-r3-m3", 3, "Round 3", 2, "demo-player-olivia", "demo-player-sarah", "Olivia Martinez", "Sarah Smith", MatchStatus.READY)
        ]
      }
    ]
  },

  // 5. Round Robin + Playoffs (Group Stage + Playoffs)
  {
    id: "demo-t-5-groupplayoffs",
    name: "League of Legends Arena",
    game: "League of Legends",
    category: "ESPORTS",
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    type: "Team",
    tournamentType: "TEAM",
    maxParticipants: 8,
    isRegistrationOpen: false,
    startDate: "2026-07-08",
    description: "Two groups of four teams. Top 2 from each group advance to Single Elimination Semifinals.",
    status: TournamentStatus.LIVE,
    lifecycleState: "LIVE",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: true,
    announcements: [],
    participants: [
      { id: "demo-team-apex", name: "Apex Gaming", registrationApproved: true, teamName: "Apex Gaming", players: findDemoTeam("demo-team-apex").players, seed: 1, checkedIn: true },
      { id: "demo-team-vortex", name: "Vortex Esports", registrationApproved: true, teamName: "Vortex Esports", players: findDemoTeam("demo-team-vortex").players, seed: 2, checkedIn: true },
      { id: "demo-team-valkyries", name: "Valkyries", registrationApproved: true, teamName: "Valkyries", players: findDemoTeam("demo-team-valkyries").players, seed: 3, checkedIn: true },
      { id: "demo-team-spectres", name: "Spectres Clan", registrationApproved: true, teamName: "Spectres Clan", players: findDemoTeam("demo-team-spectres").players, seed: 4, checkedIn: true },
      { id: "demo-team-t5", name: "Fnatic", registrationApproved: true, teamName: "Fnatic", seed: 5, checkedIn: true },
      { id: "demo-team-t6", name: "T1 Esports", registrationApproved: true, teamName: "T1 Esports", seed: 6, checkedIn: true },
      { id: "demo-team-t7", name: "G2 Esports", registrationApproved: true, teamName: "G2 Esports", seed: 7, checkedIn: true },
      { id: "demo-team-t8", name: "GenG Esports", registrationApproved: true, teamName: "GenG Esports", seed: 8, checkedIn: true }
    ],
    groups: [
      {
        id: "g-a",
        name: "Group A",
        participantIds: ["demo-team-apex", "demo-team-spectres", "demo-team-t5", "demo-team-t8"],
        rounds: [
          {
            roundNumber: 1,
            name: "Round 1",
            matches: [
              createDemoMatch("gp-ga-r1-m1", 1, "Round 1", 0, "demo-team-apex", "demo-team-t8", "Apex Gaming", "GenG Esports", MatchStatus.COMPLETED, 1, 0, 'A', "demo-team-apex"),
              createDemoMatch("gp-ga-r1-m2", 1, "Round 1", 1, "demo-team-spectres", "demo-team-t5", "Spectres Clan", "Fnatic", MatchStatus.COMPLETED, 0, 1, 'B', "demo-team-t5")
            ]
          }
        ]
      },
      {
        id: "g-b",
        name: "Group B",
        participantIds: ["demo-team-vortex", "demo-team-valkyries", "demo-team-t6", "demo-team-t7"],
        rounds: [
          {
            roundNumber: 1,
            name: "Round 1",
            matches: [
              createDemoMatch("gp-gb-r1-m1", 1, "Round 1", 0, "demo-team-vortex", "demo-team-t7", "Vortex Esports", "G2 Esports", MatchStatus.COMPLETED, 1, 0, 'A', "demo-team-vortex"),
              createDemoMatch("gp-gb-r1-m2", 1, "Round 1", 1, "demo-team-valkyries", "demo-team-t6", "Valkyries", "T1 Esports", MatchStatus.COMPLETED, 0, 1, 'B', "demo-team-t6")
            ]
          }
        ]
      }
    ],
    rounds: [], // Usually empty or holds the playoff phase. Let's populate playoffRounds!
    playoffRounds: [
      {
        roundNumber: 1,
        name: "Playoff Semifinals",
        matches: [
          createDemoMatch("playoff-semis-m1", 1, "Playoff Semifinals", 0, "demo-team-apex", "demo-team-valkyries", "Apex Gaming", "Valkyries", MatchStatus.LIVE, 1, 1),
          createDemoMatch("playoff-semis-m2", 1, "Playoff Semifinals", 1, "demo-team-vortex", "demo-team-t5", "Vortex Esports", "Fnatic", MatchStatus.READY)
        ]
      },
      {
        roundNumber: 2,
        name: "Playoff Grand Finals",
        matches: [
          createDemoMatch("playoff-finals-m1", 2, "Playoff Grand Finals", 0, undefined, undefined, "TBD", "TBD", MatchStatus.LOCKED)
        ]
      }
    ]
  },

  // 6. Swiss -> Top 8 (Playoffs Running, Swiss completed, playoffs generated)
  {
    id: "demo-t-6-swisstop8",
    name: "Challengers Masters: Swiss -> Playoffs",
    game: "Valorant",
    category: "ESPORTS",
    format: TournamentFormat.SWISS,
    type: "Individual",
    tournamentType: "INDIVIDUAL",
    maxParticipants: 16,
    isRegistrationOpen: false,
    startDate: "2026-07-05",
    description: "16-player Swiss tournament leading into a Top 8 single-elimination playoff bracket.",
    status: TournamentStatus.LIVE,
    lifecycleState: "LIVE",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: true,
    announcements: [],
    participants: [
      { id: "demo-player-alex", name: "Alex Johnson", registrationApproved: true, seed: 1, checkedIn: true },
      { id: "demo-player-sarah", name: "Sarah Smith", registrationApproved: true, seed: 2, checkedIn: true },
      { id: "demo-player-david", name: "David Miller", registrationApproved: true, seed: 3, checkedIn: true },
      { id: "demo-player-emma", name: "Emma Davis", registrationApproved: true, seed: 4, checkedIn: true },
      { id: "demo-player-james", name: "James Wilson", registrationApproved: true, seed: 5, checkedIn: true },
      { id: "demo-player-olivia", name: "Olivia Martinez", registrationApproved: true, seed: 6, checkedIn: true },
      { id: "demo-player-robert", name: "Robert Taylor", registrationApproved: true, seed: 7, checkedIn: true },
      { id: "demo-player-sophia", name: "Sophia Anderson", registrationApproved: true, seed: 8, checkedIn: true }
    ],
    // Let's model a completed swiss round 1 and playoffRounds for the Top 8 single elimination
    rounds: [
      {
        roundNumber: 1,
        name: "Swiss Round 1",
        matches: [
          createDemoMatch("swiss-t8-r1-m1", 1, "Swiss Round 1", 0, "demo-player-alex", "demo-player-sophia", "Alex Johnson", "Sophia Anderson", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-alex"),
          createDemoMatch("swiss-t8-r1-m2", 1, "Swiss Round 1", 1, "demo-player-sarah", "demo-player-robert", "Sarah Smith", "Robert Taylor", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-sarah"),
          createDemoMatch("swiss-t8-r1-m3", 1, "Swiss Round 1", 2, "demo-player-david", "demo-player-olivia", "David Miller", "Olivia Martinez", MatchStatus.COMPLETED, 0, 1, 'B', "demo-player-olivia"),
          createDemoMatch("swiss-t8-r1-m4", 1, "Swiss Round 1", 3, "demo-player-emma", "demo-player-james", "Emma Davis", "James Wilson", MatchStatus.COMPLETED, 1, 0, 'A', "demo-player-emma")
        ]
      }
    ],
    playoffRounds: [
      {
        roundNumber: 1,
        name: "Playoff Quarterfinals",
        matches: [
          createDemoMatch("playoff8-r1-m1", 1, "Quarterfinals", 0, "demo-player-alex", "demo-player-sophia", "Alex Johnson", "Sophia Anderson", MatchStatus.LIVE, 1, 0),
          createDemoMatch("playoff8-r1-m2", 1, "Quarterfinals", 1, "demo-player-sarah", "demo-player-james", "Sarah Smith", "James Wilson", MatchStatus.READY),
          createDemoMatch("playoff8-r1-m3", 1, "Quarterfinals", 2, "demo-player-emma", "demo-player-robert", "Emma Davis", "Robert Taylor", MatchStatus.READY),
          createDemoMatch("playoff8-r1-m4", 1, "Quarterfinals", 3, "demo-player-olivia", "demo-player-david", "Olivia Martinez", "David Miller", MatchStatus.READY)
        ]
      },
      {
        roundNumber: 2,
        name: "Playoff Semifinals",
        matches: [
          createDemoMatch("playoff8-r2-m1", 2, "Semifinals", 0, undefined, undefined, "TBD", "TBD", MatchStatus.LOCKED),
          createDemoMatch("playoff8-r2-m2", 2, "Semifinals", 1, undefined, undefined, "TBD", "TBD", MatchStatus.LOCKED)
        ]
      }
    ]
  },

  // 7. Battle Royale (Registration Open)
  {
    id: "demo-t-7-br",
    name: "Apex Legends Showdown",
    game: "Apex Legends",
    category: "ESPORTS",
    format: TournamentFormat.BATTLE_ROYALE,
    type: "Individual",
    tournamentType: "INDIVIDUAL",
    maxParticipants: 40,
    isRegistrationOpen: true,
    startDate: "2026-07-25",
    description: "Open lobby Apex Legends battle royale matches. Register to secure your drop spot!",
    status: TournamentStatus.SETUP,
    lifecycleState: "REGISTRATION_OPEN",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: false,
    participants: [
      { id: "demo-player-alex", name: "Alex Johnson", registrationApproved: true, email: "alex.johnson@demo.com", seed: 1, checkedIn: false },
      { id: "demo-player-sarah", name: "Sarah Smith", registrationApproved: true, email: "sarah.smith@demo.com", seed: 2, checkedIn: false },
      { id: "demo-player-david", name: "David Miller", registrationApproved: true, email: "david.miller@demo.com", seed: 3, checkedIn: false }
    ],
    rounds: [],
    announcements: [
      {
        id: "a-br-1",
        title: "Registration Now Live!",
        content: "Join the battle and compete for a $500 prize pool.",
        date: "2026-07-11T10:00:00Z"
      }
    ]
  },

  // 8. Double Elimination (Registration Closed, Check-In Phase)
  {
    id: "demo-t-8-checkin",
    name: "Street Fighter Arena",
    game: "Street Fighter 6",
    category: "ESPORTS",
    format: TournamentFormat.DOUBLE_ELIMINATION,
    type: "Individual",
    tournamentType: "INDIVIDUAL",
    maxParticipants: 8,
    isRegistrationOpen: false,
    startDate: "2026-07-15",
    description: "Street Fighter 6 bracket. Competitors must check in to participate in the final draw.",
    status: TournamentStatus.SETUP,
    lifecycleState: "CHECK_IN",
    organizerName: "Marcus Aurelius",
    ownerId: "demo-organizer-main",
    ownerName: "Marcus Aurelius",
    isPublic: true,
    bracketLocked: false,
    participants: [
      { id: "demo-player-alex", name: "Alex Johnson", registrationApproved: true, email: "alex.johnson@demo.com", seed: 1, checkedIn: true },
      { id: "demo-player-sarah", name: "Sarah Smith", registrationApproved: true, email: "sarah.smith@demo.com", seed: 2, checkedIn: true },
      { id: "demo-player-david", name: "David Miller", registrationApproved: true, email: "david.miller@demo.com", seed: 3, checkedIn: false },
      { id: "demo-player-emma", name: "Emma Davis", registrationApproved: true, email: "emma.davis@demo.com", seed: 4, checkedIn: true },
      { id: "demo-player-james", name: "James Wilson", registrationApproved: true, email: "james.wilson@demo.com", seed: 5, checkedIn: false },
      { id: "demo-player-olivia", name: "Olivia Martinez", registrationApproved: true, email: "olivia.martinez@demo.com", seed: 6, checkedIn: true },
      { id: "demo-player-robert", name: "Robert Taylor", registrationApproved: true, email: "robert.taylor@demo.com", seed: 7, checkedIn: false },
      { id: "demo-player-sophia", name: "Sophia Anderson", registrationApproved: true, email: "sophia.anderson@demo.com", seed: 8, checkedIn: true }
    ],
    rounds: [],
    announcements: [
      {
        id: "a-sf-1",
        title: "Check-in Open!",
        content: "Please check in to secure your tournament slot. Bracket draws generate shortly.",
        date: "2026-07-11T12:00:00Z"
      }
    ]
  }
];
