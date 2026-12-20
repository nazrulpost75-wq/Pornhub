# FAMOUSVERSE

Discover the stories behind the world's most remarkable people in a global famous-person directory built with React, TypeScript, Tailwind CSS, and Firebase.

## Key Features

- **Public Directory (`/`)**
  - Clean sticky glassmorphism header with `FAMOUSVERSE` wordmark, `Home`, and `About` links (no public admin button).
  - Direct display of all published profiles in a responsive grid (4 columns desktop, 2–3 tablet, 2 mobile) with zero search bar and zero category filters.
  - Lazy-loaded portraits, styled fallbacks, loading skeletons, and Firestore cursor pagination (`Load More Profiles`).
- **Centered Profile Popup**
  - Clicking any profile card opens a centered glassmorphism modal with full biography, early life, education, career, achievements, awards, family details, quotes, timeline, photo gallery lightbox, and references.
  - Automatically hides empty fields and supports close button, outside-click, and `Escape` key dismissal.
  - Increments view counts atomically in Firestore (`+1` per session per profile).
- **About Page (`/about`)**
  - Displays editable mission and curation text loaded from `websiteSettings`.
- **Secure Admin Panel (`/adminriad`)**
  - Protected via Firebase Authentication (Google Sign-In) and role checks enforced in Firestore Security Rules.
  - Non-admin accounts receive an explicit **Access Denied** view.
  - Includes KPI overview, one-click archive seed (5 curated historical profiles), full profile CRUD editor, Firebase Storage image uploads with client-side WebP compression, optional draft importer for Wikipedia/Wikidata/Wikimedia Commons, website settings editor, and immutable activity logs.

## Firebase Collections

- `people` — Published and draft biographical profiles.
- `adminRoles` — Verified administrator UIDs and roles (`admin` / `superadmin`).
- `websiteSettings` — Public branding and About section configuration.
- `activityLogs` — Append-only audit trail of administrative actions.

## Setup & Deployment

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure Firebase:
   - In AI Studio, `firebase-applet-config.json` is automatically provisioned and loaded by `src/firebase/config.ts`.
   - For external hosting, copy `.env.example` to `.env` and populate the `VITE_FIREBASE_*` keys.
3. Deploy Firestore rules, indexes, and Storage rules:
   - Firestore rules: `firestore.rules` (linted via `npx eslint firestore.rules`).
   - Composite indexes: `firestore.indexes.json`.
   - Storage rules: `storage.rules` (note: update the `adminRoles` database path if using a named Firestore database ID).
4. Build and preview locally:
   ```bash
   npm run build
   ```

## Deploy to Vercel

1. Push this repository to GitHub (or deploy directly via CLI with `npx vercel --prod`).
2. Import the project in **Vercel**:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. `vercel.json` is preconfigured with SPA rewrites so `/about` and `/adminriad` load cleanly on refresh and direct links.
4. *(Optional)* Add `VITE_FIREBASE_*` keys from `.env.example` under **Vercel → Settings → Environment Variables** if overriding `firebase-applet-config.json`.
5. **Important for Admin Login**: After Vercel gives you your live domain (e.g. `https://your-app.vercel.app`), open **Firebase Console → Authentication → Settings → Authorized domains** and add that Vercel domain so Google Sign-In works on `/adminriad`.

## Security Notes

- Admin credentials and passwords are never hardcoded in frontend source code.
- Admin verification requires `email_verified == true` and either the configured owner email or a verified `adminRoles/{uid}` document.
- Public visitors can only read profiles where `isPublished == true` and may only increment `views` by `+1`.
- Review and customize `firestore.rules` and `storage.rules` before broad public deployment.
