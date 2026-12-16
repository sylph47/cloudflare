import { TournamentsService } from '../Bracketchamp-Backend-main/src/modules/tournaments/tournaments.service';
import { BracketsService } from '../Bracketchamp-Backend-main/src/modules/brackets/brackets.service';
import { RoundRobinFixtureService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-tiebreaker.service';
import { normalizeTournamentDto } from '../src/services/api/tournament.service';
import { propagateGroupStageToPlayoffs } from '../src/utils/bracketGenerator';
import { MatchStatus as FrontendMatchStatus, TournamentFormat as FrontendTournamentFormat } from '../src/types';

const TournamentFormat = {
  SINGLE_ELIMINATION: 'SINGLE_ELIMINATION',
  DOUBLE_ELIMINATION: 'DOUBLE_ELIMINATION',
  SWISS: 'SWISS',
  ROUND_ROBIN: 'ROUND_ROBIN',
  BATTLE_ROYALE: 'BATTLE_ROYALE',
  MULTI_STAGE: 'MULTI_STAGE',
  GROUP_STAGE_PLAYOFFS: 'GROUP_STAGE_PLAYOFFS',
} as const;

const TournamentStatus = {
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  REGISTRATION_OPEN: 'REGISTRATION_OPEN',
  REGISTRATION_CLOSED: 'REGISTRATION_CLOSED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  ARCHIVED: 'ARCHIVED',
  PENDING: 'PENDING',
} as const;

const MatchStatus = {
  PENDING: 'PENDING',
  READY: 'READY',
  SCHEDULED: 'SCHEDULED',
  LIVE: 'LIVE',
  COMPLETED: 'COMPLETED',
  BYE: 'BYE',
} as const;

async function runVerification() {
  console.log('=== TEST: CROSS-GROUP SEEDING FOR 2 GROUPS (Group Stage -> Playoffs) ===');

  const tourId = 'tourney-cross-group-test';
  const orgUserId = 'user-organizer';

  // In-memory mock database
  const db: any = {
    tournaments: {},
    ruleSets: {},
    stages: {},
    groups: {},
    groupParticipants: {},
    standings: {},
    brackets: {},
    matches: {},
    auditLogs: [],
  };

  db.tournaments[tourId] = {
    id: tourId,
    name: 'Championship 2-Group Tournament',
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    status: TournamentStatus.LIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
    organizerProfile: { userId: orgUserId },
    ruleSet: {
      id: 'rules-01',
      tournamentId: tourId,
      groupCount: 2,
      qualifiersPerGroup: 2,
      playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
      rrWinPoints: 3,
      rrLossPoints: 0,
      rrDrawPoints: 1,
    },
  };

  db.stages['stage-1'] = {
    id: 'stage-1',
    tournamentId: tourId,
    name: 'Group Stage (Phase 1)',
    order: 1,
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    status: TournamentStatus.LIVE,
    options: { groupCount: 2, qualifiersPerGroup: 2 },
  };

  db.stages['stage-2'] = {
    id: 'stage-2',
    tournamentId: tourId,
    name: 'Playoffs (Phase 2)',
    order: 2,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.PENDING,
  };

  db.groups['group-a'] = {
    id: 'group-a',
    tournamentId: tourId,
    name: 'Group A',
    participants: [],
    standings: [],
    matches: [],
  };

  db.groups['group-b'] = {
    id: 'group-b',
    tournamentId: tourId,
    name: 'Group B',
    participants: [],
    standings: [],
    matches: [],
  };

  // Group A players: Player13 (Rank 1), Player15 (Rank 2), Player1 (Rank 3), Player3 (Rank 4)
  const groupAPlayers = ['Player13', 'Player15', 'Player1', 'Player3'];
  groupAPlayers.forEach((name, idx) => {
    const regId = `reg-${name}`;
    db.groups['group-a'].participants.push({
      registrationId: regId,
      registration: { id: regId, playerProfile: { displayName: name } },
    });
    db.groups['group-a'].standings.push({
      id: `std-${name}`,
      registrationId: regId,
      groupId: 'group-a',
      currentRank: idx + 1,
      points: (4 - idx) * 3,
      registration: { id: regId, playerProfile: { displayName: name } },
    });
  });

  // Group B players: Player7 (Rank 1), Player16 (Rank 2), Player2 (Rank 3), Player4 (Rank 4)
  const groupBPlayers = ['Player7', 'Player16', 'Player2', 'Player4'];
  groupBPlayers.forEach((name, idx) => {
    const regId = `reg-${name}`;
    db.groups['group-b'].participants.push({
      registrationId: regId,
      registration: { id: regId, playerProfile: { displayName: name } },
    });
    db.groups['group-b'].standings.push({
      id: `std-${name}`,
      groupId: 'group-b',
      currentRank: idx + 1,
      points: (4 - idx) * 3,
      registration: { id: regId, playerProfile: { displayName: name } },
    });
  });

  // Bracket containing existing completed group matches
  db.brackets[tourId] = {
    id: 'bracket-main',
    tournamentId: tourId,
    status: 'GENERATED',
    totalRounds: 3,
    matches: [],
  };

  // Add 6 completed group matches for Group A and 6 for Group B
  for (let i = 1; i <= 6; i++) {
    const matchA = {
      id: `match-ga-${i}`,
      bracketId: 'bracket-main',
      groupId: 'group-a',
      round: Math.ceil(i / 2),
      matchNumber: i,
      status: MatchStatus.COMPLETED,
      playerOneScore: 2,
      playerTwoScore: 0,
    };
    db.matches[matchA.id] = matchA;
    db.groups['group-a'].matches.push(matchA);

    const matchB = {
      id: `match-gb-${i}`,
      bracketId: 'bracket-main',
      groupId: 'group-b',
      round: Math.ceil(i / 2),
      matchNumber: i,
      status: MatchStatus.COMPLETED,
      playerOneScore: 2,
      playerTwoScore: 0,
    };
    db.matches[matchB.id] = matchB;
    db.groups['group-b'].matches.push(matchB);
  }

  // Pre-populate with INCORRECT playoff matches from the prior bug:
  // e.g. Player13 vs Player15 (both Group A) and Player7 vs Player16 (both Group B)
  const buggyMatch1 = {
    id: 'playoff-buggy-1',
    bracketId: 'bracket-main',
    groupId: null,
    round: 1,
    matchNumber: 1,
    status: MatchStatus.LIVE,
    playerOneRegistrationId: 'reg-Player13',
    playerTwoRegistrationId: 'reg-Player15',
    playerOneRegistration: { id: 'reg-Player13', playerProfile: { displayName: 'Player13' } },
    playerTwoRegistration: { id: 'reg-Player15', playerProfile: { displayName: 'Player15' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    winnerRegistrationId: null,
    nextMatchId: 'playoff-buggy-3',
    nextMatchSlot: 'PLAYER_ONE',
  };
  const buggyMatch2 = {
    id: 'playoff-buggy-2',
    bracketId: 'bracket-main',
    groupId: null,
    round: 1,
    matchNumber: 2,
    status: MatchStatus.LIVE,
    playerOneRegistrationId: 'reg-Player7',
    playerTwoRegistrationId: 'reg-Player16',
    playerOneRegistration: { id: 'reg-Player7', playerProfile: { displayName: 'Player7' } },
    playerTwoRegistration: { id: 'reg-Player16', playerProfile: { displayName: 'Player16' } },
    playerOneScore: 0,
    playerTwoScore: 0,
    winnerRegistrationId: null,
    nextMatchId: 'playoff-buggy-3',
    nextMatchSlot: 'PLAYER_TWO',
  };
  const buggyMatch3 = {
    id: 'playoff-buggy-3',
    bracketId: 'bracket-main',
    groupId: null,
    round: 2,
    matchNumber: 1,
    status: MatchStatus.PENDING,
    playerOneRegistrationId: null,
    playerTwoRegistrationId: null,
    playerOneScore: 0,
    playerTwoScore: 0,
    winnerRegistrationId: null,
    nextMatchId: null,
    nextMatchSlot: null,
  };
  db.matches[buggyMatch1.id] = buggyMatch1;
  db.matches[buggyMatch2.id] = buggyMatch2;
  db.matches[buggyMatch3.id] = buggyMatch3;

  // Mock Prisma Client
  const mockPrisma: any = {
    tournament: {
      findUnique: async ({ where, include }: any) => {
        const t = db.tournaments[where.id];
        if (!t) return null;
        return {
          ...t,
          organizerProfile: { userId: orgUserId },
          stages: Object.values(db.stages).filter((s: any) => s.tournamentId === where.id),
          ruleSet: db.tournaments[where.id].ruleSet,
          bracket: db.brackets[where.id] ? {
            ...db.brackets[where.id],
            matches: Object.values(db.matches).filter((m: any) => m.bracketId === db.brackets[where.id]?.id),
          } : null,
          groups: Object.values(db.groups).filter((g: any) => g.tournamentId === where.id).map((g: any) => ({
            ...g,
            matches: Object.values(db.matches).filter((m: any) => m.groupId === g.id),
          })),
        };
      },
      findFirst: async ({ where }: any) => {
        const id = where.OR?.[0]?.id || where.id;
        return mockPrisma.tournament.findUnique({ where: { id } });
      },
      update: async ({ where, data }: any) => {
        Object.assign(db.tournaments[where.id], data);
        return db.tournaments[where.id];
      },
    },
    tournamentStage: {
      findFirst: async ({ where }: any) => {
        return Object.values(db.stages).find((s: any) => {
          if (s.tournamentId !== where.tournamentId) return false;
          if (where.order !== undefined && s.order === where.order) return true;
          if (where.format !== undefined && s.format === where.format) return true;
          if (where.OR) {
            return where.OR.some((cond: any) =>
              (cond.format && s.format === cond.format) ||
              (cond.order && s.order === cond.order) ||
              (cond.name?.contains && s.name.toLowerCase().includes(cond.name.contains.toLowerCase()))
            );
          }
          return false;
        }) || null;
      },
      update: async ({ where, data }: any) => {
        const stage = db.stages[where.id];
        if (stage) Object.assign(stage, data);
        return stage;
      },
    },
    bracket: {
      findUnique: async ({ where, include }: any) => {
        let b: any = null;
        if (where.tournamentId) b = db.brackets[where.tournamentId];
        else if (where.id) b = Object.values(db.brackets).find((x: any) => x.id === where.id);
        if (!b) return null;
        if (include?.matches) {
          return {
            ...b,
            matches: Object.values(db.matches).filter((m: any) => m.bracketId === b.id),
          };
        }
        return b;
      },
      update: async ({ where, data }: any) => {
        const b = Object.values(db.brackets).find((x: any) => x.id === where.id) as any;
        if (b) Object.assign(b, data);
        return b;
      },
    },
    bracketMatch: {
      findMany: async ({ where }: any) => {
        return Object.values(db.matches).filter((m: any) => {
          if (where.groupId !== undefined && m.groupId !== where.groupId) return false;
          return true;
        });
      },
      createMany: async ({ data }: any) => {
        for (const item of data) {
          db.matches[item.id] = { ...item };
        }
        return { count: data.length };
      },
      deleteMany: async ({ where }: any) => {
        let count = 0;
        for (const [id, m] of Object.entries(db.matches) as any) {
          if (where.bracketId && m.bracketId !== where.bracketId) continue;
          if (where.groupId === null && m.groupId === null) {
            if (where.status?.not && m.status === where.status.not) continue;
            delete db.matches[id];
            count++;
          }
        }
        return { count };
      },
    },
    roundRobinStanding: {
      findMany: async () => [],
      update: async () => {},
      upsert: async () => {},
    },
    $transaction: async (fn: any) => fn(mockPrisma),
  };

  const validationService = new RoundRobinValidationService(mockPrisma);
  const tieBreakerService = new RoundRobinTieBreakerService();
  const fixtureService = new RoundRobinFixtureService(mockPrisma, validationService);
  const standingsService = new RoundRobinStandingsService(mockPrisma, validationService, tieBreakerService);
  standingsService.recalculateStageStandings = async () => {};

  const bracketsService = new BracketsService(mockPrisma, { invalidateTournament: async () => {} } as any, { get: () => 300 } as any);
  const tournamentsService = new TournamentsService(
    mockPrisma,
    fixtureService,
    standingsService,
    bracketsService,
    { recordLog: async () => {} } as any,
    { trigger: async () => {} } as any,
    { invalidateTournament: async () => {} } as any,
    { get: () => 300 } as any,
  );

  console.log('1. Calling generatePlayoffs to regenerate incorrect playoff matches...');
  const result = await tournamentsService.generatePlayoffs(tourId, orgUserId, true);
  console.log('✓ generatePlayoffs executed successfully.');

  // Check 1: Group matches must be completely preserved
  const groupAMatches = Object.values(db.matches).filter((m: any) => m.groupId === 'group-a');
  const groupBMatches = Object.values(db.matches).filter((m: any) => m.groupId === 'group-b');
  console.log(`✓ Group matches preserved: Group A=${groupAMatches.length}, Group B=${groupBMatches.length}`);
  if (groupAMatches.length !== 6 || groupBMatches.length !== 6) {
    throw new Error('Group stage matches were unexpectedly deleted or altered!');
  }

  // Check 2: Playoff matches must be 3 (2 Semifinals + 1 Final)
  const playoffMatches = Object.values(db.matches).filter((m: any) => !m.groupId);
  console.log(`✓ Playoff matches count: ${playoffMatches.length}`);
  if (playoffMatches.length !== 3) {
    throw new Error(`Expected 3 playoff matches, found ${playoffMatches.length}`);
  }

  // Check 3: Check Semifinal 1 and Semifinal 2 pairings
  const semi1 = playoffMatches.find((m: any) => m.round === 1 && m.matchNumber === 1);
  const semi2 = playoffMatches.find((m: any) => m.round === 1 && m.matchNumber === 2);
  const finalMatch = playoffMatches.find((m: any) => m.round === 2 && m.matchNumber === 1);

  if (!semi1 || !semi2 || !finalMatch) {
    throw new Error('Playoff round 1 or final match not found in database');
  }

  const p1Semi1 = semi1.playerOneRegistrationId;
  const p2Semi1 = semi1.playerTwoRegistrationId;
  const p1Semi2 = semi2.playerOneRegistrationId;
  const p2Semi2 = semi2.playerTwoRegistrationId;

  console.log(`  Semifinal 1: ${p1Semi1} vs ${p2Semi1}`);
  console.log(`  Semifinal 2: ${p1Semi2} vs ${p2Semi2}`);

  // Expected:
  // Semifinal 1: Group A Rank 1 (Player13) vs Group B Rank 2 (Player16)
  // Semifinal 2: Group B Rank 1 (Player7) vs Group A Rank 2 (Player15)
  const semi1Expected = (p1Semi1 === 'reg-Player13' && p2Semi1 === 'reg-Player16') || (p1Semi1 === 'reg-Player16' && p2Semi1 === 'reg-Player13');
  const semi2Expected = (p1Semi2 === 'reg-Player7' && p2Semi2 === 'reg-Player15') || (p1Semi2 === 'reg-Player15' && p2Semi2 === 'reg-Player7');

  if (!semi1Expected) {
    throw new Error(`Semifinal 1 must pair Player13 vs Player16! Got ${p1Semi1} vs ${p2Semi1}`);
  }
  if (!semi2Expected) {
    throw new Error(`Semifinal 2 must pair Player7 vs Player15! Got ${p1Semi2} vs ${p2Semi2}`);
  }
  console.log('✓ Semifinal pairings verified: Player13 vs Player16 and Player7 vs Player15!');

  // Check 4: Winner progression links to final
  if (semi1.nextMatchId !== finalMatch.id || semi2.nextMatchId !== finalMatch.id) {
    throw new Error('Semifinal winners are not linked to the final match!');
  }
  console.log('✓ Winner progression verified: both semifinals correctly feed into the Final.');

  // Check 5: Frontend propagation with propagateGroupStageToPlayoffs
  console.log('2. Testing frontend propagateGroupStageToPlayoffs...');
  const frontendParticipants = [
    { id: 'p13', name: 'Player13', registrationApproved: true },
    { id: 'p15', name: 'Player15', registrationApproved: true },
    { id: 'p7', name: 'Player7', registrationApproved: true },
    { id: 'p16', name: 'Player16', registrationApproved: true },
  ];

  const groupAFrontend = {
    id: 'group-1',
    name: 'Group A',
    participantIds: ['p13', 'p15'],
    rounds: [
      {
        roundNumber: 1,
        name: 'Group A - Round 1',
        matches: [
          {
            id: 'm-ga-1',
            roundNumber: 1,
            matchIndex: 0,
            roundName: 'Group A - Round 1',
            playerAId: 'p13',
            playerAName: 'Player13',
            playerBId: 'p15',
            playerBName: 'Player15',
            scoreA: 2,
            scoreB: 0,
            status: FrontendMatchStatus.COMPLETED,
            winnerId: 'p13',
          },
        ],
      },
    ],
  };

  const groupBFrontend = {
    id: 'group-2',
    name: 'Group B',
    participantIds: ['p7', 'p16'],
    rounds: [
      {
        roundNumber: 1,
        name: 'Group B - Round 1',
        matches: [
          {
            id: 'm-gb-1',
            roundNumber: 1,
            matchIndex: 0,
            roundName: 'Group B - Round 1',
            playerAId: 'p7',
            playerAName: 'Player7',
            playerBId: 'p16',
            playerBName: 'Player16',
            scoreA: 2,
            scoreB: 0,
            status: FrontendMatchStatus.COMPLETED,
            winnerId: 'p7',
          },
        ],
      },
    ],
  };

  // Playoff rounds with incorrect pairings or generic seeds
  const playoffRoundsFrontend = [
    {
      roundNumber: 1,
      name: 'Playoffs Semifinals',
      matches: [
        {
          id: 'playoff-r1-m1',
          roundNumber: 1,
          roundName: 'Playoffs Semifinals',
          matchIndex: 0,
          status: FrontendMatchStatus.LIVE,
          playerAId: 'p13', // Buggy: was paired with p15
          playerAName: 'Player13',
          playerBId: 'p15',
          playerBName: 'Player15',
          placeholderA: 'Seed #1',
          placeholderB: 'Seed #4',
        },
        {
          id: 'playoff-r1-m2',
          roundNumber: 1,
          roundName: 'Playoffs Semifinals',
          matchIndex: 1,
          status: FrontendMatchStatus.LIVE,
          playerAId: 'p7', // Buggy: was paired with p16
          playerAName: 'Player7',
          playerBId: 'p16',
          playerBName: 'Player16',
          placeholderA: 'Seed #2',
          placeholderB: 'Seed #3',
        },
      ],
    },
    {
      roundNumber: 2,
      name: 'Playoffs Final',
      matches: [
        {
          id: 'playoff-r2-m1',
          roundNumber: 2,
          roundName: 'Playoffs Final',
          matchIndex: 0,
          status: FrontendMatchStatus.LOCKED,
          placeholderA: 'Winner of Semifinal 1',
          placeholderB: 'Winner of Semifinal 2',
        },
      ],
    },
  ];

  const tournamentFrontend = {
    id: 't-fe-1',
    format: FrontendTournamentFormat.GROUP_STAGE_PLAYOFFS,
    participants: frontendParticipants,
    groups: [groupAFrontend, groupBFrontend],
    playoffRounds: playoffRoundsFrontend,
  } as any;

  const success = propagateGroupStageToPlayoffs(
    [groupAFrontend, groupBFrontend],
    playoffRoundsFrontend,
    frontendParticipants,
    tournamentFrontend
  );

  if (!success) {
    throw new Error('propagateGroupStageToPlayoffs returned false!');
  }

  const feSemi1 = playoffRoundsFrontend[0].matches[0];
  const feSemi2 = playoffRoundsFrontend[0].matches[1];

  console.log(`  Frontend Semifinal 1: ${feSemi1.playerAName} vs ${feSemi1.playerBName}`);
  console.log(`  Frontend Semifinal 2: ${feSemi2.playerAName} vs ${feSemi2.playerBName}`);

  if (feSemi1.playerAId !== 'p13' || feSemi1.playerBId !== 'p16') {
    throw new Error(`Frontend Semifinal 1 expected Player13 vs Player16, got ${feSemi1.playerAName} vs ${feSemi1.playerBName}`);
  }
  if (feSemi2.playerAId !== 'p7' || feSemi2.playerBId !== 'p15') {
    throw new Error(`Frontend Semifinal 2 expected Player7 vs Player15, got ${feSemi2.playerAName} vs ${feSemi2.playerBName}`);
  }

  console.log('✓ Frontend cross-group propagation verified: Player13 vs Player16 and Player7 vs Player15!');
  console.log('========================================================================');
  console.log('ALL CROSS-GROUP SEEDING VERIFICATIONS COMPLETED SUCCESSFULLY!');
  console.log('========================================================================');
}

runVerification().catch(err => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
