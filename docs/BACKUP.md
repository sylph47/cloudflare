# BracTrac Database Backup & Disaster Recovery Guide

This guide describes how to perform database exports, manage disaster recovery, and restore application states safely.

---

## 1. Exporting Your Data

BracTrac provides three styles of exports to fit your institutional security policy:

### A. Modular Collections (Plaintext JSON)
Best for reporting, auditing, or simple database migrations.
1. Access the `🛡️ Admin` console.
2. Select the `Backup & Restore` tab.
3. Click on the desired collection:
   * **Export Tournaments** (`bc-tournaments-backup.json`)
   * **Export Teams** (`bc-teams-backup.json`)
   * **Export Users** (`bc-users-backup.json`)

### B. Monolithic Plaintext Bundle
Saves the entire database state (Users, Teams, Tournaments, Audit logs) as a unified backup payload.

### C. Fully Encrypted Database Backup
Provides highly secure, client-side encrypted backup packages.
1. Enter a strong custom **Decryption Key** in the security input field.
2. Click **Download Encrypted State**.
3. The browser will securely compile and download an AES-style encrypted JSON payload.

---

## 2. Disaster Recovery & Restoration Runbook

In the event of a catastrophic hosting failure or data corruption:

### Step 1: Initialize empty BracTrac instance
Ensure your new production instance is running with standard environment variables.

### Step 2: Access Restore Panel
Open the `🛡️ Admin` console, go to the `Backup & Restore` tab, and locate the `Restore Database` area.

### Step 3: Select Backup File
Choose the saved monolithic backup JSON file.
* If the file is **encrypted**, supply the exact custom security key used during the export phase. The system will validate and decrypt the state in-memory.

### Step 4: Verify the Preview Schema
Inspect the parsed state validation card:
* Double-check counts for **Tournaments**, **Teams**, **Users**, and **Audit Logs**.
* Review any warning messages or format compatibility statements.

### Step 5: Type Overwrite Override
To prevent accidental data deletion, the database restoration action is locked behind an intentional override.
* Type **`OVERWRITE`** into the confirm field.
* Click **Restore State**.
* The database will update immediately and sync to all active sessions.
