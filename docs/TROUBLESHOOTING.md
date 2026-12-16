# BracTrac Operator Troubleshooting Guide

This guide describes how to identify, resolve, and recover from common runtime errors or operational issues in the **BracTrac** application.

---

## 1. Categorized Runtime Exceptions

### A. Authentication Issues
* **Symptom**: User clicks register or login, but the spinner runs indefinitely or throws an error.
* **Troubleshooting**:
  1. Check if the **Email/Password** provider is fully enabled in your Firebase console.
  2. Verify that your environment variables (`VITE_FIREBASE_API_KEY`, etc.) are correctly set.
  3. Inspect the browser's console logs for network request failures.

### B. Firestore Connectivity (Permission Denied)
* **Symptom**: The app displays "Permission Denied" or fails to load tournaments.
* **Troubleshooting**:
  1. Ensure you have deployed the secure rules: `firebase deploy --only firestore:rules`.
  2. Check if the active user is attempting to edit a tournament they do not own. Only the creator/organizer of a tournament has write access.
  3. Verify that your Custom Database ID matches the Firestore cluster settings.

### C. Upload Failures & Size Limits
* **Symptom**: Admin or player attempts to upload a screenshot but receives "Upload Failed".
* **Troubleshooting**:
  1. Verify the file size is **less than 5.0 MB**. Files exceeding this limit are blocked.
  2. Ensure the file format is an image (`.png`, `.jpeg`, `.gif`, `.webp`).
  3. Verify that your Storage bucket rules allow authenticated writes: `firebase deploy --only storage:rules`.

### D. Offline / Network Outages
* **Symptom**: The app reports "Offline Mode" or fails to reach server endpoints.
* **Troubleshooting**:
  1. BracTrac includes automatic offline-first capabilities. If the client loses connection, it will fall back to **LocalStorage mode** so brackets can still be viewed or edited.
  2. When network connection is restored, logging in will trigger sync operations automatically.
  3. Ensure that your browser's local storage is not full (browsers typically allow up to 5MB - 10MB of storage). Use the **Admin Console -> Diagnostics** to review storage allocations.
