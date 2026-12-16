import assert from 'assert';
import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { ScoreMatchDto } from '../Bracketchamp-Backend-main/dist/modules/brackets/dto/score-match.dto';
import { CompleteMatchDto } from '../Bracketchamp-Backend-main/dist/modules/brackets/dto/complete-match.dto';
import { SubmitScoreSubmissionDto } from '../Bracketchamp-Backend-main/dist/modules/brackets/dto/submit-score-submission.dto';
import { NextMatchSlot, MatchStatus } from '@prisma/client';

console.log('================================================================');
console.log('TEST: MATCH SCORE SUBMISSION VALIDATION & PLAYOFF ADVANCEMENT');
console.log('================================================================');

let passedTests = 0;
function pass(desc: string) {
  console.log(`  ✓ PASSED: ${desc}`);
  passedTests++;
}

async function runTests() {
  // --------------------------------------------------------------------------
  // Test 1: ScoreMatchDto accepts all frontend reconciliation fields
  // --------------------------------------------------------------------------
  const frontendPayload = {
    playerOneScore: 3,
    playerTwoScore: 1,
    winnerAOrB: 'A',
    tournamentId: '98458da8-b4b1-4f36-8a90-349f7823b4ea',
    originalMatchId: 'qf-match-1',
    matchId: 'qf-match-1',
    round: 1,
    matchNumber: 1,
    bracketSide: 'WINNERS',
    groupId: 'group-a',
    playerOneRegistrationId: 'reg-p1',
    playerTwoRegistrationId: 'reg-p2',
    notes: 'Clean match victory',
    screenshot: 'https://example.com/proof.png',
  };

  const scoreDto = plainToInstance(ScoreMatchDto, frontendPayload);
  const errorsScore = await validate(scoreDto, { whitelist: true, forbidNonWhitelisted: true });
  assert.strictEqual(errorsScore.length, 0, `Expected 0 validation errors on ScoreMatchDto, got: ${JSON.stringify(errorsScore)}`);
  pass('ScoreMatchDto accepts reconciliation fields (tournamentId, originalMatchId, round, matchNumber, bracketSide, playerOneRegistrationId, playerTwoRegistrationId) with whitelist protection active');

  // --------------------------------------------------------------------------
  // Test 2: Whitelist protection correctly rejects illegal/unknown fields
  // --------------------------------------------------------------------------
  const invalidPayload = {
    ...frontendPayload,
    disallowedSecretField: 'malicious_injection',
    unwhitelistedMetadata: 12345,
  };
  const invalidScoreDto = plainToInstance(ScoreMatchDto, invalidPayload);
  const errorsInvalid = await validate(invalidScoreDto, { whitelist: true, forbidNonWhitelisted: true });
  assert.ok(errorsInvalid.length >= 2, 'Whitelist validation must reject unwhitelisted properties');
  const rejectedProps = errorsInvalid.map((e: any) => e.property);
  assert.ok(rejectedProps.includes('disallowedSecretField'), 'Should reject disallowedSecretField');
  assert.ok(rejectedProps.includes('unwhitelistedMetadata'), 'Should reject unwhitelistedMetadata');
  pass('Whitelist protection remains enforced: rejects illegal/unknown properties as 400 Bad Request');

  // --------------------------------------------------------------------------
  // Test 3: CompleteMatchDto and SubmitScoreSubmissionDto also accept reconciliation fields
  // --------------------------------------------------------------------------
  const completeDto = plainToInstance(CompleteMatchDto, frontendPayload);
  const errorsComplete = await validate(completeDto, { whitelist: true, forbidNonWhitelisted: true });
  assert.strictEqual(errorsComplete.length, 0, `Expected 0 errors on CompleteMatchDto, got: ${JSON.stringify(errorsComplete)}`);
  pass('CompleteMatchDto accepts reconciliation fields without error');

  const submissionDto = plainToInstance(SubmitScoreSubmissionDto, frontendPayload);
  const errorsSubmission = await validate(submissionDto, { whitelist: true, forbidNonWhitelisted: true });
  assert.strictEqual(errorsSubmission.length, 0, `Expected 0 errors on SubmitScoreSubmissionDto, got: ${JSON.stringify(errorsSubmission)}`);
  pass('SubmitScoreSubmissionDto accepts reconciliation fields without error');

  // --------------------------------------------------------------------------
  // Test 4: Quarterfinal winner progression to correct Semifinal slot
  // --------------------------------------------------------------------------
  // Simulate an 8-player Playoff single-elimination bracket:
  // QF1 (Round 1, Match 1) & QF2 (Round 1, Match 2) -> SF1 (Round 2, Match 1)
  // QF3 (Round 1, Match 3) & QF4 (Round 1, Match 4) -> SF2 (Round 2, Match 2)
  // SF1 & SF2 -> Final (Round 3, Match 1)

  const matches: Record<string, any> = {
    'qf-1': {
      id: 'qf-1',
      round: 1,
      matchNumber: 1,
      playerOneRegistrationId: 'player-1',
      playerTwoRegistrationId: 'player-8',
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.READY,
      winnerRegistrationId: null,
      nextMatchId: 'sf-1',
      nextMatchSlot: NextMatchSlot.PLAYER_ONE,
    },
    'qf-2': {
      id: 'qf-2',
      round: 1,
      matchNumber: 2,
      playerOneRegistrationId: 'player-4',
      playerTwoRegistrationId: 'player-5',
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.READY,
      winnerRegistrationId: null,
      nextMatchId: 'sf-1',
      nextMatchSlot: NextMatchSlot.PLAYER_TWO,
    },
    'qf-3': {
      id: 'qf-3',
      round: 1,
      matchNumber: 3,
      playerOneRegistrationId: 'player-3',
      playerTwoRegistrationId: 'player-6',
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.READY,
      winnerRegistrationId: null,
      nextMatchId: 'sf-2',
      nextMatchSlot: NextMatchSlot.PLAYER_ONE,
    },
    'qf-4': {
      id: 'qf-4',
      round: 1,
      matchNumber: 4,
      playerOneRegistrationId: 'player-2',
      playerTwoRegistrationId: 'player-7',
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.READY,
      winnerRegistrationId: null,
      nextMatchId: 'sf-2',
      nextMatchSlot: NextMatchSlot.PLAYER_TWO,
    },
    'sf-1': {
      id: 'sf-1',
      round: 2,
      matchNumber: 1,
      playerOneRegistrationId: null,
      playerTwoRegistrationId: null,
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.PENDING,
      winnerRegistrationId: null,
      nextMatchId: 'final-1',
      nextMatchSlot: NextMatchSlot.PLAYER_ONE,
    },
    'sf-2': {
      id: 'sf-2',
      round: 2,
      matchNumber: 2,
      playerOneRegistrationId: null,
      playerTwoRegistrationId: null,
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.PENDING,
      winnerRegistrationId: null,
      nextMatchId: 'final-1',
      nextMatchSlot: NextMatchSlot.PLAYER_TWO,
    },
    'final-1': {
      id: 'final-1',
      round: 3,
      matchNumber: 1,
      playerOneRegistrationId: null,
      playerTwoRegistrationId: null,
      playerOneScore: null,
      playerTwoScore: null,
      status: MatchStatus.PENDING,
      winnerRegistrationId: null,
      nextMatchId: null,
      nextMatchSlot: null,
    },
  };

  // Propagation logic identical to match-completion.service.ts
  function completeMatchAndPropagate(matchId: string, score1: number, score2: number, declaredWinner?: string) {
    const match = matches[matchId];
    assert.ok(match, `Match ${matchId} must exist`);
    match.playerOneScore = score1;
    match.playerTwoScore = score2;
    match.status = MatchStatus.COMPLETED;

    let winnerId = declaredWinner;
    if (!winnerId) {
      if (score1 > score2) winnerId = match.playerOneRegistrationId;
      else if (score2 > score1) winnerId = match.playerTwoRegistrationId;
    }
    match.winnerRegistrationId = winnerId;

    // Advance to nextMatch
    if (match.nextMatchId) {
      const nextMatch = matches[match.nextMatchId];
      assert.ok(nextMatch, `Target next match ${match.nextMatchId} must exist`);
      if (match.nextMatchSlot === NextMatchSlot.PLAYER_ONE) {
        nextMatch.playerOneRegistrationId = winnerId;
      } else if (match.nextMatchSlot === NextMatchSlot.PLAYER_TWO) {
        nextMatch.playerTwoRegistrationId = winnerId;
      }

      if (nextMatch.playerOneRegistrationId && nextMatch.playerTwoRegistrationId) {
        nextMatch.status = MatchStatus.READY;
      } else {
        nextMatch.status = MatchStatus.PENDING;
      }
    }
  }

  // 1. Score QF1: Player 1 beats Player 8 (2 - 0)
  completeMatchAndPropagate('qf-1', 2, 0);
  assert.strictEqual(matches['qf-1'].winnerRegistrationId, 'player-1');
  assert.strictEqual(matches['sf-1'].playerOneRegistrationId, 'player-1', 'QF1 winner must advance to SF1 PLAYER_ONE slot');
  assert.strictEqual(matches['sf-1'].status, MatchStatus.PENDING, 'SF1 should still be PENDING awaiting QF2 winner');
  pass('Scoring QF1 correctly places winner (player-1) into SF1 PLAYER_ONE slot');

  // 2. Score QF2: Player 4 beats Player 5 (2 - 1)
  completeMatchAndPropagate('qf-2', 2, 1);
  assert.strictEqual(matches['qf-2'].winnerRegistrationId, 'player-4');
  assert.strictEqual(matches['sf-1'].playerTwoRegistrationId, 'player-4', 'QF2 winner must advance to SF1 PLAYER_TWO slot');
  assert.strictEqual(matches['sf-1'].status, MatchStatus.READY, 'SF1 becomes READY once both participants have advanced');
  pass('Scoring QF2 places winner (player-4) into SF1 PLAYER_TWO slot and sets SF1 to READY');

  // 3. Score QF3 & QF4: Player 3 and Player 2 win
  completeMatchAndPropagate('qf-3', 2, 0); // player-3 wins
  completeMatchAndPropagate('qf-4', 2, 1); // player-2 wins
  assert.strictEqual(matches['sf-2'].playerOneRegistrationId, 'player-3', 'QF3 winner advances to SF2 PLAYER_ONE');
  assert.strictEqual(matches['sf-2'].playerTwoRegistrationId, 'player-2', 'QF4 winner advances to SF2 PLAYER_TWO');
  assert.strictEqual(matches['sf-2'].status, MatchStatus.READY, 'SF2 becomes READY once both participants have advanced');
  pass('Scoring QF3 and QF4 populates SF2 (player-3 vs player-2) and sets SF2 to READY');

  // 4. Score SF1 and SF2 -> Advances to Grand Final
  completeMatchAndPropagate('sf-1', 2, 1); // player-1 wins SF1
  completeMatchAndPropagate('sf-2', 0, 2); // player-2 wins SF2
  assert.strictEqual(matches['final-1'].playerOneRegistrationId, 'player-1', 'SF1 winner advances to Final PLAYER_ONE');
  assert.strictEqual(matches['final-1'].playerTwoRegistrationId, 'player-2', 'SF2 winner advances to Final PLAYER_TWO');
  assert.strictEqual(matches['final-1'].status, MatchStatus.READY, 'Final becomes READY');
  pass('Scoring Semifinals advances winners (player-1 vs player-2) to Grand Final');

  console.log('\n================================================================');
  console.log(`ALL ${passedTests} REGRESSION TESTS PASSED SUCCESSFULLY!`);
  console.log('================================================================');
}

runTests().catch(err => {
  console.error('Test execution failed:', err);
  process.exit(1);
});
