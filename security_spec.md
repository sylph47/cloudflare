# Security Specification: BracTrac Firestore Rules

This security specification details the critical data invariants, threat model ("Dirty Dozen" malicious payloads), and rules validation structure for the BracTrac application.

## 1. Data Invariants

1. **User Profile Isolation**: A user profile document (`/users/{userId}`) must only be writable (created or updated) by the owner of that profile (`request.auth.uid == userId`).
2. **Tournament Ownership**: A tournament (`/tournaments/{tournamentId}`) is owned by the organizer who created it. Only the owner/organizer (`ownerId`) can update or delete the tournament.
3. **Team Leadership**: A team (`/teams/{teamId}`) is managed by its captain (`captainId`). Only the captain can update or delete the team.
4. **Match Integrity**: Match outcomes (`/matches/{matchId}`) should only be reported/updated by players involved in the match, referees, or the tournament organizer.
5. **PII and Stats Isolation**: User profile modifications of sensitive fields (like role, or resetting wins/losses) must not be self-assignable by standard players to prevent privilege escalation or statistic spoofing.
6. **Temporal Consistency**: Immutable fields like `createdAt` must remain unchanged after creation, and `updatedAt` must match the server timestamp.

---

## 2. The "Dirty Dozen" Payloads (Threat Model)

The following malicious payloads must be blocked and return `PERMISSION_DENIED`:

### Payload 1: Profile Hijacking (Identity Spoofing)
An attacker attempts to write to another user's profile document.
```json
// Path: /users/victim_user_123
{
  "id": "victim_user_123",
  "name": "Attacker Spoofed Name",
  "email": "attacker@evil.com",
  "role": "ORGANIZER"
}
```

### Payload 2: Self-Assigned Role Escalation
A standard player attempts to upgrade their role to an organizer.
```json
// Path: /users/attacker_user_456
{
  "id": "attacker_user_456",
  "role": "ORGANIZER" // Attempting to change player role to organizer
}
```

### Payload 3: Spoofed Wins / Stats Injection
An attacker tries to inflate their wins directly.
```json
// Path: /users/attacker_user_456
{
  "id": "attacker_user_456",
  "wins": 9999, // Artificially inflating statistics
  "losses": 0
}
```

### Payload 4: Unauthenticated Profile Creation
An anonymous or unauthenticated client attempts to register a profile.
```json
// Path: /users/unauth_789
{
  "id": "unauth_789",
  "name": "Ghost",
  "email": "ghost@unauth.com"
}
```

### Payload 5: Tournament Hijacking (Foreign Organizer Update)
An unauthorized user attempts to modify tournament rules or bracket structure.
```json
// Path: /tournaments/pro_cup_2026
{
  "id": "pro_cup_2026",
  "ownerId": "legit_organizer",
  "name": "Defaced Tournament Name"
}
```

### Payload 6: Deleting Legitimate Tournaments
An attacker attempts to delete a tournament that they do not own.
```json
// Path: /tournaments/pro_cup_2026
// DELETE request sent by user "malicious_user"
```

### Payload 7: Team Captain Spoofing
An attacker attempts to take over a team by changing the captain ID.
```json
// Path: /teams/alpha_squad
{
  "id": "alpha_squad",
  "captainId": "attacker_user_uid" // Attempting to replace original captain
}
```

### Payload 8: Match Outcome Forgery
An external user with no connection to a match tries to input scores.
```json
// Path: /matches/round-1-match-5
{
  "id": "round-1-match-5",
  "playerAId": "player_1",
  "playerBId": "player_2",
  "scoreA": 10,
  "scoreB": 0,
  "winnerId": "player_1"
}
```

### Payload 9: Creation of Orphaned Tournaments
Creating a tournament without specifying the user as owner.
```json
// Path: /tournaments/orphan_cup
{
  "id": "orphan_cup",
  "ownerId": "victim_uid" // Spoofed owner
}
```

### Payload 10: State Bypass (Overwriting Completed Tournaments)
Attempting to edit a tournament that has been marked as Completed.
```json
// Path: /tournaments/finished_cup
{
  "id": "finished_cup",
  "status": "Completed",
  "name": "Changing name of completed tournament"
}
```

### Payload 11: Bulk Read Scraping (Blanket Reads)
An unauthenticated or unauthorized actor attempts to pull all personal information without filtering.
```json
// GET /users (without authentication)
```

### Payload 12: Injection of Massive String Fields (Wallet Exhaustion)
An attacker tries to inject a huge string of junk data to exhaust Firestore quota.
```json
// Path: /test/connection
{
  "payload": "A".repeat(1000000) // 1MB payload to connection test
}
```

---

## 3. Test Runner Design

For verification, here is the structural test suite design `firestore.rules.test.ts` representing our security assertions.

```typescript
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";

// The test runner verifies that all "Dirty Dozen" malicious payloads are rejected with PERMISSION_DENIED.
// 1. Unauthenticated writes to profiles must fail.
// 2. Modifying another user's profile must fail.
// 3. Modifying another organizer's tournament must fail.
// 4. Updating a team captainId by a non-captain must fail.
// 5. Match outcome hijacking by a non-participant/non-organizer must fail.
```
