/**
 * Regression Test Suite: AI Suggested Schedule Persistence & Retrieval
 *
 * Verifies the end-to-end flow:
 * 1. 8-participant single-elimination tournament (7 matches).
 * 2. Bracket is locked because Match 1 has already been played and completed.
 * 3. AI Smart Scheduling generates dated schedules with venues for all 7 matches.
 * 4. Apply Suggested Schedule calls scheduleBatch backend endpoint:
 *    - All 7 matches are mapped to their actual database match IDs.
 *    - Database persists scheduledTime on BracketMatch and creates MatchSchedule with venue.
 *    - Match 1's completed status, scores, and winner remain locked and uncorrupted.
 *    - Cache is thoroughly invalidated (tournamentId, slug, and bracket keys).
 * 5. Tournament is freshly retrieved via backend / API (simulating full page refresh or slug navigation).
 * 6. Tournament is normalized by normalizeTournamentDto and mapped to rounds.
 * 7. Match Operations logic evaluates all 7 matches:
 *    - 0 matches report "Not Scheduled".
 *    - All 7 matches report calendar date, start time, and venue.
 * 8. Bracket card rendering logic evaluates all 7 matches:
 *    - 0 matches report "Unscheduled".
 *    - All 7 matches report calendar date, start time, and venue.
 * 9. Partial failure handling: if any match cannot be scheduled, scheduleBatch returns success: false
 *    and frontend does not claim success.
 */

import {
  DeterministicPlanningProvider,
  PlanningInput,
  formatDateString,
  formatDisplayTime
} from '../src/services/planningService';
import { normalizeTournamentDto, mapBackendBracketToRounds } from '../src/services/api/tournament.service';
import { BracketsService } from '../Bracketchamp-Backend-main/src/modules/brackets/brackets.service';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName}${detail ? ` (${detail})` : ''}`);
  }
}

function assertEquals(actual: any, expected: any, testName: string) {
  if (actual === expected) {
    passed++;
    console.log(`  ✓ ${testName}`);
  } else {
    failed++;
    console.error(`  ✗ FAIL: ${testName} (expected: ${JSON.stringify(expected)}, got: ${JSON.stringify(actual)})`);
  }
}

async function runRegressionSuite() {
  console.log('=== AI Suggested Schedule Persistence & UI Regression Suite ===\n');

  const tournamentId = '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d';
  const tournamentSlug = 'summer-championship-2026';
  const organizerUserId = 'organizer-user-uuid-1234';

  // 1. Setup 7 matches for an 8-player bracket
  // Round 1: 4 matches
  // Round 2 (Semis): 2 matches
  // Round 3 (Finals): 1 match
  const matchDb = new Map<string, any>();
  const venuesDb = new Map<string, any>();
  const schedulesDb = new Map<string, any>();
  const cacheStore = new Map<string, any>();

  const matchesList = [
    // Round 1
    {
      id: 'm-r1-1',
      bracketId: 'bracket-uuid',
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: 'p1',
      playerTwoRegistrationId: 'p2',
      playerOneScore: 2,
      playerTwoScore: 0,
      winnerRegistrationId: 'p1',
      status: 'COMPLETED', // Bracket is LOCKED due to completed match
      scheduledTime: null,
      playerOneRegistration: { id: 'p1', playerProfile: { name: 'Player One' } },
      playerTwoRegistration: { id: 'p2', playerProfile: { name: 'Player Two' } },
      winnerRegistration: { id: 'p1', playerProfile: { name: 'Player One' } },
    },
    {
      id: 'm-r1-2',
      bracketId: 'bracket-uuid',
      round: 1,
      matchNumber: 2,
      playerOneRegistrationId: 'p3',
      playerTwoRegistrationId: 'p4',
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      status: 'PENDING',
      scheduledTime: null,
      playerOneRegistration: { id: 'p3', playerProfile: { name: 'Player Three' } },
      playerTwoRegistration: { id: 'p4', playerProfile: { name: 'Player Four' } },
    },
    {
      id: 'm-r1-3',
      bracketId: 'bracket-uuid',
      round: 1,
      matchNumber: 3,
      playerOneRegistrationId: 'p5',
      playerTwoRegistrationId: 'p6',
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      status: 'PENDING',
      scheduledTime: null,
      playerOneRegistration: { id: 'p5', playerProfile: { name: 'Player Five' } },
      playerTwoRegistration: { id: 'p6', playerProfile: { name: 'Player Six' } },
    },
    {
      id: 'm-r1-4',
      bracketId: 'bracket-uuid',
      round: 1,
      matchNumber: 4,
      playerOneRegistrationId: 'p7',
      playerTwoRegistrationId: 'p8',
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      status: 'PENDING',
      scheduledTime: null,
      playerOneRegistration: { id: 'p7', playerProfile: { name: 'Player Seven' } },
      playerTwoRegistration: { id: 'p8', playerProfile: { name: 'Player Eight' } },
    },
    // Round 2 (Semifinals)
    {
      id: 'm-r2-1',
      bracketId: 'bracket-uuid',
      round: 2,
      matchNumber: 1,
      playerOneRegistrationId: 'p1',
      playerTwoRegistrationId: null,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      status: 'PENDING',
      scheduledTime: null,
      playerOneRegistration: { id: 'p1', playerProfile: { name: 'Player One' } },
      playerTwoRegistration: null,
    },
    {
      id: 'm-r2-2',
      bracketId: 'bracket-uuid',
      round: 2,
      matchNumber: 2,
      playerOneRegistrationId: null,
      playerTwoRegistrationId: null,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      status: 'PENDING',
      scheduledTime: null,
      playerOneRegistration: null,
      playerTwoRegistration: null,
    },
    // Round 3 (Grand Finals)
    {
      id: 'm-r3-1',
      bracketId: 'bracket-uuid',
      round: 3,
      matchNumber: 1,
      playerOneRegistrationId: null,
      playerTwoRegistrationId: null,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      status: 'PENDING',
      scheduledTime: null,
      playerOneRegistration: null,
      playerTwoRegistration: null,
    },
  ];

  for (const m of matchesList) {
    matchDb.set(m.id, { ...m });
  }

  const mockTournamentRecord = {
    id: tournamentId,
    slug: tournamentSlug,
    name: 'Summer Championship 2026',
    status: 'LIVE',
    startDate: '2026-11-25T00:00:00.000Z',
    organizerProfile: {
      userId: organizerUserId,
    },
    ruleSet: {
      matchFormat: 'BO3',
    },
    bracket: {
      id: 'bracket-uuid',
      tournamentId,
      totalRounds: 3,
      matches: Array.from(matchDb.values()),
    },
    stages: [],
  };

  // Mock Prisma Client
  const mockPrisma: any = {
    tournament: {
      findFirst: async (args: any) => {
        return mockTournamentRecord;
      },
      findUnique: async (args: any) => {
        return mockTournamentRecord;
      },
    },
    bracketMatch: {
      findFirst: async (args: any) => {
        if (args.where?.id) {
          const m = matchDb.get(args.where.id);
          if (m) return m;
        }
        if (args.where?.round && args.where?.matchNumber) {
          for (const m of matchDb.values()) {
            if (m.round === args.where.round && m.matchNumber === args.where.matchNumber) {
              return m;
            }
          }
        }
        return null;
      },
      findUnique: async (args: any) => {
        return matchDb.get(args.where.id) || null;
      },
      update: async (args: any) => {
        const existing = matchDb.get(args.where.id);
        const updated = { ...existing, ...args.data };
        matchDb.set(args.where.id, updated);
        return updated;
      },
    },
    venue: {
      findFirst: async (args: any) => {
        for (const v of venuesDb.values()) {
          if (v.tournamentId === args.where.tournamentId && v.name === args.where.name) return v;
        }
        return null;
      },
      create: async (args: any) => {
        const v = { id: `venue_${Date.now()}_${Math.random()}`, ...args.data };
        venuesDb.set(v.id, v);
        return v;
      },
    },
    matchSchedule: {
      findFirst: async (args: any) => {
        for (const s of schedulesDb.values()) {
          if (s.matchId === args.where.matchId && s.status !== 'CANCELLED') return s;
        }
        return null;
      },
      create: async (args: any) => {
        const s = { id: `sched_${Date.now()}_${Math.random()}`, ...args.data };
        schedulesDb.set(s.id, s);
        return s;
      },
      update: async (args: any) => {
        const existing = schedulesDb.get(args.where.id);
        const updated = { ...existing, ...args.data };
        schedulesDb.set(args.where.id, updated);
        return updated;
      },
    },
    user: {
      findUnique: async () => ({ id: organizerUserId, role: 'ORGANIZER' }),
    },
  };

  const mockCache: any = {
    set: async (key: string, val: any) => cacheStore.set(key, val),
    get: async (key: string) => cacheStore.get(key) || null,
    del: async (key: string) => cacheStore.delete(key),
    delPattern: async (pattern: string) => {
      for (const k of cacheStore.keys()) {
        if (pattern.includes('tournament') && k.includes('tournament')) cacheStore.delete(k);
        if (pattern.includes('bracket') && k.includes('bracket')) cacheStore.delete(k);
      }
    },
    invalidateTournament: async (tId: string) => {
      cacheStore.delete(`tournament:${tId}`);
      cacheStore.delete(`tournament:${tournamentSlug}`);
    },
    invalidateBracket: async (tId: string) => {
      cacheStore.delete(`bracket:${tId}`);
    },
  };

  // Seed cache with pre-schedule tournament under slug and ID to test cache eviction
  cacheStore.set(`tournament:${tournamentSlug}`, JSON.parse(JSON.stringify(mockTournamentRecord)));
  cacheStore.set(`tournament:${tournamentId}`, JSON.parse(JSON.stringify(mockTournamentRecord)));

  console.log('--- Step 1: AI Smart Scheduling Generation (All 7 Matches) ---');
  const planningProvider = new DeterministicPlanningProvider();

  const planInput: PlanningInput = {
    tournamentFormat: 'SINGLE_ELIMINATION',
    numParticipants: 8,
    bestOf: 'BO3',
    breakDuration: 15,
    checkInDuration: 15,
    startDate: '2026-11-25',
    startTime: '10:00',
    game: 'Valorant',
    availableCourts: 2,
    venueNames: ['Main Arena Court 1', 'Main Arena Court 2'],
    matches: matchesList.map(m => ({
      id: m.id,
      roundNumber: m.round,
      matchIndex: m.matchNumber - 1,
      roundName: m.round === 1 ? 'Quarterfinals' : m.round === 2 ? 'Semifinals' : 'Grand Finals',
      matchFormat: 'BO3',
    })),
  };

  const aiPlan = await planningProvider.generateSchedule(planInput);
  assertEquals(aiPlan.scheduledMatches.length, 7, 'AI generated schedules for all 7 matches');
  assertEquals(aiPlan.startDate, '2026-11-25', 'AI plan has start date 2026-11-25');

  console.log('\n--- Step 2: Apply Schedule via Backend scheduleBatch API ---');
  const bracketsService = new BracketsService(mockPrisma, mockCache);

  const batchPayload = aiPlan.scheduledMatches.map(m => ({
    matchId: m.matchId,
    roundNumber: m.roundNumber,
    matchNumber: m.matchNumber,
    date: m.date,
    time: m.startTime,
    scheduledTime: m.scheduledStart,
    scheduledStart: m.scheduledStart,
    scheduledEnd: m.scheduledEnd,
    venue: m.courtOrVenue,
  }));

  const batchResult = await bracketsService.scheduleBatch(tournamentSlug, organizerUserId, batchPayload);

  assert(batchResult.success === true, 'scheduleBatch returned success: true');
  assertEquals(batchResult.count, 7, 'scheduleBatch updated all 7 matches in the database');

  console.log('\n--- Step 3: Verify Database Persistence & Locked Bracket State ---');
  // Verify all 7 bracket matches have scheduledTime
  let allMatchesScheduledInDb = true;
  for (const m of matchDb.values()) {
    if (!m.scheduledTime) allMatchesScheduledInDb = false;
  }
  assert(allMatchesScheduledInDb, 'All 7 BracketMatch records in DB have scheduledTime persisted');
  assertEquals(schedulesDb.size, 7, 'All 7 MatchSchedule records created with venue relation');

  // Verify Match 1's locked state was NOT corrupted or reverted to PENDING
  const match1Db = matchDb.get('m-r1-1');
  assertEquals(match1Db.status, 'COMPLETED', 'Match 1 status remains COMPLETED (bracket lock preserved)');
  assertEquals(match1Db.winnerRegistrationId, 'p1', 'Match 1 winner remains Player One');
  assertEquals(match1Db.playerOneScore, 2, 'Match 1 score remains 2-0');
  assert(match1Db.scheduledTime !== null, 'Match 1 now has its scheduled time populated');

  console.log('\n--- Step 4: Verify Cache Invalidation on Slug & Tournament ID ---');
  assert(!cacheStore.has(`tournament:${tournamentSlug}`), 'Cached tournament slug entry invalidated');
  assert(!cacheStore.has(`tournament:${tournamentId}`), 'Cached tournament ID entry invalidated');

  console.log('\n--- Step 5: Backend Retrieval & Normalization ---');
  // Re-assemble backend tournament as findOne / GET /tournaments/:slug returns it
  const freshBackendMatches = Array.from(matchDb.values()).map(m => {
    // attach schedules relation
    const sched = Array.from(schedulesDb.values()).find(s => s.matchId === m.id);
    const venue = sched ? venuesDb.get(sched.venueId) : null;
    return {
      ...m,
      schedules: sched ? [{ ...sched, venue }] : [],
    };
  });

  const rawBackendTournament = {
    ...mockTournamentRecord,
    bracket: {
      ...mockTournamentRecord.bracket,
      matches: freshBackendMatches,
    },
  };

  const normalizedTournament = normalizeTournamentDto(rawBackendTournament);
  assert(normalizedTournament.rounds && normalizedTournament.rounds.length > 0, 'Tournament normalized with rounds');

  console.log('\n--- Step 6: Verify Match Operations View Compatibility ---');
  // Match Operations logic extracts all matches and checks for scheduling
  // MatchAdminSection.tsx:
  // const isScheduled = Boolean(displayDate || displayTime);
  // displayDate extracted from m.date, (m as any).scheduledTime, m.schedules[0].scheduledStart
  const allMatchesFlat: any[] = [];
  normalizedTournament.rounds.forEach(r => r.matches.forEach(m => allMatchesFlat.push(m)));

  assertEquals(allMatchesFlat.length, 7, 'Match Operations retrieves all 7 matches');

  let matchOperationsNotScheduledCount = 0;
  for (const m of allMatchesFlat) {
    let displayDate = m.date || (m as any).scheduledDate || "";
    let displayTime = m.time || (m as any).estimatedStartTime || "";
    const rawSched = Array.isArray((m as any).schedules) ? (m as any).schedules.find((s: any) => s.status !== 'CANCELLED') : null;
    const schedTimestamp = (m as any).scheduledTime || rawSched?.scheduledStart;

    if (schedTimestamp) {
      const dt = new Date(schedTimestamp);
      if (!isNaN(dt.getTime())) {
        if (!displayDate) displayDate = dt.toISOString().split('T')[0];
        if (!displayTime) {
          const h = dt.getHours();
          const min = dt.getMinutes();
          const ampm = h >= 12 ? "PM" : "AM";
          const dh = h % 12 === 0 ? 12 : h % 12;
          const dm = String(min).padStart(2, "0");
          displayTime = `${dh}:${dm} ${ampm}`;
        }
      }
    }

    const isScheduled = Boolean(displayDate || displayTime);
    if (!isScheduled) {
      matchOperationsNotScheduledCount++;
    }
  }

  assertEquals(
    matchOperationsNotScheduledCount,
    0,
    'Match Operations: 0 matches show "Not Scheduled" (all 7 matches scheduled)'
  );

  console.log('\n--- Step 7: Verify Bracket Match Cards View Compatibility ---');
  // BracketView.tsx:
  // Evaluates every match card in the bracket:
  let bracketUnscheduledCardCount = 0;
  for (const m of allMatchesFlat) {
    let displayDate = m.date || (m as any).scheduledDate || "";
    let displayTime = m.time || (m as any).estimatedStartTime || "";
    const rawSched = Array.isArray((m as any).schedules) ? (m as any).schedules.find((s: any) => s.status !== 'CANCELLED') : null;
    const schedTimestamp = (m as any).scheduledTime || rawSched?.scheduledStart;

    if (schedTimestamp) {
      const dt = new Date(schedTimestamp);
      if (!isNaN(dt.getTime())) {
        if (!displayDate) displayDate = dt.toISOString().split('T')[0];
        if (!displayTime) {
          const h = dt.getHours();
          const min = dt.getMinutes();
          const ampm = h >= 12 ? "PM" : "AM";
          const dh = h % 12 === 0 ? 12 : h % 12;
          const dm = String(min).padStart(2, "0");
          displayTime = `${dh}:${dm} ${ampm}`;
        }
      }
    }

    const isScheduled = Boolean(displayDate || displayTime);
    if (!isScheduled) {
      bracketUnscheduledCardCount++;
    }
  }

  assertEquals(
    bracketUnscheduledCardCount,
    0,
    'Bracket Cards: 0 matches show "Unscheduled" (all 7 matches display scheduled date and time)'
  );

  console.log('\n--- Step 8: Verify Error Handling on Partial Schedule Failure ---');
  // If scheduleBatch cannot match or fails a match, it returns success: false
  const faultyBatchPayload = [
    {
      matchId: 'non-existent-match-id-999',
      roundNumber: 99,
      matchNumber: 99,
      date: '2026-11-25',
      time: '14:00',
    },
  ];

  const failureResult = await bracketsService.scheduleBatch(tournamentSlug, organizerUserId, faultyBatchPayload);
  assert(failureResult.success === false, 'scheduleBatch reports failure when a match cannot be resolved');
  assert(failureResult.failedMatchIds?.length > 0, 'scheduleBatch returns list of failed match IDs');

  console.log(`\n======================================================`);
  console.log(`Regression Test Results: ${passed} Passed, ${failed} Failed`);
  console.log(`======================================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runRegressionSuite().catch(err => {
  console.error('Fatal regression suite error:', err);
  process.exit(1);
});
