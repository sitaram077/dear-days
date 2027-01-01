# My Journal

The deployable React/Vite app lives in `src/`. The original Design Components exports (`Main.dc.html`, `Mobile.dc.html`, `canvas.json`, and `_runtime/`) are preserved as reference files. Journal dates are stored as `YYYY-MM-DD` keys using the Asia/Kolkata calendar day.

## Firebase setup

1. In Firebase project `my-journal-2069a`, open Project settings → General → Your apps → Web app. Copy the **Web API key** into `VITE_FIREBASE_API_KEY` in `.env.local`. The project ID, auth domain, sender ID, and app ID are already filled in there. The API key is public client configuration, not a service account credential; keep service account keys out of this repository.
2. In **Authentication → Sign-in method**, enable **Google**. Choose a support email.
3. In **Authentication → Settings → Authorized domains**, add `localhost` for local development and your GitHub Pages host, such as `username.github.io`, before deployment.
4. Create a **Cloud Firestore** database. Production mode is fine; the app uses user scoped paths `users/{uid}/entries/{YYYY-MM-DD}`.
5. Do **not** create a Storage bucket for this Spark setup. Image controls remain visible but disabled, with a note that cloud image sync is not configured. The app does not initialize Firebase Storage, upload images, or put image bytes in Firestore.
6. Deploy `firestore.rules` in Firestore → Rules. This app uses no Firebase Analytics. If using the CLI, sign in with a Google account that has project access and run `npx firebase-tools deploy --only firestore:rules --project my-journal-2069a`.
7. Install and run:

   ```sh
   npm install
   npm run dev
   ```

8. Use **Continue with Google**. The first auth state check restores the persisted Firebase session. Firestore offline caching is enabled with multi-tab persistence where supported and falls back to the SDK default if the browser cannot enable it.

### Firebase Console checklist

- Confirm project `my-journal-2069a` is still on Spark and that Firestore is enabled in a region you choose. Do not create Storage or enable paid services.
- In Authentication → Sign-in method, enable Google and choose a support email.
- In Authentication → Settings → Authorized domains, ensure `localhost` is present. Add the GitHub Pages hostname (`YOUR_GITHUB_USERNAME.github.io`) and any custom domain you use.
- In Firestore → Rules, publish the contents of `firestore.rules` (or use the CLI command above).
- In Project settings → General → Web app, copy the Web API key to the ignored `.env.local` file and set the GitHub Actions secret `VITE_FIREBASE_API_KEY` to the same value.

### Data and images

Entries use one document per date and include `date`, `title`, `content`, `mood`, `tags`, `images`, `createdAt`, and `updatedAt`. Empty editor fields are not written as an entry. Editing a populated page autosaves after 800 ms; the status and error area reports the result. Image synchronization is disabled until a plan and bucket that support it are deliberately configured.

On sign-in, non-empty legacy values at `localStorage` keys `journal:YYYY-MM-DD` are imported only if that date's cloud document does not already exist. Each import uses a Firestore transaction, so existing cloud content is not overwritten. The old local values remain in the browser after import.

## GitHub Pages deployment

1. Set the repository's Pages source to **GitHub Actions**.
2. Add these repository **Actions variables**: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID`. Set `VITE_BASE_PATH` to `/dear-days/`. Firebase Web API configuration is public client configuration; do not add service account credentials to Actions or this repository.
3. Add the published host to Firebase Authentication's authorized domains.
4. Push to `main`; the workflow builds and publishes `dist/`.

The configuration values are compiled into a public browser app and are not a substitute for Firebase rules. Rules and authentication enforce privacy.

## Progressive Web App

The app manifest, service worker, and icon URLs are scoped to `/dear-days/`. `vite-plugin-pwa` precaches the generated app shell and static assets and uses `index.html` for offline navigation. No runtime caching rules are configured, so Firebase Authentication and Firestore network responses are not put into the shared service-worker cache. Firestore's own offline persistence remains unchanged. New app builds show an in-app update prompt; the update action waits for a pending journal save before reloading.

The custom **Install** button appears only after a supported browser exposes its install prompt and is hidden after installation or while running standalone. For local install/update checks, run `npm run build` and `npm run preview`; on Android, open the deployed HTTPS site in Chrome and use the install prompt or Chrome menu. Confirm offline behavior by loading the app once, then disabling network and reopening it. The offline shell does not promise that uncached journal entries are available.

## Checks

Run `npm run build` for the production compile, `npm run dev` to try the UI, and `npm test` to run Firestore ownership and CRUD rules against the local Firestore emulator. The emulator test does not contact your live Firebase project. `npm test` requires Node 24 or newer and Java 25 or newer for the current Firebase CLI. After deployment, manually verify Google sign-in, create/edit/reload/delete, date markers across year boundaries, PWA install, offline app-shell launch, and update prompts. Image synchronization remains disabled.

## Existing design files

`Main.dc.html` and `Mobile.dc.html` retain the original warm paper designs and runtime behavior for comparison. Vite serves the React implementation from `index.html` and `src/`.
