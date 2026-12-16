import { SchedulingService } from '../src/modules/scheduling/scheduling.service';
import { TournamentStatus, MatchStatus, ScheduleStatus, User } from '@prisma/client';
import { ForbiddenException, BadRequestException } from '@nestjs/common';

async function runTests() {
  console.log('================================================================');
  console.log('STARTING MATCH SCHEDULING SYSTEM VERIFICATION');
  console.log('================================================================');

  const dummyPrisma: any = {};
  const service = new SchedulingService(dummyPrisma as any);

  let mockDb: {
    tournaments: any[];
    venues: any[];
    matches: any[];
    schedules: any[];
  } = {
    tournaments: [],
    venues: [],
    matches: [],
    schedules: [],
  };

  // Setup initial mock db data
  function resetMockDb() {
    mockDb = {
      tournaments: [
        {
          id: 'tournament-1',
          status: TournamentStatus.LIVE,
          organizerProfile: { id: 'org-1', userId: 'user-organizer' },
        },
        {
          id: 'tournament-completed',
          status: TournamentStatus.COMPLETED,
          organizerProfile: { id: 'org-1', userId: 'user-organizer' },
        },
      ],
      venues: [
        {
          id: 'venue-1',
          tournamentId: 'tournament-1',
          name: 'Main Stage',
          location: 'Hall A',
        },
        {
          id: 'venue-completed-tournament',
          tournamentId: 'tournament-completed',
          name: 'Stage 2',
          location: 'Hall B',
        },
      ],
      matches: [
        {
          id: 'match-1',
          status: MatchStatus.READY,
          bracket: {
            id: 'bracket-1',
            tournament: {
              id: 'tournament-1',
              status: TournamentStatus.LIVE,
              organizerProfile: { id: 'org-1', userId: 'user-organizer' },
            },
          },
          schedules: [],
        },
        {
          id: 'match-completed',
          status: MatchStatus.COMPLETED,
          bracket: {
            id: 'bracket-1',
            tournament: {
              id: 'tournament-1',
              status: TournamentStatus.LIVE,
              organizerProfile: { id: 'org-1', userId: 'user-organizer' },
            },
          },
          schedules: [],
        },
      ],
      schedules: [],
    };

    // Keep Prisma mock client in sync
    service['prisma'] = {
      tournament: {
        findUnique: async (args: any) => {
          return mockDb.tournaments.find((t) => t.id === args.where.id) || null;
        },
      },
      venue: {
        findUnique: async (args: any) => {
          return mockDb.venues.find((v) => v.id === args.where.id) || null;
        },
        create: async (args: any) => {
          const newVenue = { id: `venue-${Date.now()}`, ...args.data };
          mockDb.venues.push(newVenue);
          return newVenue;
        },
        findMany: async (args: any) => {
          return mockDb.venues.filter((v) => v.tournamentId === args.where.tournamentId);
        },
        update: async (args: any) => {
          const venue = mockDb.venues.find((v) => v.id === args.where.id);
          if (venue) {
            Object.assign(venue, args.data);
            return venue;
          }
          throw new Error('Venue not found');
        },
        delete: async (args: any) => {
          const idx = mockDb.venues.findIndex((v) => v.id === args.where.id);
          if (idx !== -1) {
            return mockDb.venues.splice(idx, 1)[0];
          }
          throw new Error('Venue not found');
        },
      },
      bracketMatch: {
        findUnique: async (args: any) => {
          const m = mockDb.matches.find((match) => match.id === args.where.id);
          if (m) {
            // Include active schedules
            m.schedules = mockDb.schedules.filter((s) => s.matchId === m.id);
          }
          return m || null;
        },
      },
      matchSchedule: {
        findUnique: async (args: any) => {
          const s = mockDb.schedules.find((sched) => sched.id === args.where.id);
          if (s) {
            s.match = mockDb.matches.find((m) => m.id === s.matchId);
            s.venue = mockDb.venues.find((v) => v.id === s.venueId);
          }
          return s || null;
        },
        findFirst: async (args: any) => {
          const { venueId, status, scheduledStart, scheduledEnd, id } = args.where;
          return (
            mockDb.schedules.find((s) => {
              if (id && id.not === s.id) return false;
              if (s.venueId !== venueId) return false;
              if (status && s.status === status.not) return false;

              // Check overlap
              const sStart = new Date(s.scheduledStart);
              const sEnd = new Date(s.scheduledEnd);
              const qEnd = new Date(scheduledStart.lt);
              const qStart = new Date(scheduledEnd.gt);

              const overlaps = sStart < qEnd && sEnd > qStart;
              return overlaps;
            }) || null
          );
        },
        create: async (args: any) => {
          const newSchedule = { id: `schedule-${Date.now()}`, ...args.data };
          mockDb.schedules.push(newSchedule);
          return newSchedule;
        },
        update: async (args: any) => {
          const sched = mockDb.schedules.find((s) => s.id === args.where.id);
          if (sched) {
            Object.assign(sched, args.data);
            return sched;
          }
          throw new Error('Schedule not found');
        },
        delete: async (args: any) => {
          const idx = mockDb.schedules.findIndex((s) => s.id === args.where.id);
          if (idx !== -1) {
            return mockDb.schedules.splice(idx, 1)[0];
          }
          throw new Error('Schedule not found');
        },
      },
    } as any;
  }

  // Users for testing
  const organizerUser: User = { id: 'user-organizer', role: 'USER' } as any;
  const adminUser: User = { id: 'user-admin', role: 'ADMIN' } as any;
  const regularUser: User = { id: 'user-regular', role: 'USER' } as any;

  let totalTests = 0;
  let passedTests = 0;

  function expectThrow(promise: Promise<any>, errorType: any, messageContains?: string, testName?: string) {
    totalTests++;
    return promise
      .then((res) => {
        console.error(`❌ FAIL: [${testName}] Expected operation to throw but it succeeded:`, res);
      })
      .catch((err) => {
        if (err instanceof errorType && (!messageContains || err.message.includes(messageContains))) {
          console.log(`✅ PASS: [${testName}] Correctly threw ${errorType.name}: "${err.message}"`);
          passedTests++;
        } else {
          console.error(`❌ FAIL: [${testName}] Threw incorrect error or message. Expected ${errorType.name} containing "${messageContains || ''}", got:`, err);
        }
      });
  }

  function expectSuccess(promise: Promise<any>, checkFn: (res: any) => void, testName: string) {
    totalTests++;
    return promise
      .then((res) => {
        try {
          checkFn(res);
          console.log(`✅ PASS: [${testName}] Succeeded as expected.`);
          passedTests++;
        } catch (err: any) {
          console.error(`❌ FAIL: [${testName}] Succeeded but verification failed:`, err.message);
        }
      })
      .catch((err) => {
        console.error(`❌ FAIL: [${testName}] Expected success but threw:`, err);
      });
  }

  // TEST CASES: VENUE MANAGEMENT
  resetMockDb();

  await expectThrow(
    service.createVenue('tournament-1', regularUser, { name: 'V1', location: 'L1' }),
    ForbiddenException,
    'Only the tournament organizer or an administrator can perform this action.',
    'Regular user cannot create venue'
  );

  await expectSuccess(
    service.createVenue('tournament-1', organizerUser, { name: 'Main Stage Updated', location: 'Hall A' }),
    (res) => {
      if (res.name !== 'Main Stage Updated') throw new Error('Incorrect venue name');
    },
    'Organizer can create venue'
  );

  await expectSuccess(
    service.createVenue('tournament-1', adminUser, { name: 'Admin Stage', location: 'Hall B' }),
    (res) => {
      if (res.name !== 'Admin Stage') throw new Error('Incorrect venue name');
    },
    'Admin can create venue'
  );

  await expectSuccess(
    service.getVenuesByTournament('tournament-1'),
    (res) => {
      if (res.length !== 3) throw new Error(`Expected 3 venues, got ${res.length}`);
    },
    'Retrieve venues list'
  );

  // TEST CASES: SCHEDULE DATE RANGE VALIDATION
  resetMockDb();

  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T12:00:00Z',
      scheduledEnd: '2026-07-20T10:00:00Z',
    }),
    BadRequestException,
    'scheduledEnd must be after scheduledStart.',
    'Prevent schedule with end before start'
  );

  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T10:00:00Z',
      scheduledEnd: '2026-07-20T10:00:00Z',
    }),
    BadRequestException,
    'scheduledEnd must be after scheduledStart.',
    'Prevent schedule with end equal to start'
  );

  // TEST CASES: PREVENT SCHEDULING COMPLETED MATCHES
  await expectThrow(
    service.createSchedule('match-completed', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T10:00:00Z',
      scheduledEnd: '2026-07-20T12:00:00Z',
    }),
    BadRequestException,
    'Cannot schedule a completed match.',
    'Prevent scheduling a completed match'
  );

  // TEST CASES: PREVENT SCHEDULING FOR COMPLETED/CANCELLED TOURNAMENTS
  resetMockDb();
  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-completed-tournament',
      scheduledStart: '2026-07-20T10:00:00Z',
      scheduledEnd: '2026-07-20T12:00:00Z',
    }),
    BadRequestException,
    'The selected venue does not belong to this tournament.',
    'Verify venue belongs to tournament check'
  );

  // Set the match's tournament status to completed
  mockDb.matches[0].bracket.tournament.status = TournamentStatus.COMPLETED;
  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T10:00:00Z',
      scheduledEnd: '2026-07-20T12:00:00Z',
    }),
    BadRequestException,
    'Cannot edit schedules for completed or cancelled tournaments.',
    'Prevent scheduling in completed tournament'
  );

  // TEST CASES: ONLY ONE ACTIVE SCHEDULE PER MATCH
  resetMockDb();
  // Add an existing active schedule
  mockDb.schedules.push({
    id: 'schedule-active-1',
    matchId: 'match-1',
    venueId: 'venue-1',
    scheduledStart: new Date('2026-07-20T10:00:00Z'),
    scheduledEnd: new Date('2026-07-20T12:00:00Z'),
    status: ScheduleStatus.SCHEDULED,
  });

  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T14:00:00Z',
      scheduledEnd: '2026-07-20T16:00:00Z',
    }),
    BadRequestException,
    'A match can have only one active schedule.',
    'Enforce only one active schedule'
  );

  // Cancel the active schedule
  mockDb.schedules[0].status = ScheduleStatus.CANCELLED;
  await expectSuccess(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T14:00:00Z',
      scheduledEnd: '2026-07-20T16:00:00Z',
    }),
    (res) => {
      if (res.status !== ScheduleStatus.SCHEDULED) throw new Error('Incorrect initial status');
    },
    'Allow schedule creation if previous schedule was cancelled'
  );

  // TEST CASES: OVERLAPPING VENUE BOOKINGS REJECTION
  resetMockDb();
  mockDb.schedules.push({
    id: 'schedule-existing-booking',
    matchId: 'match-other',
    venueId: 'venue-1',
    scheduledStart: new Date('2026-07-20T10:00:00Z'),
    scheduledEnd: new Date('2026-07-20T12:00:00Z'),
    status: ScheduleStatus.SCHEDULED,
  });

  // Attempt overlap: 11:00 to 13:00 (overlaps 10:00-12:00)
  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T11:00:00Z',
      scheduledEnd: '2026-07-20T13:00:00Z',
    }),
    BadRequestException,
    'Reject overlapping bookings: Venue is already booked during this time.',
    'Reject overlapping venue booking (partial start overlap)'
  );

  // Attempt overlap: 09:00 to 11:00 (overlaps 10:00-12:00)
  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T09:00:00Z',
      scheduledEnd: '2026-07-20T11:00:00Z',
    }),
    BadRequestException,
    'Reject overlapping bookings: Venue is already booked during this time.',
    'Reject overlapping venue booking (partial end overlap)'
  );

  // Attempt overlap: 09:30 to 12:30 (fully surrounds 10:00-12:00)
  await expectThrow(
    service.createSchedule('match-1', organizerUser, {
      venueId: 'venue-1',
      scheduledStart: '2026-07-20T09:30:00Z',
      scheduledEnd: '2026-07-20T12:30:00Z',
    }),
    BadRequestException,
    'Reject overlapping bookings: Venue is already booked during this time.',
    'Reject overlapping venue booking (full surround)'
  );

  // TEST CASES: ALLOW RESCHEDULING EXCLUDING SELF
  resetMockDb();
  mockDb.schedules.push({
    id: 'schedule-to-edit',
    matchId: 'match-1',
    venueId: 'venue-1',
    scheduledStart: new Date('2026-07-20T10:00:00Z'),
    scheduledEnd: new Date('2026-07-20T12:00:00Z'),
    status: ScheduleStatus.SCHEDULED,
  });

  // Edit schedule duration without venue change: 10:30 to 11:30 (overlaps with its previous slot, but should NOT overlap with itself)
  await expectSuccess(
    service.updateSchedule('schedule-to-edit', organizerUser, {
      scheduledStart: '2026-07-20T10:30:00Z',
      scheduledEnd: '2026-07-20T11:30:00Z',
    }),
    (res) => {
      const start = new Date(res.scheduledStart).toISOString();
      if (start !== '2026-07-20T10:30:00.000Z') throw new Error(`Incorrect rescheduled start: ${start}`);
    },
    'Allow rescheduling schedule (self-overlap exclusion)'
  );

  // TEST CASES: PREVENT EDITING UNLESS SCHEDULED STATUS
  mockDb.schedules[0].status = ScheduleStatus.IN_PROGRESS;
  await expectThrow(
    service.updateSchedule('schedule-to-edit', organizerUser, {
      scheduledStart: '2026-07-20T15:00:00Z',
    }),
    BadRequestException,
    'Schedules can only be edited or rescheduled before the match starts (status is SCHEDULED).',
    'Prevent rescheduling once in-progress'
  );

  console.log('================================================================');
  console.log(`VERIFICATION RESULT: ${passedTests} / ${totalTests} TESTS PASSED`);
  console.log('================================================================');
  if (passedTests === totalTests) {
    console.log('🎉 ALL TESTS PASSED SUCCESSFULLY! THE SYSTEM IS FULLY CORRECT.');
    process.exit(0);
  } else {
    console.error('❌ SOME TESTS FAILED.');
    process.exit(1);
  }
}

runTests();
