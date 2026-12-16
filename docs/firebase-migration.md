# BracTrac Cloud Migration (Version 2.0)
## Phase 23 — Cloud Foundation (Firebase Integration)

This document details the architectural migration plan for introducing Google Cloud/Firebase services as the new persistent cloud foundation for BracTrac, while maintaining 100% backward compatibility for clients running on local state.

---

## 1. System Architecture

To ensure zero downtime, absolute data preservation, and a risk-free rollout, BracTrac introduces a **Storage Abstraction Layer** between application state managers and the physical database.

```
       +---------------------------------------------+
       |             React Views & State             |
       +---------------------------------------------+
                              |
                              v
       +---------------------------------------------+
       |           Data Repositories                 |
       |  (Tournament, User, Team, Match Repository) |
       +---------------------------------------------+
                              |
                              v
       +---------------------------------------------+
       |             StorageProvider                 |
       |               (Interface)                   |
       +---------------------------------------------+
                /                           \
               /                             \
              v                               v
+-----------------------------+     +-------------------------------+
|    LocalStorageProvider     |     |       FirestoreProvider       |
|    (Default / Offline)      |     |     (Firebase Cloud Sync)     |
+-----------------------------+     +-------------------------------+
| - JSON state blob           |     | - Granular schemas            |
| - Zero API latency          |     | - Multi-tenant security rules |
| - Local storage browser     |     | - Real-time sync & triggers   |
+-----------------------------+     +-------------------------------+
```

---

## 2. Storage Providers & Abstraction Layer

The application operates on the standard `StorageProvider` interface defined in `/src/firebase/storageProvider.ts`. This interface enables runtime hot-swapping between client-only local storage and Firestore cloud storage.

### `StorageProvider` Interface

```typescript
export interface StorageProvider {
  name: string;
  saveState(state: any): Promise<boolean>;
  loadState(): Promise<any | null>;
  
  saveItem(collectionName: string, id: string, data: any): Promise<boolean>;
  getItem(collectionName: string, id: string): Promise<any | null>;
  deleteItem(collectionName: string, id: string): Promise<boolean>;
  listCollection(collectionName: string): Promise<any[]>;
}
```

### Providers
1. **`LocalStorageProvider` (Default Active Provider):**
   - Keeps the existing offline-first state machine entirely functional.
   - Ensures no existing participant or organizer data is lost.
   - Operates with zero network dependency.
2. **`FirestoreProvider` (Initial Cloud Delivery):**
   - Implements structured cloud collections with transactional document merges.
   - Saves monolithic states as high-availability global snapshots.

---

## 3. Database Collection Schema (Firestore)

To provide maximum query efficiency and schema compatibility with current models, Firestore collections are designed around existing application models:

### `users` Collection
- **Path:** `/users/{userId}`
- **Document Schema:**
  ```json
  {
    "id": "string",
    "name": "string",
    "email": "string",
    "avatarUrl": "string?",
    "role": "ORGANIZER | PLAYER",
    "wins": 0,
    "losses": 0,
    "tournamentsPlayedCount": 0,
    "updatedAt": "ISOString"
  }
  ```

### `teams` Collection
- **Path:** `/teams/{teamId}`
- **Document Schema:**
  ```json
  {
    "id": "string",
    "teamName": "string",
    "tag": "string?",
    "captainId": "string",
    "players": "Array<UserProfile>",
    "registrationApproved": true,
    "createdAt": "ISOString",
    "updatedAt": "ISOString"
  }
  ```

### `tournaments` Collection
- **Path:** `/tournaments/{tournamentId}`
- **Document Schema:**
  ```json
  {
    "id": "string",
    "name": "string",
    "game": "string",
    "format": "string (TournamentFormat)",
    "maxParticipants": 16,
    "isRegistrationOpen": false,
    "startDate": "ISOString",
    "description": "string",
    "status": "SETUP | LIVE | COMPLETED",
    "organizerName": "string",
    "ownerId": "string"
  }
  ```

### `matches` Collection
- **Path:** `/matches/{matchId}`
- **Document Schema:**
  ```json
  {
    "id": "string",
    "roundNumber": 1,
    "roundName": "string",
    "playerAId": "string?",
    "playerBId": "string?",
    "scoreA": 0,
    "scoreB": 0,
    "winnerAOrB": "A | B",
    "winnerId": "string",
    "status": "SCHEDULED | LIVE | COMPLETED"
  }
  ```

---

## 4. Authentication and Coexistence Strategy

Authentication relies on a parallel coexistence model during the foundation phase (Phase 23.1).

1. **Email / Password Support:** Firebase Auth is configured to support standard email/password authentication via `signInWithEmail` and `signUpWithEmail`.
2. **Zero Breaking Impact:** The existing Local-Auth mechanism inside BracTrac (checking `state.users` against raw/password combinations) remains the default operating model for client instances.
3. **Migration Helper Hook:**
   - Exposes `migrateLocalUserToFirebase(localUser, password)` inside `/src/firebase/auth.ts`.
   - On user login or explicit profile upgrade, local stats (wins/losses/tournaments) are consolidated and safely written to Firestore.

---

## 5. Offline Resiliency & Error Tolerance

Every Firebase call is wrapped in high-integrity try-catch blocks to guarantee the app never crashes under network degradation:
- **Offline Detection:** If Firestore is unreachable, queries catch warnings internally, print warnings to developers, and fall back safely.
- **Permission Defenses:** In the event of a Firestore permission failure, the active provider gracefully recovers without stalling the user thread.
- **Timeout Buffers:** Critical requests are run asynchronously to ensure zero UI freezes.

---

## 6. Phase 25 — Granular Cloud Sync & Real-Time Synchronization

Phase 25 introduces seamless, automatic cloud synchronization and robust offline fallbacks.

### A. Synchronization Architecture & Flow
```
+-------------------------------------------------------------+
|                      React Local State                      |
+-------------------------------------------------------------+
               |                                ^
               | (On Local Mod)                 | (On Snapshot Event)
               v                                |
+------------------------------+     +------------------------+
|   Selective Background Sync  |     |   Real-Time Listeners  |
|      (Compare & Write)       |     |     (onSnapshot)       |
+------------------------------+     +------------------------+
               |                                ^
               v                                |
+-------------------------------------------------------------+
|               Google Cloud Firestore Database               |
+-------------------------------------------------------------+
```

### B. Storage Provider Selection Rules
The application automatically hot-swaps data paths based on connectivity and session status:
- **Guest Users:** Default to `LocalStorageProvider`
- **Offline Users:** Fallback to `LocalStorageProvider` or cached offline transactions
- **Authenticated Online Users:** Direct read/write channel to `FirestoreProvider`

### C. Real-Time Listener Lifecycle Management
To maintain high performance and avoid excessive database reads, the app implements targeted, memoized listener pools:
1. **My Tournaments:** Subscribed via `query(tournaments, where("ownerId", "==", currentUser.id))`
2. **Active Live Tournaments:** Subscribed via `query(tournaments, where("status", "==", "Live"))`
3. **Viewed Tournament:** Direct document listener on `selectedTournamentId` (cleans up immediately when navigating away)
4. **Shared Collections:** Listeners on global `teams` and `users` to maintain profile/ranking consistency across tabs and clients

### D. Offline Queue & Local Caching Strategy
- All local state changes are buffered in browser `localStorage`.
- During offline periods, writes are safely queued and persisted.
- On regaining internet connectivity, the background sync compares local timestamps with remote state, deploying pending edits to Firestore under a deterministic **Last-Write-Wins (LWW)** model to guarantee zero data loss.

### E. Conflict Resolution & Subtle Notifications
- When remote database snapshots contain newer `updatedAt` records, they are merged into React state without page reloads.
- To prevent user disorientation, a subtle, non-intrusive floating sync toast matches standard UI colors and alerts users: *"Synced X tournament(s) in real-time."*

---

## 7. Migration Status & Roadmap

* **Phase 23 — Cloud Foundation:** Complete.
* **Phase 24 — Authentication Migration:** Complete.
* **Phase 25 (Current) — Granular Cloud Sync:** Complete (Automatic provider swapping, real-time listeners, offline queues, conflict resolution, and background sync engines are fully implemented).
* **Phase 26 — Cloud Storage Integration:** Complete (Resumable upload pipeline, client-side validation/compression, match evidence screenshots, real QR code generator, and high-res offline poster compiler).

---

## 8. Phase 26 — Cloud Media Management & Public Sharing

### A. Firebase Storage Architecture & Folders
All binaries are saved inside Google Cloud Storage buckets under deterministic path patterns:
- **User Avatars:** `avatars/{userId}/profile`
- **Team Logos:** `logos/teams/{teamId}/logo`
- **Tournament Banners:** `banners/tournaments/{tournamentId}/banner`
- **Organizer Logos:** `branding/tournaments/{tournamentId}/logo`
- **Match Screenshots:** `evidence/tournaments/{tournamentId}/matches/{matchId}/{timestamp}_{filename}`

### B. Upload Processing & Resilience Pipeline
To minimize upload failure rates and save cloud bandwidth, a unified client-side pipeline is executed before writing bytes to storage:
1. **Validation:** Checks matching MIME types (`image/jpeg`, `image/png`, `image/webp`) and enforces size constraints (up to 5MB for banners, 2MB for logos/avatars).
2. **Compression:** High-resolution user images are scaled dynamically down to standard limits while preserving the native aspect ratio via canvas scaling.
3. **Thumbnail Generation:** Compact, 128x128 pixel thumbnails are pre-rendered for square avatars and logos.
4. **Resumable Upload Execution:**
   - Employs Firebase's `uploadBytesResumable` API.
   - Provides granular percent-progress updates.
   - Supports instantaneous **Cancellation** tokens.
   - Triggers exponential backoff **Retry** logic on network disconnections.
5. **Data Binding:** Upon success, secure URL endpoints are generated and transactional Firestore edits write the URL properties into the corresponding tournament or user documents.

### C. Match Evidence Flow
Organizers and accredited referees can attach multiple screenshot files to active match records:
- **State Properties:**
  ```typescript
  export interface MatchScreenshot {
    id: string;
    url: string;
    uploadedBy: string;
    uploadedAt: string;
    fileName: string;
    fileSize: number;
  }
  ```
- **Security:** Storage Security Rules enforce that uploads are strictly authorized for authenticated administrators and referees, while read-access is granted globally to public spectators.

### D. Public Sharing Ecosystem
1. **Adaptive URL Schemas:** Public pages load with deep-linked URL parameters (`?tournamentId={id}`). If `register=true` is appended, the page deep-links directly to the participant registration form.
2. **QR Code Engine:** Leverages the `qrcode` library to generate real, device-readable dark slate QR code images. Users can toggle instantly between Tournament Spectator and Team Registration URLs, and download the resulting QR block as a PNG.
3. **High-Resolution Poster Renderer:** Utilizes `html2canvas` to render an offscreen-positioned CSS layout card, combining metadata specs, champion achievements, and the dynamic QR Code into a unified `600x900px` marketing poster downloaded directly by organizers.
