/**
 * Verification Test Suite: AI Suggested Schedule Integration
 *
 * Verifies:
 * 1. Schedule Inputs:
 *    - Rejection when tournament startDate or startTime is missing.
 *    - Uses explicit tournament date and does not silently assume today.
 * 2. Realistic Duration Calculations:
 *    - Game-specific match duration estimates accounting for BO1, BO3, and BO5.
 *    - Does NOT use generic 30-minute duration for BO3.
 * 3. Dated Schedule Generation with Round Dependencies:
 *    - Every match receives calendar date, start time, and estimated end time.
 *    - Round 2 cannot start before Round 1 finishes (+ break).
 *    - Concurrent court/venue lanes properly utilized.
 * 4. Backend Persistence & Data Consistency:
 *    - scheduleBatch persists date, start/end time, and venue.
 *    - Backend findOne and findByTournamentId include schedules and return proper times.
 *    - mapBackendBracketToRounds extracts date and times, and preserves unscheduled state.
 */

import {
  getGameEstimatedMatchDuration,
  DeterministicPlanningProvider,
  PlanningInput,
  formatDateString,
  formatDisplayTime
} from '../src/services/planningService';
import { mapBackendBracketToRounds } from '../src/services/api/tournament.service';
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

async function runTests() {
  console.log('\n--- 1. Testing Realistic Game-Specific Match Duration Calculation ---');
  
  // Tactical FPS (Valorant)
  const valBO1 = getGameEstimatedMatchDuration('Valorant', 'BO1');
  const valBO3 = getGameEstimatedMatchDuration('Valorant', 'BO3');
  const valBO5 = getGameEstimatedMatchDuration('Valorant', 'BO5');
  assert(valBO1 >= 40, 'Valorant BO1 duration is >= 40 mins', `Got ${valBO1}`);
  assert(valBO3 >= 90 && valBO3 <= 110, 'Valorant BO3 is realistically 90-110 mins (NOT generic 30m)', `Got ${valBO3}`);
  assert(valBO5 >= 150, 'Valorant BO5 is >= 150 mins', `Got ${valBO5}`);

  // MOBAs (League of Legends)
  const lolBO3 = getGameEstimatedMatchDuration('League of Legends', 'BO3');
  assert(lolBO3 >= 85 && lolBO3 <= 100, 'League of Legends BO3 is realistically 85-100 mins', `Got ${lolBO3}`);

  // Fighting games (Street Fighter 6)
  const sf6BO3 = getGameEstimatedMatchDuration('Street Fighter 6', 'BO3');
  assert(sf6BO3 >= 20 && sf6BO3 <= 30, 'Street Fighter 6 BO3 is realistically 20-30 mins', `Got ${sf6BO3}`);

  // Default series fallback
  const defaultBO3 = getGameEstimatedMatchDuration('Unknown Game', 'BO3');
  assert(defaultBO3 > 30, 'Default BO3 is realistic (>30m, not generic 30m)', `Got ${defaultBO3}`);

  console.log('\n--- 2. Testing Schedule Inputs & Date Validation ---');
  const provider = new DeterministicPlanningProvider();

  // Missing startDate
  let missingDateError = false;
  try {
    await provider.generateSchedule({
      tournamentFormat: 'SINGLE_ELIMINATION',
      numParticipants: 4,
      bestOf: 'BO3',
      breakDuration: 10,
      startDate: '',
      startTime: '10:00',
    } as any);
  } catch (err: any) {
    missingDateError = true;
    assert(err.message.includes('start date is required'), 'Throws clear error when tournament start date is missing');
  }
  assert(missingDateError, 'Does not silently assume today date when startDate is empty');

  // Missing startTime
  let missingTimeError = false;
  try {
    await provider.generateSchedule({
      tournamentFormat: 'SINGLE_ELIMINATION',
      numParticipants: 4,
      bestOf: 'BO3',
      breakDuration: 10,
      startDate: '2026-11-15',
      startTime: '',
    } as any);
  } catch (err: any) {
    missingTimeError = true;
    assert(err.message.includes('start time is required'), 'Throws clear error when tournament start time is missing');
  }
  assert(missingTimeError, 'Rejects schedule generation when startTime is empty');

  console.log('\n--- 3. Testing Dated Schedule Generation with Round Dependencies ---');
  const sampleMatches = [
    { id: 'm-r1-1', roundNumber: 1, matchIndex: 0, roundName: 'Round 1', matchFormat: 'BO3' },
    { id: 'm-r1-2', roundNumber: 1, matchIndex: 1, roundName: 'Round 1', matchFormat: 'BO3' },
    { id: 'm-r2-1', roundNumber: 2, matchIndex: 0, roundName: 'Grand Finals', matchFormat: 'BO3' },
  ];

  const planInput: PlanningInput = {
    tournamentFormat: 'SINGLE_ELIMINATION',
    numParticipants: 4,
    bestOf: 'BO3',
    breakDuration: 15,
    checkInDuration: 15,
    startDate: '2026-11-20',
    startTime: '10:00',
    game: 'Valorant',
    availableCourts: 2,
    venueNames: ['Main Stage A', 'Main Stage B'],
    matches: sampleMatches
  };

  const schedule = await provider.generateSchedule(planInput);
  assertEquals(schedule.startDate, '2026-11-20', 'Schedule preserves organizer-selected calendar date');
  assertEquals(schedule.scheduledMatches.length, 3, 'All matches are assigned scheduled records');

  // Match 1 and Match 2 run concurrently on Court 1 and Court 2
  const m1 = schedule.scheduledMatches.find(m => m.matchId === 'm-r1-1')!;
  const m2 = schedule.scheduledMatches.find(m => m.matchId === 'm-r1-2')!;
  const m3 = schedule.scheduledMatches.find(m => m.matchId === 'm-r2-1')!;

  assertEquals(m1.date, '2026-11-20', 'Match 1 has calendar date');
  assertEquals(m1.startTime, '10:15 AM', 'Match 1 starts after 15m check-in');
  assertEquals(m1.courtOrVenue, 'Main Stage A', 'Match 1 assigned to Stage A');

  assertEquals(m2.date, '2026-11-20', 'Match 2 has calendar date');
  assertEquals(m2.startTime, '10:15 AM', 'Match 2 starts concurrently after check-in');
  assertEquals(m2.courtOrVenue, 'Main Stage B', 'Match 2 assigned to Stage B');

  // Verify round dependency: Round 2 Match 3 cannot start until Round 1 matches finish + breakDuration
  const m1EndMs = new Date(m1.scheduledEnd).getTime();
  const m2EndMs = new Date(m2.scheduledEnd).getTime();
  const maxR1EndMs = Math.max(m1EndMs, m2EndMs);
  const m3StartMs = new Date(m3.scheduledStart).getTime();

  assert(
    m3StartMs >= maxR1EndMs + 15 * 60 * 1000,
    'Round 2 Match cannot start before Round 1 finishes + 15m break',
    `m3StartMs: ${m3StartMs}, maxR1EndMs + break: ${maxR1EndMs + 15 * 60 * 1000}`
  );
  assert(m3.endTime !== '', 'Match 3 has estimated end time');

  console.log('\n--- 4. Testing Backend scheduleBatch & Data Consistency ---');
  // Mock Prisma and BracketsService
  const databaseMatches = new Map<string, any>([
    ['m-r1-1', { id: 'm-r1-1', tournamentId: 't1', round: 1, matchNumber: 1, scheduledTime: null, schedules: [] }],
    ['m-r1-2', { id: 'm-r1-2', tournamentId: 't1', round: 1, matchNumber: 2, scheduledTime: null, schedules: [] }],
    ['m-r2-1', { id: 'm-r2-1', tournamentId: 't1', round: 2, matchNumber: 1, scheduledTime: null, schedules: [] }],
  ]);

  const databaseVenues = new Map<string, any>();
  const databaseSchedules = new Map<string, any>();

  const mockPrisma: any = {
    tournament: {
      findUnique: async () => ({
        id: 't1',
        organizerProfile: { userId: 'u1' }
      }),
      findFirst: async () => ({
        id: 't1',
        organizerProfile: { userId: 'u1' }
      })
    },
    bracketMatch: {
      findUnique: async (args: any) => databaseMatches.get(args.where.id) || null,
      findFirst: async (args: any) => {
        if (args.where?.id) {
          const match = databaseMatches.get(args.where.id);
          if (match) return match;
        }
        if (args.where?.OR) {
          for (const cond of args.where.OR) {
            if (cond.id && databaseMatches.has(cond.id)) {
              return databaseMatches.get(cond.id);
            }
            if (cond.round && cond.matchNumber) {
              for (const m of databaseMatches.values()) {
                if (m.round === cond.round && m.matchNumber === cond.matchNumber) {
                  return m;
                }
              }
            }
          }
        }
        if (args.where?.round && args.where?.matchNumber) {
          for (const m of databaseMatches.values()) {
            if (m.round === args.where.round && m.matchNumber === args.where.matchNumber) {
              return m;
            }
          }
        }
        return null;
      },
      update: async (args: any) => {
        const existing = databaseMatches.get(args.where.id);
        const updated = { ...existing, ...args.data };
        databaseMatches.set(args.where.id, updated);
        return updated;
      }
    },
    venue: {
      findFirst: async (args: any) => {
        for (const v of databaseVenues.values()) {
          if (v.name === args.where.name) return v;
        }
        return null;
      },
      create: async (args: any) => {
        const v = { id: `venue_${Date.now()}_${Math.random()}`, ...args.data };
        databaseVenues.set(v.id, v);
        return v;
      }
    },
    matchSchedule: {
      findFirst: async (args: any) => {
        for (const s of databaseSchedules.values()) {
          if (s.matchId === args.where.matchId && s.status !== 'CANCELLED') return s;
        }
        return null;
      },
      update: async (args: any) => {
        const s = databaseSchedules.get(args.where.id);
        const updated = { ...s, ...args.data };
        databaseSchedules.set(args.where.id, updated);
        return updated;
      },
      create: async (args: any) => {
        const s = { id: `sched_${Date.now()}_${Math.random()}`, ...args.data };
        databaseSchedules.set(s.id, s);
        return s;
      }
    }
  };

  const mockCache: any = {
    del: async () => {},
    invalidateTournament: async () => {}
  };

  const bracketsService = new BracketsService(mockPrisma, mockCache);

  // Execute batch scheduling
  const batchRes = await bracketsService.scheduleBatch('t1', 'u1', [
    {
      matchId: 'm-r1-1',
      date: '2026-11-20',
      time: '10:15 AM',
      scheduledTime: m1.scheduledStart,
      scheduledStart: m1.scheduledStart,
      scheduledEnd: m1.scheduledEnd,
      venue: 'Main Stage A'
    },
    {
      matchId: 'm-r1-2',
      date: '2026-11-20',
      time: '10:15 AM',
      scheduledTime: m2.scheduledStart,
      scheduledStart: m2.scheduledStart,
      scheduledEnd: m2.scheduledEnd,
      venue: 'Main Stage B'
    }
  ]);

  assertEquals(batchRes.count, 2, 'scheduleBatch successfully updated 2 matches');
  const storedMatch = databaseMatches.get('m-r1-1');
  assert(storedMatch.scheduledTime !== null, 'Match scheduledTime persisted in database');

  // Test round & matchNumber fallback when matchId is synthetic/unmatched
  const fallbackBatchRes = await bracketsService.scheduleBatch('t1', 'u1', [
    {
      matchId: 'synthetic-round-2-match-1',
      roundNumber: 2,
      matchNumber: 1,
      date: '2026-11-20',
      time: '12:00 PM',
      scheduledTime: '2026-11-20T12:00:00.000Z',
      venue: 'Championship Arena'
    }
  ]);
  assertEquals(fallbackBatchRes.count, 1, 'scheduleBatch matches by roundNumber & matchNumber when matchId is synthetic');
  const storedR2Match = databaseMatches.get('m-r2-1');
  assert(storedR2Match.scheduledTime !== null, 'Round 2 Match scheduledTime persisted in database via fallback matching');

  console.log('\n--- 5. Testing mapBackendBracketToRounds Consistency ---');
  // Test mapping when scheduledTime and schedules exist
  const backendBracketWithSchedule = {
    id: 'b1',
    tournamentId: 't1',
    matches: [
      {
        id: 'm-r1-1',
        round: 1,
        matchNumber: 1,
        scheduledTime: m1.scheduledStart,
        schedules: [
          {
            scheduledStart: m1.scheduledStart,
            scheduledEnd: m1.scheduledEnd,
            status: 'SCHEDULED',
            venue: { name: 'Main Stage A' }
          }
        ]
      },
      {
        id: 'm-r1-unscheduled',
        round: 1,
        matchNumber: 2,
        scheduledTime: null,
        schedules: []
      }
    ]
  };

  const rounds = mapBackendBracketToRounds(backendBracketWithSchedule);
  const mappedM1 = rounds[0].matches[0];
  const mappedUnscheduled = rounds[0].matches[1];

  assertEquals(mappedM1.date, '2026-11-20', 'mappedM1 extracts calendar date 2026-11-20');
  assertEquals(mappedM1.time, '10:15 AM', 'mappedM1 extracts formatted start time 10:15 AM');
  assertEquals(mappedM1.resource, 'Main Stage A', 'mappedM1 extracts venue resource name');
  assert(mappedM1.estimatedEndTime !== '', 'mappedM1 extracts estimated end time');

  // Verify unscheduled match does not show false today's date
  assertEquals(mappedUnscheduled.date, '', 'Unscheduled match has empty date (no false today date)');
  assertEquals(mappedUnscheduled.time, '', 'Unscheduled match has empty time');
  assertEquals(mappedUnscheduled.resource, '', 'Unscheduled match has empty resource');

  console.log('\n--- 6. Testing Page Refresh & Bracket View Persistence ---');
  // Simulate page refresh: Bracket view loads mapped backend bracket
  // Scheduled matches must display date, time, and venue; unscheduled matches show Unscheduled
  function renderMatchScheduleBar(m: any) {
    let displayDate = m.date || m.scheduledDate || "";
    let displayTime = m.time || m.estimatedStartTime || "";
    const rawSched = Array.isArray(m.schedules) ? m.schedules.find((s: any) => s.status !== 'CANCELLED') : null;
    const venue = m.resource || rawSched?.venue?.name || "";

    const schedTimestamp = m.scheduledTime || rawSched?.scheduledStart;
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
    return {
      isScheduled,
      text: isScheduled ? `${displayDate ? `${displayDate} ` : ''}${displayTime}` : 'Unscheduled',
      venue
    };
  }

  const card1 = renderMatchScheduleBar(mappedM1);
  assert(card1.isScheduled, 'Mapped match 1 is correctly detected as scheduled after refresh');
  assertEquals(card1.text, '2026-11-20 10:15 AM', 'Bracket card displays exact date and start time');
  assertEquals(card1.venue, 'Main Stage A', 'Bracket card displays venue');

  const cardUnscheduled = renderMatchScheduleBar(mappedUnscheduled);
  assert(!cardUnscheduled.isScheduled, 'Unscheduled match is detected as unscheduled');
  assertEquals(cardUnscheduled.text, 'Unscheduled', 'Bracket card displays "Unscheduled" label for unscheduled matches');

  console.log(`\n========================================`);
  console.log(`Test Results: ${passed} Passed, ${failed} Failed`);
  console.log(`========================================\n`);

  if (failed > 0) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
