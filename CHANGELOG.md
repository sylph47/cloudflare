# Changelog

All notable changes to the **BracTrac** project will be documented in this file.

---

## [v1.1] - 2026-06-27 (Version 1.1 Stable Release Candidate)

This release represents a comprehensive **Stabilization Sprint** focusing on transforming BracTrac into a polished, production-quality release candidate. It marks a feature freeze and guarantees 100% test-suite passing status across all tournament engine models.

### 🛡️ Core Reliability & Bug Fixes
* **Account Persistence Verification**: Resolved edge cases in authentication, ensuring newly registered organizers or players successfully persist to local storage and sync correctly across browser reloads.
* **Double Elimination Cross-Routing Validation**: Validated the complete routing tables for 4, 8, 16, and 32 participant brackets, preventing early rematch collisions in the Losers Bracket.
* **Cascading Downstream Rollback**: Stabilized the recursive match reset engine. When a match score is modified, all dependent matches are recursively cleared, safety warnings are triggered, and brackets return to live state gracefully.
* **BYE Propagation Integrity**: Handled odd participant counts (5, 6, 7, 13, 24, etc.) to guarantee that bye walkovers are resolved on initialization, and no ghost records drop into losers brackets.
* **Grand Final Reset Logic**: Perfected Option A (True Double Elimination) and Option B (Single Grand Final) transitions. Undoing a Grand Final match successfully dismantles any dynamically generated reset round (`GF-M2`).

### 🎨 Visual & UI/UX Polish
* **Fluid Layout & Alignment**: Fine-tuned all grids, alignment margins, and viewport paddings across both Player and Organizer Dashboards.
* **Mobile-Responsive Optimization**: Adjusted the segmented tabs on mobile devices, ensuring brackets (Winners, Losers, Standings) are fully swipeable and readable on 320px+ viewports without overlapping typography.
* **Consistent Dialog Interactivity**: Harmonized the style and actions of the Match Details Modal, Profile Modal, and System Settings panels with consistent button states, negative spaces, and dark theme variables.
* **Human-Readable Interface Labels**: Audited all telemetry logs, indicator markers, and status chips to prioritize humble, human-readable labels instead of low-quality system noise.

### ⚡ Performance & Calculations
* **State Selection Optimization**: Integrated React memoization and lazy initializers to optimize the loading of large static data structures (like tournament configurations and team lists) on initial launch.
* **Zero Excess Re-renders**: Cleansed global `useEffect` dependency arrays, eliminating infinite state update loops during multi-tab synchronization events.

### 🧪 Validation & Regression Coverage
* **In-App Test Runner Dashboards**: Consolidated the automated test suites, validating single elimination, double elimination (4 & 8 nodes), propagation rules, Swiss pairings, and regression states with 100% passing results.
* **Data Backup Portability**: Audited state serializability to ensure that exported JSON files are compact, fully standards-compliant, and perfectly restorable across sessions.

---

## [v1.0 Beta] - 2026-05-15

### Added
* **Organizer Authentication & Ownership**: Secure role selection and authorization flow for organizers, team captains, and players. Establishes clear tournament isolation so that editing rights are reserved to owners.
* **Player Authentication**: Distinct player login view to track stats, register for upcoming tournaments, and view assigned matches.
* **Single Elimination Support**: Automated round generation and placement logic matching tournament sizes.
* **Automatic Seeding**: Seeds bracket matches based on participant lists, handling BYEs gracefully for non-power-of-two team counts.
* **Sports & Esports Selection**: Presets for popular disciplines (e.g., Soccer, Tennis, Valorant, League of Legends, Chess) that pre-configure corresponding scoring rules.
* **Game Rules Engine**: Enforces rules for scores and tiebreakers according to the selected sport/esport category.
* **BO1 / BO3 / BO5 Validation**: Smart validation inside the match details modal to ensure match scores comply with selected series lengths.
* **Unified Champion Node**: Highly polished horizontal Champion placement integrated directly into the Single Elimination and Playoff brackets.
* **Edit Match Result**: Interface for organizers to update individual game scores, declare winners, and view stats.
* **Undo Match Result**: Permits rollback of completed matches, restoring team states and clearing downstream propagates if necessary.
* **Quick Fill**: Instantly populates the bracket with random scores to speed up testing and demonstrations (limited to 8 participants).
* **CSV Import**: Import participants list from clean CSV data directly inside the dashboard.
* **Local Backup**: Export and import full application state JSON files to preserve or restore setups.
* **Mobile Bracket**: Stretched vertical list layouts optimized for smaller viewing frames.
* **Refresh Persistence**: Seamlessly preserves local states, active sessions, and active tournaments within `localStorage` across page reloads.

### Changed
* **Standardized Champion Aesthetics**: Replaced previous floating dashboard-style champion widget with a standard card resembling tournament match cards.
* **Unified Connector Lines**: Standardized the horizontal line connector aesthetics to follow standard structural patterns across all stages.
* **Responsive Layout & View Controls**: Interactive panning and zooming panel on desktop with responsive zoom controls and a quick-reset utility.

### Fixed
* **Winner Propagation**: Solved matches where winners were not correctly pushed or advanced to the next bracket round.
* **BYE Advancement**: Ensured teams paired against a BYE automatically advance to next round with correct status flags.
* **Champion Placement**: Vertically centered the Champion node directly inline with the finals matchup.
* **Max Participants Input**: Added validation bounds to prevent out-of-range team inputs in the creation form.
* **Quick Fill Limit**: Enforced that Quick Fill can only be triggered on tournaments with up to 8 participants to avoid layout overflows.
* **Tournament Ownership**: Fixed access validation to block non-creators from altering tournament matches.
* **Sports/Esports Dropdown Defaults**: Streamlined rule preset generation upon selecting disciplines.
* **Bracket Geometry**: Eliminated visual breaks, ensuring the bracket tree forms a continuous flow from Left to Right.
* **Refresh Persistence Recovery**: Fixed edge cases where active user profiles were cleared on soft reloads.
