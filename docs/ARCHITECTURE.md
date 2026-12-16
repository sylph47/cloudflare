# BracTrac Technical Architecture & Directory Structure

This document details the software architecture, design patterns, and directory layout of the **BracTrac** platform.

---

## 1. Directory Structure

```txt
├── public/                       # Static assets served directly by Vite
│   ├── favicon.svg               # Vector brand tab icon
│   ├── robots.txt                # Search engine crawlers guide
│   ├── sitemap.xml               # Canonical web address map
│   └── manifest.json             # PWA installation properties
├── src/
│   ├── components/               # Granular, decoupled React UI components
│   │   ├── AdminConsole.tsx      # Organizer dashboard and operations panel
│   │   ├── Header.tsx            # Navigation and operational menus
│   │   ├── LoginAuth.tsx         # Firebase auth and local auth migrations
│   │   └── PublicHub.tsx         # Spectator portal for public tournaments
│   ├── data/
│   │   └── initialState.ts       # State initializations and local storage
│   ├── firebase/                 # Firebase SDK wrappers and stubs
│   │   ├── firebase.ts           # Dynamic env initializer and offline stub
│   │   ├── auth.ts               # Firebase Auth workflows and user setups
│   │   ├── repositories.ts       # Storage abstraction layer adapters
│   │   ├── storage.ts            # Resumable uploads and storage connectors
│   │   └── storageProvider.ts    # Firestore/LocalStorage dynamic providers
│   ├── utils/                    # Common helper utilities and services
│   │   ├── analytics.ts          # GA, Plausible, PostHog placeholders
│   │   ├── bracketGenerator.ts   # Automated Single/Double/Swiss bracket logic
│   │   └── gameRules.ts          # Validation for reported matches
│   ├── App.tsx                   # Central coordinator & UI state router
│   ├── index.css                 # Global CSS stylesheet (Tailwind CSS)
│   ├── main.tsx                  # Vite application mount point
│   └── types.ts                  # Shared TypeScript interfaces & enums
├── .env.example                  # Template file for environment variables
├── firestore.rules               # Firestore Database security declarations
├── storage.rules                 # Cloud Storage upload security rules
├── index.html                    # SPA host page (SEO optimized)
├── package.json                  # Dependencies and scripts definitions
└── tsconfig.json                 # TypeScript project options
```

---

## 2. Core Architectural Design Patterns

### A. Storage Provider Pattern (Abstraction Layer)
To support both **Offline LocalStorage** and **Durable Cloud Firestore**, the database layer utilizes an abstraction interface:
* `StorageProvider`: Interface declaring common CRUD actions (`saveItem`, `getItem`, `deleteItem`, `listCollection`).
* `LocalStorageProvider`: Handles offline, single-user caching directly in the browser's persistent key-value store.
* `FirestoreProvider`: Communicates with Google Cloud Firestore, automatically validating connection checks.
* `getActiveStorageProvider()`: Dynamically returns the Firestore adapter if the user is authenticated and online, otherwise seamlessly falling back to local storage without throwing runtime exceptions.

### B. Declarative Tournament Engine
Tournament generation and progression are pure, stateless functions (`bracketGenerator.ts`):
* Receives the current tournament state.
* Generates matches, determines seeds, handles Swiss round-pairings, and double-elimination loser-bracket drop-downs.
* Returns an enriched copy of the state, ensuring modular testability and preventing state-mutation side effects.

### C. Offline-First Synchronization & Migration
When a guest registers a new account, the migration runner (`migration.ts`) automatically uploads any existing LocalStorage tournament and player states to their new Firestore account, ensuring a seamless user onboarding flow.
