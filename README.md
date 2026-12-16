# BracTrac 🏆

BracTrac is a modern, responsive, and robust offline-first tournament management application. Engineered with React, TypeScript, and Tailwind CSS v4, BracTrac facilitates rapid registration, automatic seeding, live interactive brackets (Single and Double Elimination, Round Robin, Swiss, and Group Stage + Playoffs), and robust score reporting.

Designed as a polished release candidate, BracTrac includes an in-app automated test suite, state-of-the-art match routing systems, and resilient local persistence with cross-tab synchronization.

---

## 🚀 Key Features

### 1. Advanced Tournament Formats
* **Single Elimination**: Auto-generated brackets, centered champion node, and standard placement determination.
* **Double Elimination**: Supported for 4, 8, 16, and 32 participants.
  * **Option A: True Double Elimination**: If the Losers Bracket Champion wins Grand Final Match 1, an automatic reset match (Grand Final Match 2) is scheduled.
  * **Option B: Single Grand Final**: For condensed schedules; the winner of Grand Final Match 1 takes the tournament.
  * **Losers Cross-Routing**: Prevents early round rematches in the losers bracket.
* **Round Robin & Swiss**: Balanced league schedules with automated pairings.
* **Group Stage + Playoffs**: Divides participants into groups, calculates standings dynamically, and seeds a single-elimination playoff bracket automatically.

### 2. Multi-Sport & Esports Presets
* Pre-configured scoring rules and default formats for disciplines:
  * **Sports**: Soccer, Tennis, Basketball, Chess, Table Tennis.
  * **Esports**: Valorant, League of Legends, Counter-Strike, Rocket League.
* Automatic enforcement of series lengths (BO1, BO3, BO5, Single Match).

### 3. Smart Seeding & BYE Management
* Auto-calculates brackets to the nearest power of two.
* Padds brackets with BYE nodes.
* **Automatic BYE Propagation**: Promotes opponents of BYE participants in Winners Round 1 instantly, and suppresses phantom losses in the Losers Bracket.

### 4. Interactive Match Reporting & Rolling Back (Undo/Edit)
* Polish-designed match reporting dialog with game-by-game results and referee assignment.
* **Cascading Edit Rollback**: Editing a previously completed match triggers a recursive downstream cleanup, resetting dependent matches back to scheduled while prompting organizers with a safety warning.
* **Undo Match**: Clear match scores and revert downstream slots instantly.

### 5. Seamless Firebase Cloud Sync & Offline-First Reliability
* **Dual-Engine Persistence**: Integrates with **Google Cloud Firebase (Auth, Firestore, Storage)** for real-time cloud synchronization, while maintaining full offline-first capabilities.
* **Auto-Fallback to Local Storage**: If Firebase keys are not configured or the network drops, the database seamlessly switches to LocalStorage to protect the user's current session progress.
* **Cross-Tab Synchronization**: Changes in one browser tab automatically sync to other tabs without reloading, accompanied by an elegant notification.

### 6. CSV Import & JSON Backups
* Import tournament participant lists instantly from CSV files.
* Export the entire application state as a single JSON file, or generate fully **encrypted, security-keyed backup files** from the Admin Console.

### 7. Operational Admin Dashboard
* Accessible by users with the **Organizer** role.
* Displays dynamic data-visualization charts.
* Features full security logging (Audit Logs), performance/health diagnostics, and safe database restore tools protected by confirmation overrides.

### 8. In-App Test Runner
* Built-in **Tests** panel executing 100+ assertions (Single/Double Elimination, Propagation, Swiss pairing, performance tests, and regression scenarios) in under 5ms with real-time logging.

---

## 🛠 Tech Stack

* **Frontend Framework**: React 19 (Functional components & hooks)
* **Language**: TypeScript (Strict type safety, explicit standard enums)
* **Database & Auth**: Google Cloud Firestore & Firebase Auth (dynamic env loading with stubs)
* **Storage**: Firebase Cloud Storage (resumable screenshot and asset uploads)
* **Styling**: Tailwind CSS v4 (with native imports and CSS variables)
* **Icons**: Lucide React
* **Animations**: Motion (framer-motion)
* **Bundler & Dev Server**: Vite 6

---

## 📐 Architecture & Deployment Guides

For detailed setup, administration, and technical design information, refer to the official guides:
* **[Deployment Guide](docs/DEPLOYMENT.md)**: Steps to compile, configure, and host BracTrac in production.
* **[Firebase Setup Guide](docs/FIREBASE_SETUP.md)**: Setting up authentication, databases, and buckets.
* **[Security Guide](docs/SECURITY.md)**: Detailed overview of rules, size-limits, and input validations.
* **[Backup & Disaster Recovery Guide](docs/BACKUP.md)**: Handling plaintext and encrypted state snapshots.
* **[Administrator Guide](docs/ADMINISTRATOR.md)**: Guide for tournament operators using the Admin Console.
* **[Technical Architecture](docs/ARCHITECTURE.md)**: Code layout and pattern overview.
* **[Troubleshooting Guide](docs/TROUBLESHOOTING.md)**: Diagnosing and fixing connectivity/permission errors.

---

## 📐 Architecture Design

BracTrac operates on a highly structured **single-source-of-truth state container** located in `src/App.tsx`. All user profiles, teams, and tournament layouts are kept in an immutable object typed as `BracTracState`.

### 1. Core Data Models (`src/types.ts`)
* `Tournament`: The root document containing metadata, participant lists, rounds, and group stage details.
* `Match`: Tracks status, player identities, game-by-game scores, and downstream routing keys (`nextMatchId`, `losersNextMatchId`, etc.).
* `UserProfile`: Distinct structures for players and organizers containing historical statistics.

### 2. Data-Driven Match Routing
Instead of hardcoded loops, BracTrac routes participants using static data-driven transition maps. A match reports its success, and `propagateAdvancements` evaluates the routing properties to push the winner/loser to the next stage slot (Slot A or Slot B).

### 3. Safe State Lifecycle
```
     ┌──────────────┐
     │    SETUP     │  ◄─── (Registration, CSV Import, Seeding Rules)
     └──────┬───────┘
            │
            ▼  Generate Bracket (BYEs inserted & automated walkovers completed)
     ┌──────────────┐
     │     LIVE     │  ◄─── (Input Scores, Undo Matches, Downstream Rollback)
     └──────┬───────┘
            │
            ▼  All matches resolved
     ┌──────────────┐
     │  COMPLETED   │  ◄─── (Champion declared, Placements assigned, state locked)
     └──────────────┘
```

---

## 📂 Project Structure

```
├── .env.example
├── CHANGELOG.md               # Version history and releases
├── DOUBLE_ELIMINATION_DESIGN.md # Deep architectural blueprint for Double Elimination
├── index.html                 # Browser entry point
├── package.json               # Scripts & dependencies
├── src/
│   ├── App.tsx                # Main entry point and state container
│   ├── index.css              # Global styles, fonts, scrollbars
│   ├── types.ts               # Core domain interfaces and enums
│   ├── components/            # Extracted UI Views & Panels
│   │   ├── BracketView.tsx
│   │   ├── Header.tsx
│   │   ├── LoginAuth.tsx
│   │   ├── MatchDetailsModal.tsx
│   │   ├── OrganizerDashboard.tsx
│   │   ├── PlayerDashboard.tsx
│   │   ├── ProfileModal.tsx
│   │   ├── PublicHub.tsx
│   │   ├── PublicTournamentPage.tsx
│   │   ├── TeamDashboard.tsx
│   │   ├── TestRunnerDashboard.tsx
│   │   ├── TournamentAnalyticsTab.tsx
│   │   └── TournamentDetails.tsx
│   ├── utils/                 # Algorithms, permission checks, and rules
│   │   ├── bracketGenerator.ts
│   │   ├── engineValidator.ts
│   │   ├── featureFlags.ts
│   │   ├── gameRules.ts
│   │   └── permissionService.ts
│   └── tests/                 # Complete Automated QA Suite
```

---

## 🔒 Database & Session Options

* **Production Cloud Mode**: Fully backed by Google Cloud Firestore and Firebase Authentication, offering real-time multi-user synchronization and strict security rules.
* **Offline Fallback Mode**: If environment configurations are not present, BracTrac operates locally within `localStorage`. Sessions are saved securely in the browser and will automatically migrate to the cloud upon user registration when online.

---

## 📈 Version 1.1 Stabilization Release
BracTrac is currently classified as a **Stable Release Candidate**. Every core workflow, mathematical routing table, and boundary state has been thoroughly audited and validated via end-to-end automated regression testing.
