import { TournamentsService } from '../Bracketchamp-Backend-main/src/modules/tournaments/tournaments.service';
import { BracketsService } from '../Bracketchamp-Backend-main/src/modules/brackets/brackets.service';
import { RoundRobinFixtureService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-fixture.service';
import { RoundRobinStandingsService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-standings.service';
import { RoundRobinValidationService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-validation.service';
import { RoundRobinTieBreakerService } from '../Bracketchamp-Backend-main/src/modules/round-robin/round-robin-tiebreaker.service';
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

const ByePlacement = { BOTTOM_SEED: 'BOTTOM_SEED', TOP_SEED: 'TOP_SEED', RANDOM: 'RANDOM' } as const;
import { normalizeTournamentDto } from '../src/services/api/tournament.service';

async function main() {
  console.log('=== VERIFYING GROUP STAGE + PLAYOFFS PROGRESSION ===');

  const tourId = 'test-multi-stage-01';
  const orgUserId = 'user-organizer-01';
  const orgProfileId = 'org-profile-01';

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
    name: 'Multi-Stage Championship Test',
    format: TournamentFormat.MULTI_STAGE,
    status: TournamentStatus.LIVE,
    organizerProfileId: orgProfileId,
    organizerProfile: { id: orgProfileId, userId: orgUserId },
  };

  db.ruleSets[tourId] = {
    id: `rs-${tourId}`,
    tournamentId: tourId,
    matchFormat: 'BO3',
    groupCount: 2,
    qualifiersPerGroup: 2,
    playoffFormat: TournamentFormat.SINGLE_ELIMINATION,
    byePlacement: ByePlacement.BOTTOM_SEED,
  };

  db.stages['stage-1'] = {
    id: 'stage-1',
    tournamentId: tourId,
    name: 'Group Stage (Phase 1)',
    order: 1,
    format: TournamentFormat.GROUP_STAGE_PLAYOFFS,
    status: TournamentStatus.LIVE,
  };

  db.stages['stage-2'] = {
    id: 'stage-2',
    tournamentId: tourId,
    name: 'Playoffs (Phase 2)',
    order: 2,
    format: TournamentFormat.SINGLE_ELIMINATION,
    status: TournamentStatus.PENDING,
  };

  // Group A and Group B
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

  // Group A players: Alice (rank 1), Alex (rank 2), Aaron (rank 3), Adam (rank 4)
  const groupAPlayers = ['Alice', 'Alex', 'Aaron', 'Adam'];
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

  // Group B players: Bob (rank 1), Ben (rank 2), Brian (rank 3), Blake (rank 4)
  const groupBPlayers = ['Bob', 'Ben', 'Brian', 'Blake'];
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

  // Existing bracket created during initial group stage setup
  db.brackets[tourId] = {
    id: 'bracket-01',
    tournamentId: tourId,
    status: 'GENERATED',
    totalRounds: 3,
    matches: [],
  };

  // Add completed group stage matches linked to bracket-01
  for (let i = 1; i <= 6; i++) {
    const matchA = {
      id: `match-ga-${i}`,
      bracketId: 'bracket-01',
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
      bracketId: 'bracket-01',
      groupId: 'group-b',
      round: Math.ceil(i / 2),
      matchNumber: i,
      status: MatchStatus.COMPLETED,
      playerOneScore: 2,
      playerTwoScore: 1,
    };
    db.matches[matchB.id] = matchB;
    db.groups['group-b'].matches.push(matchB);
  }

  // Mock Prisma client
  const mockPrisma: any = {
    tournament: {
      findUnique: async ({ where }: any) => {
        const t = db.tournaments[where.id];
        if (!t) return null;
        return {
          ...t,
          ruleSet: db.ruleSets[where.id],
          stages: Object.values(db.stages).filter((s: any) => s.tournamentId === where.id),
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
      create: async ({ data }: any) => {
        const b = { id: `bracket-${Date.now()}`, ...data };
        db.brackets[data.tournamentId] = b;
        return b;
      },
    },
    bracketMatch: {
      findMany: async ({ where }: any) => {
        return Object.values(db.matches).filter((m: any) => {
          if (where.bracketId && m.bracketId !== where.bracketId) return false;
          if (where.groupId === null && m.groupId !== null && m.groupId !== undefined) return false;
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

  console.log('1. Testing generatePlayoffs on MULTI_STAGE tournament with 2 pools...');
  const result = await tournamentsService.generatePlayoffs(tourId, orgUserId);
  console.log('✓ generatePlayoffs completed successfully!');
  console.log('  Qualifiers count:', result.totalQualifiers);
  console.log('  Qualifiers:', result.qualifiers.map((q: any) => `${q.seed}. ${q.playerName}`).join(', '));

  // Verify qualifiers
  if (result.totalQualifiers !== 4) {
    throw new Error(`Expected 4 qualifiers (2 from Group A, 2 from Group B), got ${result.totalQualifiers}`);
  }

  // Cross group seeding check: Seed 1: Alice (Group A #1), Seed 2: Bob (Group B #1), Seed 3: Alex (Group A #2), Seed 4: Ben (Group B #2)
  const qualifierNames = result.qualifiers.map((q: any) => q.playerName);
  console.log('  Seeded Qualifiers order:', qualifierNames);
  if (qualifierNames[0] !== 'Alice' || qualifierNames[1] !== 'Bob') {
    throw new Error(`Expected top qualifiers to be Alice and Bob, got ${qualifierNames[0]} and ${qualifierNames[1]}`);
  }

  // Verify group matches were preserved
  const groupAMatches = Object.values(db.matches).filter((m: any) => m.groupId === 'group-a');
  const groupBMatches = Object.values(db.matches).filter((m: any) => m.groupId === 'group-b');
  console.log(`✓ Preserved group matches: Group A has ${groupAMatches.length}, Group B has ${groupBMatches.length}`);
  if (groupAMatches.length !== 6 || groupBMatches.length !== 6) {
    throw new Error('Group matches were deleted or corrupted!');
  }

  // Verify playoff matches were created
  const playoffMatches = Object.values(db.matches).filter((m: any) => !m.groupId);
  console.log(`✓ Playoff matches generated: ${playoffMatches.length}`);
  // For 4 qualifiers, Single Elimination produces 3 matches (2 Semis + 1 Final)
  if (playoffMatches.length !== 3) {
    throw new Error(`Expected 3 playoff matches, got ${playoffMatches.length}`);
  }

  // Check stage status
  if (db.stages['stage-1'].status !== TournamentStatus.COMPLETED) {
    throw new Error(`Stage 1 status should be COMPLETED, got ${db.stages['stage-1'].status}`);
  }
  if (db.stages['stage-2'].status !== TournamentStatus.LIVE) {
    throw new Error(`Stage 2 status should be LIVE, got ${db.stages['stage-2'].status}`);
  }
  console.log('✓ Stage statuses: Phase 1 is COMPLETED, Phase 2 is LIVE');

  // Verify idempotency on repeated clicks
  console.log('2. Testing idempotency: Repeated generatePlayoffs call without forceRegenerate...');
  let conflictCaught = false;
  try {
    await tournamentsService.generatePlayoffs(tourId, orgUserId, false);
  } catch (err: any) {
    if (err.message.includes('already been generated')) {
      conflictCaught = true;
      console.log('✓ Successfully prevented duplicate playoff bracket generation on repeated clicks!');
    }
  }
  if (!conflictCaught) {
    throw new Error('Failed to prevent duplicate playoff bracket generation on repeated clicks');
  }

  // 3. Test Frontend Normalization
  console.log('3. Testing frontend normalizeTournamentDto with backend tournament payload...');
  const refreshedTournamentRaw = await mockPrisma.tournament.findUnique({ where: { id: tourId } });
  const normalized = normalizeTournamentDto(refreshedTournamentRaw);

  console.log('  Normalized playoffRounds count:', normalized.playoffRounds?.length);
  if (!normalized.playoffRounds || normalized.playoffRounds.length === 0) {
    throw new Error('Frontend normalized tournament did not receive playoffRounds!');
  }

  // Check if playoff matches are populated
  const isPlayoffPopulated = normalized.playoffRounds.length > 0 &&
    Boolean(normalized.playoffRounds[0]?.matches?.some(m => m.playerAId || m.playerBId));
  console.log('  isPlayoffPopulated:', isPlayoffPopulated);
  if (!isPlayoffPopulated) {
    throw new Error('Playoff matches are not populated with players; Playoff Phase would remain locked!');
  }
  console.log('✓ Frontend Playoff Phase is successfully unlocked with seeded participants!');

  // Check stages normalization
  console.log('  Normalized Stages:', normalized.stages?.map(s => `${s.name} (${s.status})`));
  if (normalized.stages?.[1].status !== 'Live' && (normalized.stages?.[1].status as any) !== TournamentStatus.LIVE) {
    throw new Error(`Stage 2 should be Live, got ${normalized.stages?.[1].status}`);
  }
  if (!normalized.stages?.[1].rounds || normalized.stages[1].rounds.length === 0) {
    throw new Error('Stage 2 rounds were not populated with playoff rounds!');
  }
  console.log('✓ Phase 2 stage rounds and status are normalized and persisted correctly!');

  console.log('\n======================================================');
  console.log('ALL GROUP STAGE + PLAYOFFS PROGRESSION CHECKS PASSED!');
  console.log('======================================================');
}

main().catch(err => {
  console.error('VERIFICATION ERROR:', err);
  process.exit(1);
});
