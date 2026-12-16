import { MatchCompletionService } from '../src/modules/brackets/match-completion.service';
import * as fs from 'fs';
import * as path from 'path';
import {
  MatchStatus,
  BracketStatus,
  TournamentStatus,
  TournamentFormat,
  ScoreReporting,
  ScoreSubmissionStatus,
  NextMatchSlot,
  Role,
  User,
} from '@prisma/client';
import {
  BadRequestException,
  ForbiddenException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';

let testsPassed = 0;
let testsFailed = 0;

function assert(condition: boolean, testName: string) {
  if (condition) {
    console.log(`  ✓ PASS: ${testName}`);
    testsPassed++;
  } else {
    console.error(`  ✗ FAIL: ${testName}`);
    testsFailed++;
  }
}

async function runSuite() {
  console.log('================================================================');
  console.log('STARTING PLAYER SCORE SUBMISSION & ADMIN APPROVAL TEST SUITE');
  console.log('================================================================\n');

  // Common IDs
  const tournamentId = 'tourney-1';
  const organizerUserId = 'organizer-user-id';
  const organizerProfileId = 'organizer-profile-id';
  const adminUserId = 'admin-user-id';
  const playerOneUserId = 'player-1-user-id';
  const playerTwoUserId = 'player-2-user-id';
  const bystanderUserId = 'bystander-user-id';

  const reg1Id = 'reg-1';
  const reg2Id = 'reg-2';
  const matchId = 'match-100';

  const organizerUser: User = {
    id: organizerUserId,
    email: 'org@test.com',
    passwordHash: 'hash',
    role: Role.ORGANIZER,
    displayName: 'Organizer',
    isEmailVerified: true,
    verificationCode: null,
    verificationCodeExpiresAt: null,
    passwordResetToken: null,
    passwordResetExpiresAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const adminUser: User = {
    ...organizerUser,
    id: adminUserId,
    role: Role.ADMIN,
    displayName: 'Admin',
  };

  const playerOneUser: User = {
    ...organizerUser,
    id: playerOneUserId,
    role: Role.USER,
    displayName: 'Player One',
  };

  const playerTwoUser: User = {
    ...organizerUser,
    id: playerTwoUserId,
    role: Role.USER,
    displayName: 'Player Two',
  };

  const bystanderUser: User = {
    ...organizerUser,
    id: bystanderUserId,
    role: Role.USER,
    displayName: 'Bystander',
  };

  function createMockEnvironment(customRuleSet: any = {}) {
    const ruleSet = {
      id: 'rules-1',
      tournamentId,
      scoreReporting: ScoreReporting.BOTH_PLAYERS,
      requireOfficialApproval: true,
      requireScreenshotEvidence: false,
      matchFormat: 'BO3',
      allowDraws: false,
      grandFinalResetEnabled: false,
      ...customRuleSet,
    };

    const tournament = {
      id: tournamentId,
      name: 'Championship 2026',
      status: TournamentStatus.LIVE,
      format: TournamentFormat.SINGLE_ELIMINATION,
      organizerProfileId,
      organizerProfile: { id: organizerProfileId, userId: organizerUserId },
      ruleSet,
    };

    const match: any = {
      id: matchId,
      bracketId: 'bracket-1',
      status: MatchStatus.SCHEDULED,
      isBye: false,
      roundNumber: 1,
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: reg1Id,
      playerTwoRegistrationId: reg2Id,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      bracket: {
        id: 'bracket-1',
        tournamentId,
        status: BracketStatus.LIVE,
        tournament,
      },
      playerOneRegistration: {
        id: reg1Id,
        tournamentId,
        status: 'APPROVED',
        playerProfile: { userId: playerOneUserId, displayName: 'Player One' },
      },
      playerTwoRegistration: {
        id: reg2Id,
        tournamentId,
        status: 'APPROVED',
        playerProfile: { userId: playerTwoUserId, displayName: 'Player Two' },
      },
      disputes: [],
    };

    const submissionsStore: any[] = [];

    const mockPrisma: any = {
      bracketMatch: {
        findUnique: async (args: any) => {
          if (args.where.id === matchId) return match;
          return null;
        },
        update: async (args: any) => {
          if (args.where.id === matchId) {
            Object.assign(match, args.data);
            return match;
          }
          return null;
        },
      },
      tournament: {
        findUnique: async (args: any) => {
          if (args.where.id === tournamentId) return tournament;
          return null;
        },
        update: async (args: any) => {
          if (args.where.id === tournamentId) {
            Object.assign(tournament, args.data);
            return tournament;
          }
          return null;
        },
      },
      bracket: {
        update: async (args: any) => {
          if (args.where.id === 'bracket-1') {
            Object.assign(match.bracket, args.data);
            return match.bracket;
          }
          return null;
        },
      },
      organizerProfile: {
        findUnique: async (args: any) => {
          if (args.where.id === organizerProfileId) {
            return { id: organizerProfileId, userId: organizerUserId };
          }
          return null;
        },
      },
      user: {
        findUnique: async (args: any) => {
          if (args.where.id === organizerUserId) return organizerUser;
          if (args.where.id === adminUserId) return adminUser;
          if (args.where.id === playerOneUserId) return playerOneUser;
          if (args.where.id === playerTwoUserId) return playerTwoUser;
          if (args.where.id === bystanderUserId) return bystanderUser;
          return null;
        },
      },
      registration: {
        findUnique: async (args: any) => {
          if (args.where.id === reg1Id) return match.playerOneRegistration;
          if (args.where.id === reg2Id) return match.playerTwoRegistration;
          return null;
        },
        findMany: async () => [match.playerOneRegistration, match.playerTwoRegistration],
      },
      matchDispute: {
        findFirst: async () => null,
      },
      matchScoreSubmission: {
        findFirst: async (args: any) => {
          return submissionsStore.find(
            (s) =>
              s.matchId === args.where.matchId &&
              s.submitterRegistrationId === args.where.submitterRegistrationId &&
              s.status === args.where.status,
          ) || null;
        },
        findUnique: async (args: any) => {
          const s = submissionsStore.find((item) => item.id === args.where.id);
          if (!s) return null;
          if (args.include?.submitterRegistration) {
            const reg = s.submitterRegistrationId === reg1Id ? match.playerOneRegistration : match.playerTwoRegistration;
            return { ...s, submitterRegistration: reg };
          }
          return s;
        },
        findMany: async (args: any) => {
          return submissionsStore.filter((s) => s.matchId === args.where.matchId);
        },
        create: async (args: any) => {
          const newSubmission = {
            id: `sub-${submissionsStore.length + 1}`,
            createdAt: new Date(),
            updatedAt: new Date(),
            status: ScoreSubmissionStatus.PENDING,
            reviewedAt: null,
            reviewedByUserId: null,
            rejectionReason: null,
            ...args.data,
          };
          submissionsStore.push(newSubmission);
          return newSubmission;
        },
        update: async (args: any) => {
          const idx = submissionsStore.findIndex((s) => s.id === args.where.id);
          if (idx !== -1) {
            Object.assign(submissionsStore[idx], args.data);
            return submissionsStore[idx];
          }
          return null;
        },
      },
      team: {
        findUnique: async () => null,
      },
      teamMember: {
        findFirst: async () => null,
      },
      $transaction: async (cb: any) => cb(mockPrisma),
    };

    const mockSwissStandingsService: any = { updateStandings: async () => {}, revertStandings: async () => {} };
    const mockRoundRobinStandingsService: any = { updateStandings: async () => {} };
    const sentNotifications: Array<{ recipientId: string; type: string; title: string; message: string; metadata?: any }> = [];
    const mockNotificationsService: any = {
      notify: async (recipientId: string, type: string, title: string, message: string, metadata?: any) => {
        sentNotifications.push({ recipientId, type, title, message, metadata });
      },
    };
    const mockAuditLogsService: any = { recordLog: async () => {} };
    const mockCacheService: any = { invalidateTournament: async () => {} };

    const service = new MatchCompletionService(
      mockPrisma,
      mockSwissStandingsService,
      mockRoundRobinStandingsService,
      mockNotificationsService,
      mockAuditLogsService,
      mockCacheService,
    );

    // Mock propagateMatchResult to prevent bracket traversal dependency in unit isolation
    (service as any).propagateMatchResult = async () => {};

    return { service, match, tournament, submissionsStore, sentNotifications };
  }

  // ============================================================
  // TEST 1: Regular player submits score -> PENDING, match remains uncompleted
  // ============================================================
  console.log('Scenario 1: Player Score Submission & State Invariant');
  {
    const { service, match, submissionsStore } = createMockEnvironment();

    const response = await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      playerOneUser,
    );

    assert(response.status === 'PENDING', 'Response status is PENDING');
    assert(submissionsStore.length === 1, 'One submission created in store');
    assert(submissionsStore[0].status === ScoreSubmissionStatus.PENDING, 'Stored submission has status PENDING');
    assert(submissionsStore[0].playerOneScore === 2, 'Stored playerOneScore is 2');
    assert(submissionsStore[0].playerTwoScore === 1, 'Stored playerTwoScore is 1');
    assert(match.status === MatchStatus.SCHEDULED, 'Match status is still SCHEDULED (NOT completed)');
    assert(match.winnerRegistrationId === null, 'Winner is NOT set on the match');
  }

  // ============================================================
  // TEST 2: Conflicting Submissions from Both Players
  // ============================================================
  console.log('\nScenario 2: Conflicting Submissions from Both Players');
  {
    const { service, match, submissionsStore } = createMockEnvironment();

    // Player 1 reports 2 - 0 (Player 1 wins) from player 1 perspective (my score 2, opp score 0)
    await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      playerOneUser,
    );

    // Player 2 reports 2 - 0 (Player 2 wins) from player 2 perspective (my score 2, opp score 0)
    await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      playerTwoUser,
    );

    assert(submissionsStore.length === 2, 'Both submissions coexist');
    assert(submissionsStore[0].playerOneScore === 2 && submissionsStore[0].playerTwoScore === 0 && submissionsStore[0].submitterRegistrationId === reg1Id, 'Player 1 submission intact');
    assert(submissionsStore[1].playerOneScore === 0 && submissionsStore[1].playerTwoScore === 2 && submissionsStore[1].submitterRegistrationId === reg2Id, 'Player 2 submission intact');
    assert(match.status === MatchStatus.SCHEDULED, 'Match remains uncompleted amid conflict');
  }

  // ============================================================
  // TEST 3: Duplicate Submission Prevention (ConflictException)
  // ============================================================
  console.log('\nScenario 3: Duplicate Pending Submission Prevention');
  {
    const { service } = createMockEnvironment();

    await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      playerOneUser,
    );

    let conflictThrown = false;
    try {
      await service.submitPlayerScore(
        matchId,
        { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
        playerOneUser,
      );
    } catch (err: any) {
      if (err instanceof ConflictException) {
        conflictThrown = true;
      }
    }
    assert(conflictThrown, 'Throws ConflictException if player already has an active pending submission');
  }

  // ============================================================
  // TEST 4: Organizer Approval Flow
  // ============================================================
  console.log('\nScenario 4: Organizer Approval Flow');
  {
    const { service, match, submissionsStore } = createMockEnvironment();

    await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      playerOneUser,
    );

    const submissionId = submissionsStore[0].id;

    const approvalResult = await service.approveScoreSubmission(
      matchId,
      submissionId,
      organizerUser,
    );

    assert(approvalResult.submission.status === ScoreSubmissionStatus.APPROVED, 'Submission marked APPROVED');
    assert(approvalResult.submission.reviewedByUserId === organizerUserId, 'Submission reviewer ID set to organizer');
    assert(approvalResult.match.status === MatchStatus.COMPLETED, 'Match status transitioned to COMPLETED');
    assert(approvalResult.match.playerOneScore === 2, 'Official playerOneScore is 2');
    assert(approvalResult.match.playerTwoScore === 1, 'Official playerTwoScore is 1');
    assert(approvalResult.match.winnerRegistrationId === reg1Id, 'Official winner set to Player One');
  }

  // ============================================================
  // TEST 5: Non-Organizer (Player) Approval Rejection (Forbidden)
  // ============================================================
  console.log('\nScenario 5: Unauthorized User Cannot Approve');
  {
    const { service, submissionsStore } = createMockEnvironment();

    await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      playerOneUser,
    );

    const submissionId = submissionsStore[0].id;

    let forbiddenThrown = false;
    try {
      await service.approveScoreSubmission(
        matchId,
        submissionId,
        playerOneUser, // Player tries to approve their own score!
      );
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        forbiddenThrown = true;
      }
    }
    assert(forbiddenThrown, 'Player attempting to approve score is rejected with 403 Forbidden');
  }

  // ============================================================
  // TEST 6: Organizer Rejection Flow
  // ============================================================
  console.log('\nScenario 6: Organizer Rejection Flow');
  {
    const { service, match, submissionsStore } = createMockEnvironment();

    await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      playerOneUser,
    );

    const submissionId = submissionsStore[0].id;

    const rejectionResult = await service.rejectScoreSubmission(
      matchId,
      submissionId,
      { reason: 'Score did not match screenshot evidence.' },
      organizerUser,
    );

    assert(rejectionResult.submission.status === ScoreSubmissionStatus.REJECTED, 'Submission marked REJECTED');
    assert(rejectionResult.submission.rejectionReason === 'Score did not match screenshot evidence.', 'Rejection reason saved');
    assert(match.status === MatchStatus.SCHEDULED, 'Match remains uncompleted after rejection');
    assert(match.winnerRegistrationId === null, 'Winner remains null');
  }

  // ============================================================
  // TEST 7: Settings Enforcement - ORGANIZER_ONLY
  // ============================================================
  console.log('\nScenario 7: Settings Enforcement - ORGANIZER_ONLY');
  {
    const { service } = createMockEnvironment({ scoreReporting: ScoreReporting.ORGANIZER_ONLY });

    let forbiddenThrown = false;
    try {
      await service.submitPlayerScore(
        matchId,
        { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
        playerOneUser,
      );
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        forbiddenThrown = true;
      }
    }
    assert(forbiddenThrown, 'Player submission blocked when scoreReporting is ORGANIZER_ONLY');
  }

  // ============================================================
  // TEST 8: Settings Enforcement - requireScreenshotEvidence
  // ============================================================
  console.log('\nScenario 8: Settings Enforcement - requireScreenshotEvidence');
  {
    const { service } = createMockEnvironment({ requireScreenshotEvidence: true });

    let badRequestThrown = false;
    try {
      await service.submitPlayerScore(
        matchId,
        { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' }, // Missing screenshot
        playerOneUser,
      );
    } catch (err: any) {
      if (err instanceof BadRequestException) {
        badRequestThrown = true;
      }
    }
    assert(badRequestThrown, 'Submission rejected if screenshot evidence is missing when required');

    // Submission succeeds when screenshot is provided
    const success = await service.submitPlayerScore(
      matchId,
      {
        playerOneScore: 2,
        playerTwoScore: 1,
        winnerAOrB: 'A',
        screenshotUrl: 'https://example.com/match-evidence.png',
      },
      playerOneUser,
    );
    assert(success.status === 'PENDING', 'Submission succeeds when screenshot URL is provided');
  }

  // ============================================================
  // TEST 9: Non-Participant Authorization Check
  // ============================================================
  console.log('\nScenario 9: Bystander / Non-Participant Security Check');
  {
    const { service } = createMockEnvironment();

    let forbiddenThrown = false;
    try {
      await service.submitPlayerScore(
        matchId,
        { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
        bystanderUser,
      );
    } catch (err: any) {
      if (err instanceof ForbiddenException) {
        forbiddenThrown = true;
      }
    }
    assert(forbiddenThrown, 'Bystander user rejected from submitting match scores');
  }

  // ============================================================
  // TEST 10: Score Validation Rules (e.g. invalid BO3 score line)
  // ============================================================
  console.log('\nScenario 10: Score Format Validation (BO3)');
  {
    const { service } = createMockEnvironment({ matchFormat: 'BO3' });

    let invalidScoreThrown = false;
    try {
      // In BO3, 1-0 is not a finished match (requiredWins = 2)
      await service.submitPlayerScore(
        matchId,
        { playerOneScore: 1, playerTwoScore: 0 },
        playerOneUser,
      );
    } catch (err: any) {
      if (err instanceof BadRequestException) {
        invalidScoreThrown = true;
      }
    }
    assert(invalidScoreThrown, 'Invalid BO3 score line (1-0) rejected');
  }

  // ============================================================
  // TEST 11: Organizer Direct Completion Compatibility
  // ============================================================
  console.log('\nScenario 11: Direct Organizer Completion Compatibility');
  {
    const { service, match } = createMockEnvironment();

    // Organizer calls handleScoreEndpoint
    const result = await service.handleScoreEndpoint(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      organizerUser,
    );

    assert(match.status === MatchStatus.COMPLETED, 'Organizer call immediately completes the match');
    assert(match.winnerRegistrationId === reg1Id, 'Winner immediately propagated');
  }

  // ============================================================
  // TEST 12: Player Calling handleScoreEndpoint routes to pending
  // ============================================================
  console.log('\nScenario 12: Player Calling handleScoreEndpoint Routes to Pending');
  {
    const { service, match, submissionsStore } = createMockEnvironment();

    const result = await service.handleScoreEndpoint(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      playerOneUser,
    );

    assert(result.status === 'PENDING', 'Player call through handleScoreEndpoint returns PENDING');
    assert(match.status === MatchStatus.SCHEDULED, 'Match remains uncompleted');
    assert(submissionsStore.length === 1, 'Pending submission recorded');
  }

  // ============================================================
  // TEST 13: Migration and Schema Verification
  // ============================================================
  console.log('\nScenario 13: Migration File and Schema Verification');
  {
    const migrationDir = path.resolve(__dirname, '../prisma/migrations/20260924000000_add_match_score_submissions');
    const migrationFile = path.join(migrationDir, 'migration.sql');
    
    assert(fs.existsSync(migrationFile), 'Migration file exists under prisma/migrations/20260924000000_add_match_score_submissions/migration.sql');
    
    if (fs.existsSync(migrationFile)) {
      const sql = fs.readFileSync(migrationFile, 'utf8');
      assert(sql.includes('CREATE TABLE IF NOT EXISTS "MatchScoreSubmission"'), 'Migration creates MatchScoreSubmission table');
      assert(sql.includes('CREATE TYPE "ScoreSubmissionStatus"'), 'Migration creates ScoreSubmissionStatus enum');
      assert(sql.includes('MatchScoreSubmission_matchId_fkey'), 'Migration includes matchId foreign key');
      assert(sql.includes('MatchScoreSubmission_submitterRegistrationId_fkey'), 'Migration includes submitterRegistrationId foreign key');
      assert(sql.includes('MatchScoreSubmission_reviewedByUserId_fkey'), 'Migration includes reviewedByUserId foreign key');
      assert(sql.includes('MatchScoreSubmission_matchId_idx'), 'Migration creates matchId index');
      assert(sql.includes('SCORE_SUBMISSION_PENDING'), 'Migration adds SCORE_SUBMISSION_PENDING notification type');
    }
  }

  // ============================================================
  // TEST 14: Self-Approval Security Prohibition
  // ============================================================
  console.log('\nScenario 14: Self-Approval Security Prohibition');
  {
    const { service, match, submissionsStore } = createMockEnvironment();
    // Configure playerOne as the organizer user
    match.playerOneRegistration.playerProfile.userId = organizerUserId;

    // Organizer as player 1 submits score
    const submissionResult = await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      organizerUser,
    );

    assert(submissionResult.submission.status === ScoreSubmissionStatus.PENDING, 'Submission by participant organizer enters PENDING');
    assert(match.status === MatchStatus.SCHEDULED, 'Match remains uncompleted prior to approval');

    // Organizer attempts to approve their own score submission
    let selfApprovalRejected = false;
    try {
      await service.approveScoreSubmission(matchId, submissionResult.submission.id, organizerUser);
    } catch (err: any) {
      if (err instanceof ForbiddenException && err.message.includes('cannot approve your own score submission')) {
        selfApprovalRejected = true;
      }
    }
    assert(selfApprovalRejected, 'Organizer attempting to approve their own submission is rejected with ForbiddenException');
    assert(match.status === MatchStatus.SCHEDULED, 'Match remains uncompleted after self-approval attempt');
    assert(submissionsStore[0].status === ScoreSubmissionStatus.PENDING, 'Submission remains PENDING after self-approval rejection');

    // A different admin user approves the submission
    const adminApproval = await service.approveScoreSubmission(matchId, submissionResult.submission.id, adminUser);
    assert(adminApproval.submission.status === ScoreSubmissionStatus.APPROVED, 'Independent admin successfully approves the score submission');
    assert(match.status === MatchStatus.COMPLETED, 'Match transitions to COMPLETED on admin approval');
    assert(match.winnerRegistrationId === reg1Id, 'Winner correctly assigned on match');
    assert(submissionsStore[0].status === ScoreSubmissionStatus.APPROVED, 'Submission status in store marked APPROVED');
  }

  // ============================================================
  // TEST 15: Real Approval Progression Without Stubbing propagateMatchResult
  // ============================================================
  console.log('\nScenario 15: Real Bracket Advancement Progression');
  {
    // Build real 2-round bracket progression
    const { service, match, submissionsStore } = createMockEnvironment();

    // Enable real propagation on service
    delete (service as any).propagateMatchResult;

    // Setup downstream match
    const nextMatchId = 'match-downstream-round-2';
    const nextMatch: any = {
      id: nextMatchId,
      bracketId: 'bracket-1',
      status: MatchStatus.SCHEDULED,
      isBye: false,
      roundNumber: 2,
      round: 2,
      matchNumber: 1,
      playerOneRegistrationId: null,
      playerTwoRegistrationId: null,
      playerOneScore: 0,
      playerTwoScore: 0,
      winnerRegistrationId: null,
      bracket: match.bracket,
    };

    match.nextMatchId = nextMatchId;
    match.nextMatchSlot = NextMatchSlot.PLAYER_ONE;

    // Add nextMatch to mockPrisma lookup
    const originalFindUnique = (service as any).prisma.bracketMatch.findUnique;
    (service as any).prisma.bracketMatch.findUnique = async (args: any) => {
      if (args.where.id === nextMatchId) return nextMatch;
      return originalFindUnique(args);
    };

    const originalUpdate = (service as any).prisma.bracketMatch.update;
    (service as any).prisma.bracketMatch.update = async (args: any) => {
      if (args.where.id === nextMatchId) {
        Object.assign(nextMatch, args.data);
        return nextMatch;
      }
      return originalUpdate(args);
    };

    // Player 1 submits score
    const subRes = await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 0, winnerAOrB: 'A' },
      playerOneUser,
    );
    assert(subRes.submission.status === ScoreSubmissionStatus.PENDING, 'Player submission recorded as PENDING');

    // Organizer approves submission with real propagation engine
    const approvedResult = await service.approveScoreSubmission(matchId, subRes.submission.id, organizerUser);

    assert(approvedResult.submission.status === ScoreSubmissionStatus.APPROVED, 'Approved submission status is APPROVED');
    assert(match.status === MatchStatus.COMPLETED, 'Match status transitioned to COMPLETED');
    assert(match.winnerRegistrationId === reg1Id, 'Winner correctly assigned to player 1 registration');
    assert(nextMatch.playerOneRegistrationId === reg1Id, 'Downstream match received winner through real bracket propagation engine');
  }

  // ============================================================
  // TEST 16 (Regression A): Normal Player-One Submission
  // ============================================================
  console.log('\nScenario 16 (Regression A): Normal Player-One Submission');
  {
    const { service, submissionsStore } = createMockEnvironment();

    const res = await service.submitPlayerScore(
      matchId,
      { playerOneScore: 2, playerTwoScore: 1, winnerAOrB: 'A' },
      playerOneUser,
    );

    assert(res.status === 'PENDING', 'Player 1 submission is PENDING');
    assert(submissionsStore[0].playerOneScore === 2, 'Stored canonical playerOneScore is 2');
    assert(submissionsStore[0].playerTwoScore === 1, 'Stored canonical playerTwoScore is 1');
    assert(submissionsStore[0].winnerAOrB === 'A', 'Canonical winner is A');
  }

  // ============================================================
  // TEST 17 (Regression B, C, D, E): Player-Two Submission & Notification Perspectives
  // ============================================================
  console.log('\nScenario 17 (Regression B, C, D, E): Player-Two Submission & Notification Perspectives');
  {
    const { service, match, submissionsStore, sentNotifications } = createMockEnvironment();

    // Player 2 submits: my score = 0, opponent score = 1, winner = 'B' (opponent won)
    const subRes = await service.submitPlayerScore(
      matchId,
      { playerOneScore: 0, playerTwoScore: 1, winnerAOrB: 'B' },
      playerTwoUser,
    );

    assert(subRes.status === 'PENDING', 'Player 2 submission is PENDING');
    assert(submissionsStore.length === 1, 'One submission in store');
    // Mapped into canonical bracket slots:
    assert(submissionsStore[0].playerOneScore === 1, 'Canonical bracket playerOneScore is 1 (opponent)');
    assert(submissionsStore[0].playerTwoScore === 0, 'Canonical bracket playerTwoScore is 0 (submitter)');
    assert(submissionsStore[0].winnerAOrB === 'A', 'Canonical winner is A (opponent Player One)');

    // Organizer approves submission
    const approvalResult = await service.approveScoreSubmission(
      matchId,
      submissionsStore[0].id,
      organizerUser,
    );

    assert(approvalResult.submission.status === ScoreSubmissionStatus.APPROVED, 'Submission status is APPROVED');
    assert(match.playerOneScore === 1, 'Persisted match.playerOneScore is 1');
    assert(match.playerTwoScore === 0, 'Persisted match.playerTwoScore is 0');
    assert(match.winnerRegistrationId === reg1Id, 'Persisted match winner is Player 1 registration');

    // Regression C: Score Submission Approved notification continues to use approved submission values (0 - 1)
    const approvalNotif = sentNotifications.find(
      (n) => n.recipientId === playerTwoUserId && n.type === 'SCORE_SUBMISSION_APPROVED',
    );
    assert(Boolean(approvalNotif), 'Score Submission Approved notification was sent to Player 2');
    assert(
      approvalNotif?.message.includes('(0 - 1)'),
      `Score Submission Approved notification shows submitted score (0 - 1), actual: "${approvalNotif?.message}"`,
    );

    // Regression D & E: Match Completed notification recipient perspective & persisted scores
    const p1CompletedNotif = sentNotifications.find(
      (n) => n.recipientId === playerOneUserId && n.type === 'MATCH_COMPLETED',
    );
    const p2CompletedNotif = sentNotifications.find(
      (n) => n.recipientId === playerTwoUserId && n.type === 'MATCH_COMPLETED',
    );

    assert(Boolean(p1CompletedNotif), 'Match Completed notification was sent to Player 1');
    assert(Boolean(p2CompletedNotif), 'Match Completed notification was sent to Player 2');

    // Player 1 perspective: my score (1) - opp score (0)
    assert(
      p1CompletedNotif?.message.includes('Score: 1 - 0.'),
      `Player 1 Match Completed notification reads "Score: 1 - 0.", actual: "${p1CompletedNotif?.message}"`,
    );

    // Player 2 perspective: my score (0) - opp score (1)
    assert(
      p2CompletedNotif?.message.includes('Score: 0 - 1.'),
      `Player 2 Match Completed notification reads "Score: 0 - 1.", actual: "${p2CompletedNotif?.message}"`,
    );
  }

  // ============================================================
  // TEST 18 (Regression F): Reset / Re-complete Regression
  // ============================================================
  console.log('\nScenario 18 (Regression F): Reset / Re-complete Notification Safety');
  {
    const { service, match, sentNotifications } = createMockEnvironment();

    // 1. Initially complete match with direct completion
    await service.completeMatch(matchId, 2, 0, organizerUserId, 'A');
    assert(match.status === MatchStatus.COMPLETED, 'Initial match completed');

    // 2. Reset match to 0-0
    await service.resetMatch(matchId, organizerUserId);
    assert(match.status === MatchStatus.READY, 'Match status reset to READY');
    assert(match.playerOneScore === 0, 'Reset playerOneScore is 0');
    assert(match.playerTwoScore === 0, 'Reset playerTwoScore is 0');

    // Clear notifications recorded so far
    sentNotifications.length = 0;

    // 3. Complete match again with a real 1-0 result
    await service.completeMatch(matchId, 1, 0, organizerUserId, 'A');
    assert(match.status === MatchStatus.COMPLETED, 'Match re-completed');
    assert(match.playerOneScore === 1, 'Match playerOneScore is 1');
    assert(match.playerTwoScore === 0, 'Match playerTwoScore is 0');

    // 4. Verify MATCH_COMPLETED notifications do NOT say "Score: 0 - 0."
    const p1RecompletedNotif = sentNotifications.find(
      (n) => n.recipientId === playerOneUserId && n.type === 'MATCH_COMPLETED',
    );
    const p2RecompletedNotif = sentNotifications.find(
      (n) => n.recipientId === playerTwoUserId && n.type === 'MATCH_COMPLETED',
    );

    assert(Boolean(p1RecompletedNotif), 'Recompleted notification sent to Player 1');
    assert(Boolean(p2RecompletedNotif), 'Recompleted notification sent to Player 2');
    assert(
      !p1RecompletedNotif?.message.includes('Score: 0 - 0.'),
      `Re-completed Player 1 notification must NOT say "Score: 0 - 0.", actual: "${p1RecompletedNotif?.message}"`,
    );
    assert(
      !p2RecompletedNotif?.message.includes('Score: 0 - 0.'),
      `Re-completed Player 2 notification must NOT say "Score: 0 - 0.", actual: "${p2RecompletedNotif?.message}"`,
    );
    assert(
      p1RecompletedNotif?.message.includes('Score: 1 - 0.'),
      `Re-completed Player 1 notification says "Score: 1 - 0.", actual: "${p1RecompletedNotif?.message}"`,
    );
    assert(
      p2RecompletedNotif?.message.includes('Score: 0 - 1.'),
      `Re-completed Player 2 notification says "Score: 0 - 1.", actual: "${p2RecompletedNotif?.message}"`,
    );
  }

  // ============================================================
  // TEST 19 (Regression G): Direct Organizer Completion Flows Remain Unchanged
  // ============================================================
  console.log('\nScenario 19 (Regression G): Direct Organizer Completion Invariant');
  {
    const { service, match, sentNotifications } = createMockEnvironment();

    const directResult = await service.completeMatch(matchId, 2, 1, organizerUserId, 'A');

    assert(directResult.status === MatchStatus.COMPLETED, 'Direct completion sets status COMPLETED');
    assert(directResult.playerOneScore === 2, 'Canonical playerOneScore is 2');
    assert(directResult.playerTwoScore === 1, 'Canonical playerTwoScore is 1');
    assert(directResult.winnerRegistrationId === reg1Id, 'Winner is Player 1 registration');

    const p1Notif = sentNotifications.find((n) => n.recipientId === playerOneUserId && n.type === 'MATCH_COMPLETED');
    const p2Notif = sentNotifications.find((n) => n.recipientId === playerTwoUserId && n.type === 'MATCH_COMPLETED');

    assert(p1Notif?.message.includes('Score: 2 - 1.'), `Direct completion Player 1 sees 2 - 1, actual: "${p1Notif?.message}"`);
    assert(p2Notif?.message.includes('Score: 1 - 2.'), `Direct completion Player 2 sees 1 - 2, actual: "${p2Notif?.message}"`);
  }

  console.log('\n================================================================');
  console.log(`TEST SUITE FINISHED: ${testsPassed} passed, ${testsFailed} failed`);
  console.log('================================================================');

  if (testsFailed > 0) {
    process.exit(1);
  }
}

runSuite().catch((err) => {
  console.error('Fatal error running tests:', err);
  process.exit(1);
});
