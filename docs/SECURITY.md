# BracTrac Security & Threat Mitigation Guide

This document reviews the security architecture, threat model, and defense-in-depth measures implemented in **BracTrac** to ensure user safety and data integrity.

---

## 1. Threat Model & Key Attack Vectors

### A. Data Theft & Unauthorized Modification
* **Risk**: Malicious users editing other players' brackets, reporting fake scores, or deleting competitive histories.
* **Mitigations**:
  * **Firestore Rules Enforcement**: Firestore Security Rules strictly block non-owners and non-organizers from altering critical nodes (e.g. `/tournaments/{id}` or `/users/{id}`).
  * **Role-Based Routing**: Admin dashboards are fully restricted on the frontend by verifying the user's logged-in `UserRole` before loading operational controls.

### B. Unsafe File Uploads & Storage Abuse
* **Risk**: Attackers uploading malicious scripts (e.g., `.php`, `.js` web shells) or uploading extremely large files (e.g., multi-gigabyte files) to exhaust Cloud Storage quotas.
* **Mitigations**:
  * **Size Cap (5MB)**: Security rules and frontend checks enforce a strict maximum size limit of **5.0 MB** per file.
  * **MIME Verification**: Both frontend forms and Firestore/Storage rules filter file types to allow only standard, safe images: `image/png`, `image/jpeg`, `image/gif`, and `image/webp`.
  * **Authenticated Storage**: Uploads require the user to be fully logged in.

### C. Cross-Site Scripting (XSS)
* **Risk**: Injection of malicious HTML/JS payloads via input fields (such as tournament names, user profiles, or match scores).
* **Mitigations**:
  * **React Sanitization**: Standard React curly-brace bindings (`{content}`) auto-encode and sanitize strings, rendering them as safe text elements rather than HTML tags.
  * **No raw HTML Rendering**: The codebase contains zero instances of `dangerouslySetInnerHTML`, closing off direct raw injection vectors.

### D. Reverse Tab-Nabbing (Link Security)
* **Risk**: Malicious target pages taking control of the parent window when users click match evidence screenshots.
* **Mitigations**:
  * All external hyperlinks opening in new tabs (`target="_blank"`) are secured with the **`rel="noopener noreferrer"`** attributes, cutting off window hijacking.

---

## 2. Security Best Practices for Operators

1. **Keep Secrets Secret**: Never commit `.env` files containing actual API keys to public repositories or version control (e.g. GitHub).
2. **Rotate Credentials**: Periodically rotate your Firebase API Keys and Google Gemini API keys in the cloud dashboard.
3. **Audit Admin Roles**: Regularly review the `Users` list in the Admin Panel to ensure only designated personnel hold the `ORGANIZER` or `STAFF` roles.
