# SŌRA

**SŌRA** is a cross-platform study workspace designed to help students turn learning materials into organized, searchable study resources.

It includes three clients:

- **Android** — Kotlin, Jetpack Compose, and Firebase.
- **Web / PWA** — React, TypeScript, and Vite.
- **Windows Desktop** — Electron and TypeScript.

The clients share the same goal: keep study work organized, support offline work where implemented, and provide AI-assisted learning through configurable providers.

<p align="center">
  <a href="https://sorahub.pages.dev/">Open SŌRA Web</a>
  ·
  <a href="https://github.com/senju-isthebest/S-RA/releases">Download releases</a>
  ·
  <a href="https://github.com/senju-isthebest/S-RA/issues">Report an issue</a>
</p>

---

## What SŌRA includes

### Study workspace
- Import supported study materials and organize them into book workspaces.
- Retrieve relevant passages from indexed study content.
- Generate chapter-oriented study material and use source references where supported by the client.
- Keep notes, flashcards, questions, and study progress together.

### Learning and revision
- Practice with a multi-format exam engine.
- Review flashcards using an SM-2-style spaced-repetition schedule.
- Track study activity and mastery analytics.
- Use planning and focus tools to structure study sessions.

### AI assistance
- Route supported AI tasks through the configured provider.
- Use **Gemini** integration where Firebase / client configuration is available.
- Connect to a local **Ollama** server on supported clients.
- Configure AI preferences from the application rather than hard-coding credentials into source files.

### Language and accessibility
- English and Arabic interface support.
- Left-to-right and right-to-left layout switching.

### Privacy and data
- Local/offline workspace storage is available in the clients that implement it.
- Cloud synchronization is optional and depends on correct Firebase configuration and Firestore rules.
- Secret values are handled separately from ordinary workspace exports and sync data in the implementations documented by each client.
- Account and data deletion features are available in the Android implementation; review the Android release guide before publishing.

> **Important:** Feature availability is not identical across Android, Web, and Windows. Check the client-specific documentation below. Cloud sync and AI features require valid configuration; a successful local build does not by itself verify a live Firebase or AI connection.

---

## Applications

| Client | Location | Technology | Notes |
|---|---|---|---|
| Android | [`app/`](app/) | Kotlin, Jetpack Compose, Firebase | Native Android application. Minimum SDK is 24. |
| Web / PWA | [`web/`](web/) | React, TypeScript, Vite | Installable web application with browser-based local storage. |
| Windows | [`windows/`](windows/) | Electron, TypeScript | Desktop companion with Windows packaging configuration. |

### Open the web app

The hosted web application is available at:

**https://sorahub.pages.dev/**

For Android and Windows installers, use the project's [GitHub Releases](https://github.com/senju-isthebest/S-RA/releases) page. Release assets are distributed separately from the hosted web application.

---

## Getting started

### Requirements

- **Android:** JDK 21, Android SDK, and Gradle.
- **Web:** Node.js 22 or later and npm.
- **Windows:** Windows 10/11, Node.js 22 or later, and npm.
- **Firebase:** A Firebase project is required only for the cloud-backed features you choose to enable.
- **Local AI:** Ollama must be installed and running separately if you want to use a local Ollama model.

### 1. Clone the repository

```bash
git clone https://github.com/senju-isthebest/S-RA.git
cd S-RA
```

### 2. Run the Web / PWA client

```bash
cd web
npm ci
npm run dev
```

To verify and create a production build:

```bash
npm run typecheck
npm test
npm run build
```

The production output is generated in `web/dist/`.

### 3. Build the Android app

From the repository root:

```bash
gradle :app:testDebugUnitTest
gradle :app:assembleDebug
```

The debug APK is generated under:

```text
app/build/outputs/apk/debug/
```

For a signed release, place your local gitignored `app/google-services.json` (required for Firebase Google Sign-In resource generation), configure the signing environment variables described in [`docs/ANDROID_RELEASE.md`](docs/ANDROID_RELEASE.md), then run:

```bash
gradle :app:verifyReleaseGoogleServicesResources :app:assembleRelease --no-daemon
```

> Release builds fail closed if `app/google-services.json` is missing/invalid, the package does not match `com.aistudio.sora.kxmzqr`, the required Web OAuth client (`client_type: 3`) is missing, or `default_web_client_id` is not generated. CI uses the `SORA_ANDROID_GOOGLE_SERVICES_JSON` GitHub Actions secret to stage/validate the file temporarily (never committed).

The Android application uses:

- Application ID: `com.aistudio.sora.kxmzqr`
- Minimum SDK: `24`
- Target SDK: `36`

### 4. Run the Windows client

```bash
cd windows
npm ci
npm run start
```

Run the checks:

```bash
npm run typecheck
npm test
```

On a Windows host, create the configured NSIS and MSI packages with:

```bash
npm run package:win
```

See [`windows/README.md`](windows/README.md) for client-specific details.

---

## Configuration

Configuration files are provided as examples. Copy the relevant example into a local environment file and fill in the values for your own Firebase project.

### Web

Create `web/.env.local` based on [`web/.env.example`](web/.env.example).

Available settings include:

| Variable | Purpose |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase web API key |
| `VITE_FIREBASE_AUTH_DOMAIN` | Firebase Authentication domain |
| `VITE_FIREBASE_PROJECT_ID` | Firebase project ID |
| `VITE_FIREBASE_DATABASE_ID` | Firestore database ID |
| `VITE_FIREBASE_GOOGLE_CLIENT_ID` | Google sign-in client ID |
| `VITE_OLLAMA_ENDPOINT` | Optional Ollama server endpoint |

### Windows

Create `windows/.env` based on [`windows/.env.example`](windows/.env.example).

| Variable | Purpose |
|---|---|
| `SORA_FIREBASE_PROJECT_ID` | Firebase project ID |
| `SORA_FIREBASE_DATABASE_ID` | Firestore database ID |
| `SORA_OLLAMA_ENDPOINT` | Optional Ollama server endpoint |

### Android

The Android project uses Firebase configuration through the Google Services Gradle plugin. Add your own `google-services.json` locally when configuring Firebase. Do not commit private signing files, service-account credentials, or other secrets.

The root [`.env.example`](.env.example) documents the Android Gradle Secrets Plugin setup. Gemini access is integrated through Firebase AI Logic in the Android implementation.

### Cloudflare Pages (Web)

For the static web client, configure the Pages project with:

- **Root directory:** `web`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Production branch:** `main` (or the branch intentionally selected for release)

Set the Firebase client configuration as Pages environment variables for both Production and Preview only when each environment should connect to that Firebase project:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_DATABASE_ID` — must match the actual database ID configured in `firebase.json`
- `VITE_FIREBASE_GOOGLE_CLIENT_ID` — only if the web Google sign-in flow requires it

These are build-time Vite variables. Changing them requires a new Pages build/deployment. Do not add Firebase Admin credentials, service-account JSON, private keys, or signing secrets to client-side Pages variables.

### Firebase and cloud sync

Before enabling cloud sync:

1. Configure Firebase Authentication providers required by your chosen sign-in methods.
2. Configure the Firestore database and deploy [`firestore.rules`](firestore.rules).
3. Confirm the configured Firestore database ID matches the client configuration.
4. Run the Firestore rules tests and verify sign-in and sync against your own Firebase project.

See [`docs/CLOUD_SYNC.md`](docs/CLOUD_SYNC.md) for the sync model, queue behavior, and data structure.

---

## Tests and continuous integration

The repository includes a GitHub Actions workflow at [`.github/workflows/ci.yml`](.github/workflows/ci.yml). It defines checks for:

- Android debug build and unit / Robolectric tests.
- Web TypeScript checks, Vitest tests, and production build.
- Windows TypeScript checks and tests.
- Firestore security rules emulator tests.
- A source scan for accidentally committed API keys and private keys.

Run the client checks locally:

```bash
# Android
gradle :app:testDebugUnitTest :app:assembleDebug --no-daemon

# Web
npm --prefix web ci
npm --prefix web run typecheck
npm --prefix web test
npm --prefix web run build

# Windows
npm --prefix windows ci
npm --prefix windows run typecheck
npm --prefix windows test
```

CI configuration describes automated checks; it should not be interpreted as proof that every external integration works in every deployment. Test Firebase authentication, cloud sync, AI provider connectivity, and release installation in the target environment before distributing a build.

---

## Documentation

- [Cloud Sync Architecture](docs/CLOUD_SYNC.md)
- [Android Release & Play Readiness Guide](docs/ANDROID_RELEASE.md)
- [Web / PWA README](web/README.md)
- [Windows Desktop README](windows/README.md)
- [GitHub Actions CI](.github/workflows/ci.yml)

---

## Security

- Never commit `.env` files, Firebase service-account credentials, signing keystores, passwords, or private keys.
- Keep production secrets in the relevant deployment or CI secret store.
- Review Firestore rules before connecting real user accounts.
- Validate the release configuration and test account deletion and data export before publishing.

If you discover a security issue, do not publish credentials or exploit details in a public issue. Contact the repository maintainer privately.

---

## Contributing

Bug reports, focused improvements, and documentation fixes are welcome.

When opening an issue, include:
- Which client you are using (Android, Web, or Windows).
- The steps needed to reproduce the issue.
- What you expected to happen and what happened instead.
- Relevant logs with tokens, passwords, personal data, and other secrets removed.

---

## License

No license file was present in the supplied repository archive. Until a license is added by the project owner, do not assume that the source is available for unrestricted reuse, modification, or redistribution.
