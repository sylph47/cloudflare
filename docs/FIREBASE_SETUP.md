# Firebase Project Setup Guide

This guide describes how to provision, configure, and connect a Google Cloud Firebase project for BracTrac's durable persistence.

---

## 1. Create a Firebase Project

1. Navigate to the [Firebase Console](https://console.firebase.google.com/).
2. Click **Add Project** and give it a unique name (e.g., `bracket-champ-prod`).
3. (Optional) Disable Google Analytics if not needed, or enable it and keep tracking placeholders ready.
4. Click **Create Project** and wait for provisioning to complete.

---

## 2. Register Your Web Application

1. In the project overview page, click the **Web icon (`</>`)** to register a new web app.
2. Enter an app nickname (e.g., `BracTrac SPA`).
3. Click **Register App**.
4. Firebase will output a config object containing keys like `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, and `appId`. Save these keys for your environment variables!

---

## 3. Enable Services

### A. Firebase Authentication (Auth)
1. Go to **Authentication** in the left-hand menu.
2. Click **Get Started**.
3. Under the **Sign-in method** tab, select **Email/Password**.
4. Toggle **Enable** and click **Save**.

### B. Cloud Firestore Database
1. Go to **Firestore Database** in the left-hand menu.
2. Click **Create Database**.
3. Choose your database location (select a region close to your primary audience).
4. Select **Start in test mode** or **Start in locked mode** (either is fine, as we will deploy production-ready security rules shortly).
5. Click **Create**.
6. (Optional) If deploying a custom named database, take note of the custom Database ID.

### C. Cloud Storage (Bucket)
1. Go to **Storage** in the left-hand menu.
2. Click **Get Started**.
3. Select **Start in test mode** and click **Next**.
4. Click **Done** to initialize your default storage bucket.

---

## 4. Deploy Security Rules

Secure your Firestore and Cloud Storage instances immediately by deploying the customized security rules found in your repository:

```bash
# Deploy Firestore security rules
firebase deploy --only firestore:rules

# Deploy Cloud Storage security rules
firebase deploy --only storage:rules
```

Your database is now fully provisioned, highly secure, and ready for BracTrac deployment!
