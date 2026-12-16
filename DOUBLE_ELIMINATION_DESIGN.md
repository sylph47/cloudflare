# BracTrac v1.1: Double Elimination Architecture Design Blueprint

This document defines the complete system architecture, data models, routing tables, bracket generation algorithms, state machines, and edge-case handling required to implement fully featured **Double Elimination** support in BracTrac v1.1. It preserves 100% of the existing single-elimination functionality and UI layout standards, laying down a highly testable, data-driven framework.

---

## 1. Grand Final Reset Option

To satisfy different tournament operational needs, BracTrac v1.1 will support two distinct Grand Final formats. This option is configured at tournament creation and saved inside the Tournament model.

### Option A: True Double Elimination (Default)
In True Double Elimination, a participant must lose twice to be eliminated.
* **Grand Final Match 1 (`GF-M1`)**: The Winners Bracket Champion plays the Losers Bracket Champion.
* **If Winners Bracket Champion wins `GF-M1`**: They have zero losses. The tournament is immediately complete.
* **If Losers Bracket Champion wins `GF-M1`**: Both teams now have exactly one loss. This triggers an automatic **Grand Final Reset**, unlocking **Grand Final Match 2 (`GF-M2`)**.
* **Grand Final Match 2 (`GF-M2`)**: The ultimate reset match. The winner of `GF-M2` is crowned the Tournament Champion, and the loser becomes the Runner-Up.

### Option B: Single Grand Final
For shorter schedules or venue constraints, organizers can disable the reset match.
* **Grand Final Match 1 (`GF-M1`)**: The Winners Bracket Champion plays the Losers Bracket Champion.
* **Outcome**: The winner of `GF-M1` immediately becomes the Tournament Champion, even if it is the Winners Bracket Champion's first loss. No reset match (`GF-M2`) is scheduled.

### Database Schema Extension (Tournament Model)
```typescript
export type GrandFinalFormat = 'single' | 'reset';

export interface Tournament {
  id: string;
  name: string;
  sport: string;
  format: TournamentFormat; // 'single_elimination' | 'double_elimination' | 'swiss' | 'group_stage'
  status: TournamentStatus;  // 'setup' | 'live' | 'completed'
  grandFinalFormat: GrandFinalFormat; // 'single' (Option B) or 'reset' (Option A)
  teams: Team[];
  rounds: Round[];
  champion?: string;          // Team ID of winner
  runnerUp?: string;          // Team ID of runner-up
  placements?: Placements;    // Extended team placement list
  ownerId: string;
  createdAt: string;
}
```

---

## 2. Match ID Convention

Instead of relying on unstable nested array indexes or round-relative match indices, every single match in a Double Elimination bracket will be indexed using a globally unique, human-readable, and predictable **Match ID string**.

### Standardized Format:
* **Winners Bracket**: `WB-R{round}-M{index}` (e.g., `WB-R1-M1`, `WB-R2-M4`)
* **Losers Bracket**: `LB-R{round}-M{index}` (e.g., `LB-R1-M1`, `LB-R3-M2`)
* **Grand Final 1**: `GF-M1`
* **Grand Final Reset**: `GF-M2`

### Why This Simplifies Engineering:
1. **Deterministic Routing**: Match propagation can be defined as static key-value pairs mapping `SourceMatchID` to `TargetMatchID`, rendering propagation code robust and highly maintainable.
2. **Simplified Undo/Reset**: Reverting a match requires only clearing its specific ID and recursively tracing any matches that list this ID as their source (`slotAFromMatchId` or `slotBFromMatchId`).
3. **Traceable Logs**: Event logs and debugging states can clearly report: `[Rule Engine] WB-R1-M1 completed. Propagated Winner to WB-R2-M1 and Loser to LB-R1-M1.`
4. **Flawless Persistence**: Local storage snapshots and JSON backups can store match records in flat, ID-keyed objects, preventing serialization arrays from falling out of sync.

---

## 3. Data-Driven Routing Tables

Rather than using complex procedural nested loops and conditional switch logic, the tournament propagation rules are entirely data-driven. A static routing table maps every Winners and Losers match to its respective winner and loser target.

### Routing Types:
```typescript
interface RoutingTarget {
  matchId: string;              // Destination Match ID
  slot: 'playerA' | 'playerB';  // Target slot
}

interface MatchRoute {
  matchId: string;
  winnerTarget: RoutingTarget;
  loserTarget?: RoutingTarget;  // Undefined for Losers Bracket (leads to elimination)
}
```

### Complete 8-Player Double Elimination Routing Table:

| Source Match ID | Winner Destination | Winner Slot | Loser Destination | Loser Slot | Placement on Loss |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **WB-R1-M1** | `WB-R2-M1` | `playerA` | `LB-R1-M1` | `playerA` | — |
| **WB-R1-M2** | `WB-R2-M1` | `playerB` | `LB-R1-M1` | `playerB` | — |
| **WB-R1-M3** | `WB-R2-M2` | `playerA` | `LB-R1-M2` | `playerA` | — |
| **WB-R1-M4** | `WB-R2-M2` | `playerB` | `LB-R1-M2` | `playerB` | — |
| **WB-R2-M1** | `WB-R3-M1` | `playerA` | `LB-R2-M2` | `playerB` *(Cross)* | — |
| **WB-R2-M2** | `WB-R3-M1` | `playerB` | `LB-R2-M1` | `playerB` *(Cross)* | — |
| **WB-R3-M1** | `GF-M1` | `playerA` | `LB-R4-M1` | `playerB` | — |
| **LB-R1-M1** | `LB-R2-M1` | `playerA` | Eliminated | — | **7th - 8th** |
| **LB-R1-M2** | `LB-R2-M2` | `playerA` | Eliminated | — | **7th - 8th** |
| **LB-R2-M1** | `LB-R3-M1` | `playerA` | Eliminated | — | **5th - 6th** |
| **LB-R2-M2** | `LB-R3-M1` | `playerB` | Eliminated | — | **5th - 6th** |
| **LB-R3-M1** | `LB-R4-M1` | `playerA` | Eliminated | — | **4th Place** |
| **LB-R4-M1** | `GF-M1` | `playerB` | Eliminated | — | **3rd Place** |
| **GF-M1** (WB wins) | Tournament Over | — | — | — | **2nd / 1st** |
| **GF-M1** (LB wins) | If Reset: `GF-M2` | `playerA` | If Reset: `GF-M2` | `playerB` | — |
| **GF-M2** | Tournament Over | — | — | — | **1st / 2nd** |

*Note on Loser Cross-Routing: Losers from WB-R2 are cross-routed into LB-R2 (WB-R2-M1 loser goes to LB-R2-M2; WB-R2-M2 loser goes to LB-R2-M1). This prevents players who faced each other in WB Round 1 from immediately playing an elimination rematch in the Losers Bracket.*

---

## 4. Final Placements Calculation

Unlike Single Elimination which only identifies the Champion and Runner-Up clearly, Double Elimination maps final placements mathematically based on the exact round of the Losers Bracket in which a team is eliminated.

### Placement Mapping Logic:
When a match is finalized, the loser is assigned a placement slot based on the match's round:
* **1st Place (Champion)**: Winner of the final Grand Final match (`GF-M1` if WB Champion wins, or `GF-M2` in a reset scenario).
* **2nd Place (Runner-Up)**: Loser of the final Grand Final match.
* **3rd Place**: Loser of the Losers Bracket Finals (`LB-R4-M1` in an 8-player bracket).
* **4th Place**: Loser of the Losers Bracket Semifinals (`LB-R3-M1` in an 8-player bracket).
* **5th–6th Place**: Losers of Losers Bracket Round 2 (`LB-R2-M1` and `LB-R2-M2` in an 8-player bracket).
* **7th–8th Place**: Losers of Losers Bracket Round 1 (`LB-R1-M1` and `LB-R1-M2` in an 8-player bracket).

### TypeScript Representation:
```typescript
export interface Placements {
  first: string;            // Team ID
  second: string;           // Team ID
  third: string;            // Team ID
  fourth?: string;          // Team ID
  fifthSixth?: string[];    // Array of 2 Team IDs
  seventhEighth?: string[]; // Array of 2 Team IDs
  ninthTwelfth?: string[];  // Array of 4 Team IDs (for 16+ player brackets)
}
```

---

## 5. BYE Seeding & Propagation Strategy

If the participant count $N$ is not an exact power of two, the bracket generator pads the bracket to the nearest power of two $2^k \ge N$. Matches in Winners Bracket Round 1 (`WB-R1`) with missing participants are treated as **BYEs**.

### 5.1 BYE Propagation Rules:
1. **Winners Bracket Promotion**: Any team matched against a `BYE` in `WB-R1` receives an automatic walkover. Their match is recorded as `status: 'completed'` with a score of `1-0` (or sport default). The team is immediately propagated to `WB-R2`.
2. **Losers Bracket Suppression**: Since the advancing team did not play a match and no opponent existed, **no losing team drops into the Losers Bracket**.
3. **Losers Bracket BYE Propagation**:
   * The destination Losers Bracket match (`LB-R1`) is pre-filled with a `BYE` placeholder.
   * If an active player drops into that `LB-R1` slot later, they immediately receive an automatic walkover victory and propagate to `LB-R2`. This prevents active players from waiting on nonexistent matches.

### 5.2 Specific Seeding & Propagation Profiles:

#### 5 Participants (8-Node Bracket, 3 BYEs):
* **WB Matches**:
  * `WB-R1-M1`: Seed 1 vs BYE $\rightarrow$ Seed 1 advances to `WB-R2-M1`. No loser drops to `LB-R1-M1`.
  * `WB-R1-M2`: Seed 4 vs Seed 5 $\rightarrow$ Winner to `WB-R2-M1`, Loser to `LB-R1-M1` slot B.
  * `WB-R1-M3`: Seed 2 vs BYE $\rightarrow$ Seed 2 advances to `WB-R2-M2`. No loser drops to `LB-R1-M2`.
  * `WB-R1-M4`: Seed 3 vs BYE $\rightarrow$ Seed 3 advances to `WB-R2-M2`. No loser drops to `LB-R1-M2`.
* **Losers Bracket Flow**:
  * `LB-R1-M1` holds a BYE in slot A and the loser of Seed 4 vs Seed 5 in slot B.
  * Since slot A is a BYE, the loser of Seed 4 vs Seed 5 is awarded an automatic walkover and immediately propagates to `LB-R2-M1` as an active contender.

#### 6 Participants (8-Node Bracket, 2 BYEs):
* **WB-R1-M1**: Seed 1 vs BYE $\rightarrow$ Seed 1 advances to `WB-R2-M1`.
* **WB-R1-M2**: Seed 4 vs Seed 5 $\rightarrow$ Winner to `WB-R2-M1`, Loser to `LB-R1-M1` (Slot B).
* **WB-R1-M3**: Seed 2 vs BYE $\rightarrow$ Seed 2 advances to `WB-R2-M2`.
* **WB-R1-M4**: Seed 3 vs Seed 6 $\rightarrow$ Winner to `WB-R2-M2`, Loser to `LB-R1-M2` (Slot B).
* **Losers Bracket Flow**:
  * Both `LB-R1-M1` and `LB-R1-M2` have BYEs in Slot A.
  * The losers of `WB-R1-M2` and `WB-R1-M4` automatically propagate to `LB-R2-M1` and `LB-R2-M2` without waiting.

#### 7 Participants (8-Node Bracket, 1 BYE):
* **WB-R1-M1**: Seed 1 vs BYE $\rightarrow$ Seed 1 advances to `WB-R2-M1`.
* All other matches (`WB-R1-M2`, `M3`, `M4`) are fully populated.
* The loser of `WB-R1-M2` drops to `LB-R1-M1` (Slot B), which has a BYE in Slot A $\rightarrow$ instantly advances to `LB-R2-M1`.

#### 13 Participants (16-Node Bracket, 3 BYEs):
* Seeds 1, 2, and 3 are assigned BYEs in `WB-R1`. They advance directly to `WB-R2`.
* Their non-existent opponents result in three corresponding BYE routes in `LB-R1`. Contenders dropping from `WB-R1` into those routes receive immediate walkovers into `LB-R2`.

#### 24 Participants (32-Node Bracket, 8 BYEs):
* Seeds 1 through 8 receive BYEs in `WB-R1` and advance to `WB-R2`.
* The 8 corresponding matches in the first round of the Losers Bracket are automatically resolved, routing players directly into `LB-R2`.

---

## 6. State Machine Workflow

The tournament state transitions in a strict, secure progression managed by the organizer's actions.

```
          ┌──────────────┐
          │    SETUP     │ ◄─── (Select Participants, Configure Format & Grand Final Settings)
          └──────┬───────┘
                 │
                 ▼  Generate Bracket (Inject Seeds & Process Auto-BYEs)
          ┌──────────────┐
          │     LIVE     │ ◄─── (Input Scores, Validate Rule limits, Undo / Edit scores)
          └──────┬───────┘
                 │
                 ▼  All Winners Bracket, Losers Bracket, & Grand Final Matches Resolved
          ┌──────────────┐
          │  COMPLETED   │ ◄─── (Lock Brackets, Save Final Placements, Declare Champion)
          └──────────────┘
```

### Transition Safeguards:
1. **SETUP $\rightarrow$ LIVE**: Forbidden unless there are at least 4 participants. Automatically inserts walkovers for all initial BYE matches.
2. **LIVE $\rightarrow$ COMPLETED**: Triggers when all scheduled matches in Winners, Losers, and active Grand Final slots have a status of `completed`. Computes the final rankings and locks edit controls for non-organizers.

---

## 7. Rollback & Modification Mechanics (Edit & Undo)

Editing scores post-facto or using the **Undo** utility requires cascading state cleanups to protect the integrity of the tournament tree.

### 7.1 Edit Cascade Logic
When an organizer edits a previously completed match score:
1. **Check Downstream Dependents**: Identify if any subsequent match that relies on this match's winner or loser has already been played.
2. **Warning Interdiction**: If dependent downstream matches are active or completed, interrupt the action and display a prominent modal warning:
   > *"Editing this score will reset all subsequent matches downstream. Do you want to proceed?"*
3. **Recursive Cascade Reset**: If confirmed, recursively traverse the downstream routing targets and clear their states:
   * Revert `status` to `'scheduled'`.
   * Clear `scoreA`, `scoreB`, and `winnerId`.
   * Clear `playerA` or `playerB` team references depending on the source slot.

### 7.2 Undo Match Logic
The "Undo Match" action clears a completed match and rolls back the bracket state safely:
1. Revert the targeted Match ID status to `'scheduled'` (or `'live'`).
2. Wipe the score values (`scoreA = null`, `scoreB = null`, `winnerId = null`, `loserId = null`).
3. Locate the destination matches using the routing table and remove the team names from those slots.
4. If the match was a Grand Final match, delete any generated `GF-M2` node and revert the tournament status from `completed` to `live`.

---

## 8. Implementation Phases

To ensure stability, avoid regression, and maintain a functional application at every step, the implementation will roll out in six highly focused, sequential phases:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│  PHASE 1: 4-Player Double Elimination (Core winners/losers routing loop)    │
│                                  │                                          │
│                                  ▼                                          │
│  PHASE 2: 8-Player & 16-Player Extensions (Full cross-routing rules)        │
│                                  │                                          │
│                                  ▼                                          │
│  PHASE 3: Grand Final Reset (True vs. Single Grand Final configuration)     │
│                                  │                                          │
│                                  ▼                                          │
│  PHASE 4: Seeding & BYEs (Handling odd team sizes: 5, 6, 7, 13, 24, etc.)   │
│                                  │                                          │
│                                  ▼                                          │
│  PHASE 5: Recursive Edit/Undo Cascade Engine (Data integrity defense)       │
│                                  │                                          │
│                                  ▼                                          │
│  PHASE 6: Responsive Multi-Tab Bracket UI (Desktop/Mobile pane viewports)   │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 9. Testing Matrix & Verification Blueprint

The following test scenarios must be fully verified before declaring Version 1.1 production-ready:

### 9.1 Functional Pathways
* **TC-01: Winners Bracket Progression**: Verify that winners of `WB-R1-M1` and `WB-R1-M2` move to `WB-R2-M1` as Slot A and Slot B respectively.
* **TC-02: Losers Bracket Dropping**: Verify that losers of `WB-R1-M1` and `WB-R1-M2` drop to `LB-R1-M1` as Slot A and Slot B respectively.
* **TC-03: Losers Bracket Cross-Routing**: Verify that the loser of `WB-R2-M1` is cross-routed to `LB-R2-M2` (Slot B), and the loser of `WB-R2-M2` is cross-routed to `LB-R2-M1` (Slot B).
* **TC-04: True Grand Final Reset (Option A)**:
  * Complete `GF-M1` with the Losers Bracket Champion winning.
  * Verify that `GF-M2` is automatically generated, scheduled, and rendered.
  * Verify that completing `GF-M2` successfully finishes the tournament.
* **TC-05: Single Grand Final (Option B)**:
  * Configure tournament with Single Grand Final format.
  * Complete `GF-M1` with the Losers Bracket Champion winning.
  * Verify that the tournament immediately completes with the LB Champion in 1st Place. No `GF-M2` is scheduled.

### 9.2 Edge Cases & Data Integrity
* **TC-06: BYE Seeding (5 Participants)**: Verify that Seed 1, 2, and 3 receive BYEs in Winners Bracket Round 1, automatically advance to Round 2, and do not drop ghost losers into the Losers Bracket.
* **TC-07: BYE Seeding (13 Participants)**: Verify that 3 BYE slots are created in the 16-player bracket, and their corresponding positions in the Losers Bracket auto-advance players.
* **TC-08: Downstream Edit Cascade**: Complete a bracket. Edit the score of `WB-R1-M1`. Verify that a warning appears, and upon confirmation, all subsequent dependent matches are reset to `'scheduled'`.
* **TC-09: Undo Grand Final Match**: Undo `GF-M1` after the LB Champion wins. Verify that `GF-M2` is removed from the schedule, and the tournament status returns to `live`.

### 9.3 Platform & UI Experience
* **TC-10: Browser Refresh & Local Persistence**: Complete multiple matches. Reload the browser tab. Verify that all completed scores, active match lineups, and selected settings (e.g., Grand Final Format) remain perfectly intact.
* **TC-11: Backup Export/Import**: Export the active double elimination tournament state to a local JSON backup file. Import it back and verify all match results, brackets, and placements are fully restored.
* **TC-12: Organizer Role Permissions**: Log in as a Player. Verify that match edit/undo buttons are completely hidden. Log in as the Tournament Owner and verify all editing tools are restored.
* **TC-13: Mobile Viewport Optimization**: Scale the screen to mobile width (375px). Verify that the segmented tab controls allow smooth toggling between Winners, Losers, and Standing views without text truncation or layout overflows.
