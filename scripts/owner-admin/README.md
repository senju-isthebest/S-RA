# SŌRA Owner Role Setup

This utility grants or revokes the Firebase custom claim used by the read-only Owner Dashboard.

## Requirements

- Node.js 20 or newer
- A Google Cloud service-account JSON file with permission to manage Firebase Authentication users (Firebase Authentication Admin)
- The service-account JSON must remain outside this repository. Never paste it into chat or commit it.

## Install

```powershell
cd scripts/owner-admin
npm install
```

## Grant the owner role

1. Sign in to SŌRA using the account that should own the site.
2. Open **Sync & Security** and copy the displayed Firebase UID.
3. Set the credential path to the service-account JSON stored outside the repository:

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\sora-admin-service-account.json"
node .\set-owner-claim.mjs YOUR_FIREBASE_UID
```

4. Sign out of SŌRA, then sign in again. Firebase custom claims are included in a newly issued ID token.
5. The **Owner** tab appears after the new token contains `owner: true`.

## Revoke

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS = "C:\secure\sora-admin-service-account.json"
node .\set-owner-claim.mjs YOUR_FIREBASE_UID --revoke
```

Then sign out and sign in again.

## Security boundary

The browser never receives a service-account key. Firestore Security Rules verify the signed custom claim and permit the owner to list/read **user profile documents only**. Nested books, notes, tutor conversations, uploaded text, and other student content remain protected by their existing per-user rules. Do not expand owner access to private content without a clear user-facing policy and an audited support workflow.

The current dashboard reports only profile fields already stored by SŌRA. It does not claim to measure feature usage, precise active time, crash rates, or admin actions until those events are explicitly instrumented.
