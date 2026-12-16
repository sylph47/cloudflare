# BracTrac Administrator Guide

This guide is for operational administrators and tournament owners to manage, monitor, and oversee the **BracTrac** system and tournament databases.

---

## 1. Accessing the Admin Console

Only users with the **ORGANIZER** role have access to the system operations dashboard.
1. Authenticate with a registered account that has been upgraded to **Organizer** status.
2. Click the `🛡️ Admin` button in the top header menu.
3. This will launch the secure, offline-safe operations dashboard.

---

## 2. Admin Capabilities Dashboard

The console provides distinct sections for complete system visibility and operational maintenance:

### A. Dashboard Overview
Provides instant high-level statistics across the system:
* Total Registered Users (Players, Staff, Organizers)
* Total Registered Teams
* Active and Completed Tournaments
* Dynamic Charts (User Roles distribution, Tournament Formats breakdown)

### B. Audit Logging Panel
Keeps a chronological record of every system mutation:
* Logs actions like `User Registration`, `Team Creation`, `Tournament Creation`, `Match Reporting`, `Match Undo`, and database exports.
* Displays user email, action name, target database entity, unique ID, and mock security telemetry (IP placeholder, Client device header) for audit tracking.

### C. System Health & Diagnostic Scan
Runs deep tests against the frontend and connected systems:
* Checks browser local storage size and health.
* Checks network status (online vs. offline state).
* Evaluates tournament structures for orphaned match records.
* Provides a quick visual diagnostic reporting panel.

### D. Backup, Plaintext & Encrypted Exports
Permits exporting and downloading critical collections:
* **Export Granular Collections**: Download individual JSON packages for `Users`, `Teams`, and `Tournaments`.
* **Encrypted Database Snapshot**: Generate a full JSON state bundle protected/encrypted by a custom, client-side administrator key.
* **Database Restoration Protection**: To prevent accidental data loss, restoration is guarded by a dynamic override rule requiring the admin to explicitly type `OVERWRITE` prior to applying any imported snapshot.

---

## 3. Recommended Operational Runbook

1. **Daily Audit**: Periodically inspect the `Audit Log` tab for anomalous user behaviors or match dispute updates.
2. **Weekly Backup**: Download a weekly Plaintext JSON export of all core collections from the `Backup` tab and save it in a secure offsite repository.
3. **Dispute Resolution**: If a tournament match result is incorrectly reported, navigate to the tournament, select the match, click `Reset Score`, or use the admin console tools to update the bracket manually.
