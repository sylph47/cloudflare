/**
 * Verification test suite for single-role referee simplification and legacy role compatibility.
 */

import { formatOfficialRole, normalizeOfficialRole } from '../src/utils/officialAssignments';
import { officialService } from '../src/services/api/official.service';

let totalTests = 0;
let passedTests = 0;

function assert(condition: boolean, message: string) {
  totalTests++;
  if (condition) {
    passedTests++;
    console.log(`  ✓ ${message}`);
  } else {
    console.error(`  ✗ FAILED: ${message}`);
    process.exitCode = 1;
  }
}

async function run() {
  console.log('================================================================');
  console.log('REFEREE SINGLE-ROLE SIMPLIFICATION & COMPATIBILITY TEST SUITE');
  console.log('================================================================');

  console.log('\n[1] Testing Role Normalization for Legacy and Custom Roles:');
  assert(formatOfficialRole('REFEREE') === 'Referee', 'Standard REFEREE formats to "Referee"');
  assert(formatOfficialRole('referee') === 'Referee', 'Lower-case referee formats to "Referee"');
  assert(formatOfficialRole('MAIN_REFEREE') === 'Referee', 'Legacy MAIN_REFEREE formats to "Referee"');
  assert(formatOfficialRole('HEAD_REFEREE') === 'Referee', 'Legacy HEAD_REFEREE formats to "Referee"');
  assert(formatOfficialRole('ASSISTANT_REFEREE') === 'Referee', 'Legacy ASSISTANT_REFEREE formats to "Referee"');
  assert(formatOfficialRole('LINE_JUDGE') === 'Referee', 'Legacy LINE_JUDGE formats to "Referee"');
  assert(formatOfficialRole('TABLE_OFFICIAL') === 'Referee', 'Legacy TABLE_OFFICIAL formats to "Referee"');
  assert(formatOfficialRole('Main Referee') === 'Referee', 'Legacy string "Main Referee" formats to "Referee"');
  assert(formatOfficialRole('Head Referee') === 'Referee', 'Legacy string "Head Referee" formats to "Referee"');
  assert(formatOfficialRole('Assistant Referee') === 'Referee', 'Legacy string "Assistant Referee" formats to "Referee"');
  assert(formatOfficialRole('Line Judge') === 'Referee', 'Legacy string "Line Judge" formats to "Referee"');
  assert(formatOfficialRole('Table Official') === 'Referee', 'Legacy string "Table Official" formats to "Referee"');
  assert(formatOfficialRole(null) === 'Referee', 'Null role formats to "Referee"');
  assert(formatOfficialRole(undefined) === 'Referee', 'Undefined role formats to "Referee"');
  assert(formatOfficialRole('') === 'Referee', 'Empty string role formats to "Referee"');

  console.log('\n[2] Testing Non-Referee Organizer & Admin Role Preservation:');
  assert(formatOfficialRole('ORGANIZER') === 'Tournament Organizer', 'ORGANIZER role formats to "Tournament Organizer"');
  assert(formatOfficialRole('TOURNAMENT_ORGANIZER') === 'Tournament Organizer', 'TOURNAMENT_ORGANIZER formats to "Tournament Organizer"');
  assert(formatOfficialRole('ORGANIZER_MANAGED') === 'Organizer-Managed', 'ORGANIZER_MANAGED formats to "Organizer-Managed"');
  assert(formatOfficialRole('ADMIN') === 'Admin', 'ADMIN role formats to "Admin"');
  assert(formatOfficialRole('SUPER_ADMIN') === 'Admin', 'SUPER_ADMIN role formats to "Admin"');
  assert(normalizeOfficialRole === formatOfficialRole, 'normalizeOfficialRole is an alias of formatOfficialRole');

  console.log('\n[3] Testing Official Service DTO Normalization with Legacy Roles:');
  const legacyOfficialRaw = {
    id: 'to-legacy-1',
    userId: 'user-legacy-1',
    name: 'Legacy Chief Ref',
    role: 'HEAD_REFEREE',
    status: 'AVAILABLE',
    certificationLevel: 'National',
    rating: 4.8,
  };
  const normalized = officialService.normalizeOfficial(legacyOfficialRaw);
  assert(normalized.name === 'Legacy Chief Ref', 'Preserves official display name');
  assert(normalized.role === 'Referee', 'Normalizes legacy HEAD_REFEREE role to "Referee"');
  assert(normalized.status === 'Available', 'Normalizes status to "Available"');
  assert(normalized.performanceRating === 4.8, 'Preserves rating');

  const legacyTableOfficialRaw = {
    id: 'to-legacy-2',
    userId: 'user-legacy-2',
    name: 'Table Judge',
    role: 'TABLE_OFFICIAL',
    status: 'BUSY',
  };
  const normalized2 = officialService.normalizeOfficial(legacyTableOfficialRaw);
  assert(normalized2.role === 'Referee', 'Normalizes legacy TABLE_OFFICIAL role to "Referee"');
  assert(normalized2.status === 'Busy', 'Normalizes status to "Busy"');

  console.log('\n[4] Testing Invitation Service Single-Role Defaults:');
  // Check that invitations format roles accurately
  const mockInvite = {
    id: 'inv-1',
    tournamentId: 't-1',
    name: 'New Invitee',
    role: 'REFEREE',
    status: 'PENDING' as const,
    inviteCode: 'REF-1234',
    expiresAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  assert(formatOfficialRole(mockInvite.role) === 'Referee', 'Invite with REFEREE displays as "Referee"');

  const mockLegacyInvite = {
    id: 'inv-2',
    tournamentId: 't-1',
    name: 'Legacy Invitee',
    role: 'MAIN_REFEREE',
    status: 'PENDING' as const,
    inviteCode: 'REF-5678',
    expiresAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  assert(formatOfficialRole(mockLegacyInvite.role) === 'Referee', 'Invite with legacy MAIN_REFEREE displays as "Referee"');

  console.log('\n==================================================');
  console.log(`TOTAL TESTS: ${totalTests} | PASSED: ${passedTests} | FAILED: ${totalTests - passedTests}`);
  console.log('==================================================');

  if (totalTests !== passedTests) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Fatal error in tests:', err);
  process.exit(1);
});
