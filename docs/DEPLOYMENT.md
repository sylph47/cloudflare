# BracTrac Production Deployment Guide

This guide outlines the necessary steps to compile, verify, and host the **BracTrac** platform in a secure, high-performance production environment.

## 1. Prerequisites

Before initiating a production deployment, ensure you have:
* **Node.js**: v18.0.0 or higher
* **npm**: v9.0.0 or higher
* **Firebase Project**: An active Google Cloud Firebase project with:
  - **Firestore Database** enabled (production or lock mode recommended).
  - **Firebase Authentication** enabled (Email/Password provider).
  - **Firebase Cloud Storage** enabled (for storing screenshots and avatar uploads).

---

## 2. Environment Variables Configuration

Copy the sample `.env.example` file to `.env` in your project root:

```bash
cp .env.example .env
```

Populate the `.env` file with your production-level configurations:

```env
# Gemini API Configuration (Server-Side only, managed securely)
GEMINI_API_KEY="your-production-gemini-key"

# Base Application Host URL
APP_URL="https://bractrac.com"

# Firebase Client Configuration (Dynamic environment injection)
VITE_FIREBASE_API_KEY="your-api-key"
VITE_FIREBASE_AUTH_DOMAIN="your-app.firebaseapp.com"
VITE_FIREBASE_PROJECT_ID="your-project-id"
VITE_FIREBASE_STORAGE_BUCKET="your-app.firebasestorage.app"
VITE_FIREBASE_MESSAGING_SENDER_ID="your-messaging-sender-id"
VITE_FIREBASE_APP_ID="your-app-id"
VITE_FIREBASE_DATABASE_ID="optional-custom-database-id"
```

> ⚠️ **Important Security Notice**: All client-side environment variables must be prefixed with `VITE_` so that the Vite build system securely bundle-injects them. Do not store sensitive server-side database administrator credentials here.

---

## 3. Local Production Build Validation

To verify the codebase has zero syntax, type, or styling compile-time blocks, execute the linting and build checks:

```bash
# Run the TypeScript type-safety compiler checks
npm run lint

# Generate optimized, minified production assets in the dist/ folder
npm run build
```

---

## 4. Hosting Solutions

### Option A: Static Web Hosting (Vercel, Netlify, Cloudflare Pages, Firebase Hosting)
Since BracTrac is a client-side Single-Page Application (SPA) powered by Vite, you can deploy the `/dist` directory to any static web hosting provider.

#### Firebase Hosting Deployment Steps:
1. Install the Firebase CLI tools globally:
   ```bash
   npm install -g firebase-tools
   ```
2. Authenticate and initialize the project:
   ```bash
   firebase login
   firebase init hosting
   ```
   * Set `public directory` to `dist`.
   * Configure as a single-page app (rewrites all URLs to `index.html`): `Yes`.
3. Deploy the application build:
   ```bash
   firebase deploy --only hosting
   ```

---

## 5. Security & Rule Deployments

Deploy your Firestore and Storage security rules securely using the Firebase CLI:

```bash
firebase deploy --only firestore:rules,storage:rules
```

Refer to the **Security Guide (`docs/SECURITY.md`)** for deep details on access structures.
