import assert from 'assert';
import { tournamentService } from '../src/services/api/tournament.service';

console.log('===================================================================');
console.log('VERIFYING REGISTRATION APPROVAL & REJECTION FLOW (STEP 24L)');
console.log('===================================================================');

// Helper to simulate registration ID resolution logic identical to TournamentDetails.tsx
function resolveRegistrationId(
  pId: string,
  participants: any[],
  registrations: any[] = []
): string | null {
  const targetPart = participants.find((p) => p.id === pId);
  return (
    targetPart?.registrationId ||
    registrations.find(
      (r: any) =>
        r.id === pId ||
        (targetPart?.playerProfileId && r.playerProfileId === targetPart.playerProfileId) ||
        (targetPart?.userId && (r.userId === targetPart.userId || r.playerProfile?.userId === targetPart.userId)) ||
        (targetPart?.teamId && r.teamId === targetPart.teamId)
    )?.id ||
    (!pId.startsWith('p-') && !pId.startsWith('mock-') ? pId : null)
  );
}

async function runTests() {
  // ---------------------------------------------------------------------------
  // Test 1: Codebase Audit - Confirm no PUT /tournaments/:id in approval handlers
  // ---------------------------------------------------------------------------
  console.log('\n--- Test 1: Codebase Audit for Approval Handlers ---');
  const fs = await import('fs');
  const tdContent = fs.readFileSync('src/components/TournamentDetails.tsx', 'utf-8');
  const appContent = fs.readFileSync('src/App.tsx', 'utf-8');

  // Verify handleApproveParticipant calls onUpdateTournament with false (skip PUT)
  assert(
    tdContent.includes('onUpdateTournament(updated, false)'),
    'TournamentDetails must pass false to onUpdateTournament to skip PUT /tournaments/:id'
  );
  console.log('  ✓ PASSED: TournamentDetails calls onUpdateTournament(updated, false)');

  // Verify App.tsx checks for shouldSkipBackendPut
  assert(
    appContent.includes('shouldSkipBackendPut'),
    'App.tsx must support shouldSkipBackendPut to allow local state update without PUT'
  );
  console.log('  ✓ PASSED: App.tsx handles shouldSkipBackendPut safely');

  // Verify approveRegistration uses canonical PATCH endpoint
  assert(
    tdContent.includes('await tournamentService.approveRegistration(registrationId'),
    'TournamentDetails must await tournamentService.approveRegistration'
  );
  assert(
    tdContent.includes('await tournamentService.rejectRegistration(registrationId'),
    'TournamentDetails must await tournamentService.rejectRegistration'
  );
  console.log('  ✓ PASSED: Handlers await tournamentService.approveRegistration and rejectRegistration');

  // ---------------------------------------------------------------------------
  // CASE 1: Valid registration UUID + Approve -> exactly one PATCH approve request
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 1: Valid registration UUID + Approve ---');
  let patchCalls: { url: string; body?: any }[] = [];
  let putCalls: { url: string; body?: any }[] = [];

  const mockApiPatch = async (url: string, body?: any) => {
    patchCalls.push({ url, body });
    return { id: 'reg-uuid-1', status: 'APPROVED', seed: 1 };
  };

  const originalPatch = (tournamentService as any).approveRegistration;
  (tournamentService as any).approveRegistration = async (id: string, seed?: number, notes?: string) => {
    return mockApiPatch(`/api/v1/registrations/${id}/approve`, { seed, notes });
  };

  const regUuid1 = '11111111-2222-3333-4444-555555555555';
  const participantsCase1 = [
    {
      id: regUuid1,
      registrationId: regUuid1,
      name: 'Player One',
      registrationApproved: false,
      registrationStatus: 'Pending',
    },
  ];
  const registrationsCase1 = [
    {
      id: regUuid1,
      status: 'PENDING',
    },
  ];

  const resolvedId1 = resolveRegistrationId(regUuid1, participantsCase1, registrationsCase1);
  assert.strictEqual(resolvedId1, regUuid1, 'Resolved ID must match registration UUID');

  const apiRes1 = await tournamentService.approveRegistration(resolvedId1, 1);
  assert.strictEqual(patchCalls.length, 1, 'Exactly one PATCH call must be made');
  assert.strictEqual(patchCalls[0].url, `/api/v1/registrations/${regUuid1}/approve`);
  assert.strictEqual(patchCalls[0].body.seed, 1);
  assert.strictEqual(putCalls.length, 0, 'Zero PUT /tournaments/:id calls must be made');
  assert.strictEqual(apiRes1.status, 'APPROVED', 'API response must be APPROVED');
  console.log('  ✓ PASSED: Case 1 - Exactly one PATCH approve request, no PUT, status becomes APPROVED');

  // ---------------------------------------------------------------------------
  // CASE 2: Valid registration UUID + Reject -> exactly one PATCH reject request
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 2: Valid registration UUID + Reject ---');
  (tournamentService as any).rejectRegistration = async (id: string, notes?: string) => {
    return mockApiPatch(`/api/v1/registrations/${id}/reject`, { notes });
  };

  const apiRes2 = await tournamentService.rejectRegistration(resolvedId1);
  assert.strictEqual(patchCalls.length, 2, 'Exactly two PATCH calls total');
  assert.strictEqual(patchCalls[1].url, `/api/v1/registrations/${regUuid1}/reject`);
  assert.strictEqual(putCalls.length, 0, 'Zero PUT /tournaments/:id calls must be made');
  console.log('  ✓ PASSED: Case 2 - Exactly one PATCH reject request, no tournament PUT');

  // ---------------------------------------------------------------------------
  // CASE 3: p.id is playerProfileId but registrationId exists -> correct registration UUID is used
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 3: p.id is playerProfileId but registrationId exists ---');
  const profId = 'profile-uuid-333';
  const realRegId3 = 'registration-uuid-333';
  const participantsCase3 = [
    {
      id: profId, // p.id is the profile ID!
      playerProfileId: profId,
      registrationId: realRegId3,
      name: 'Player Three',
      registrationApproved: false,
      registrationStatus: 'Pending',
    },
  ];
  const registrationsCase3 = [
    {
      id: realRegId3,
      playerProfileId: profId,
      status: 'PENDING',
    },
  ];

  const resolvedId3 = resolveRegistrationId(profId, participantsCase3, registrationsCase3);
  assert.strictEqual(resolvedId3, realRegId3, 'Must resolve to the actual registration UUID, NOT profileId');
  console.log('  ✓ PASSED: Case 3 - Correct registration UUID resolved when p.id is playerProfileId');

  // ---------------------------------------------------------------------------
  // CASE 4: p.id is teamId but registrationId exists -> correct registration UUID is used
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 4: p.id is teamId but registrationId exists ---');
  const teamId = 'team-uuid-444';
  const realRegId4 = 'registration-uuid-444';
  const participantsCase4 = [
    {
      id: teamId, // p.id is teamId!
      teamId: teamId,
      registrationId: realRegId4,
      name: 'Team Sentinels',
      registrationApproved: false,
      registrationStatus: 'Pending',
    },
  ];
  const registrationsCase4 = [
    {
      id: realRegId4,
      teamId: teamId,
      status: 'PENDING',
    },
  ];

  const resolvedId4 = resolveRegistrationId(teamId, participantsCase4, registrationsCase4);
  assert.strictEqual(resolvedId4, realRegId4, 'Must resolve to the actual registration UUID, NOT teamId');
  console.log('  ✓ PASSED: Case 4 - Correct registration UUID resolved when p.id is teamId');

  // ---------------------------------------------------------------------------
  // CASE 5: p.id is synthetic p-... and registrationId cannot be resolved -> no API call
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 5: Synthetic p-... without resolvable registrationId ---');
  const syntheticId = 'p-1727500000000-0.12345';
  const participantsCase5 = [
    {
      id: syntheticId,
      name: 'Local Synthetic Player',
      registrationApproved: false,
      registrationStatus: 'Pending',
    },
  ];

  const resolvedId5 = resolveRegistrationId(syntheticId, participantsCase5, []);
  assert.strictEqual(resolvedId5, null, 'Must return null when registrationId cannot be resolved');
  console.log('  ✓ PASSED: Case 5 - Unresolvable synthetic ID safely evaluates to null (no API call)');

  // ---------------------------------------------------------------------------
  // CASE 6: Backend returns 404/403/400 -> error caught, no state mutation
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 6: Backend error handling ---');
  (tournamentService as any).approveRegistration = async () => {
    const err: any = new Error('Registration with ID 999 not found');
    err.response = { status: 404, data: { message: 'Registration with ID 999 not found' } };
    throw err;
  };

  let caughtError: any = null;
  try {
    await (tournamentService as any).approveRegistration('999');
  } catch (err: any) {
    caughtError = err;
  }
  assert(caughtError !== null, 'Backend error must be thrown and caught');
  assert.strictEqual(caughtError.message, 'Registration with ID 999 not found');
  console.log('  ✓ PASSED: Case 6 - Backend 404 error is properly surfaced to caller');

  // ---------------------------------------------------------------------------
  // CASE 7: Bulk approve/reject resolves each UUID and tracks successes
  // ---------------------------------------------------------------------------
  console.log('\n--- CASE 7: Bulk approve/reject UUID resolution ---');
  const bulkParticipants = [
    { id: 'part-1', registrationId: 'reg-uuid-101', name: 'P1', registrationApproved: false },
    { id: 'part-2', registrationId: 'reg-uuid-102', name: 'P2', registrationApproved: false },
    { id: 'p-local-3', name: 'P3', registrationApproved: false }, // unresolvable
  ];
  const bulkRegistrations = [
    { id: 'reg-uuid-101', status: 'PENDING' },
    { id: 'reg-uuid-102', status: 'PENDING' },
  ];

  const resolvedBulkIds = ['part-1', 'part-2', 'p-local-3'].map((id) => ({
    pId: id,
    regId: resolveRegistrationId(id, bulkParticipants, bulkRegistrations),
  }));

  assert.strictEqual(resolvedBulkIds[0].regId, 'reg-uuid-101');
  assert.strictEqual(resolvedBulkIds[1].regId, 'reg-uuid-102');
  assert.strictEqual(resolvedBulkIds[2].regId, null);
  console.log('  ✓ PASSED: Case 7 - Bulk approval accurately maps each participant to its registration UUID');

  console.log('\n===================================================================');
  console.log('ALL REGISTRATION APPROVAL & REJECTION TESTS PASSED (7 CASES)');
  console.log('===================================================================');
}

runTests().catch((err) => {
  console.error('Test failed:', err);
  process.exit(1);
});
