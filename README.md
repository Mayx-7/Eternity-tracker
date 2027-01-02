# Eternity

A calm, minimalist study tracker for focused daily sessions across phone and desktop, with email + password accounts so your study history follows you between devices.

## 1. Create a Firebase project

1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Create a project**.
2. Name it (for example, `eternity-study`) and follow the prompts (you can turn Google Analytics off).
3. In the left menu, open **Build → Authentication → Get started**, choose **Email/Password**, turn it on, and click **Save**.
4. In the left menu, open **Build → Firestore Database → Create database**. Pick a region close to you and start in **Production mode**.

## 2. Connect the app to Firebase

1. In Firebase Console, click the gear icon next to **Project Overview → Project settings**.
2. Under **Your apps**, click the web icon (`</>`), register an app (e.g. `Eternity Web`), and copy the `firebaseConfig` values.
3. In this project folder, copy `.env.example` to a new file named `.env`.
4. Paste each value into `.env`:

```env
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

## 3. Deploy Firestore security rules

The file `firestore.rules` locks every user's data so each person can read and write only their own documents.

Option A — Using Firebase Console:
1. Open **Build → Firestore Database → Rules**.
2. Replace the text with the contents of `firestore.rules`.
3. Click **Publish**.

Option B — Using Firebase CLI:
```bash
npm install -g firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules
```

## 4. Run locally

```bash
npm install
npm run dev
```

Open the URL printed in the terminal (usually `http://localhost:5173`).

To run the pure-logic unit tests:
```bash
npm test
```

To build for production:
```bash
npm run build
```

## 5. Deploy to the web

**Option A: Vercel**
1. Push this folder to a GitHub repository (`vercel.json` is already included so client-side routes like `/focus`, `/goals`, `/progress`, `/revision`, and `/subjects` work on refresh).
2. Import the repository at [vercel.com](https://vercel.com/).
3. Add all six `VITE_FIREBASE_*` environment variables in **Settings → Environment Variables**.
4. Click **Deploy** (Vite build command `npm run build`, output folder `dist`).

**Option B: Firebase Hosting**
1. Build the app: `npm run build`
2. Deploy: `firebase deploy --only hosting`

After deploying, add your live domain (for example, `your-app.vercel.app`) under **Authentication → Settings → Authorized domains** in Firebase Console.

## 6. Load sample data

Sign up for a new account, click the **person icon** in the top-right corner, open **Settings**, and click **Load sample data**. (This button only appears when your account is empty.)

It adds four subjects (Organic Chemistry, Linear Algebra, Systems Design, Constitutional Law), two weeks of study sessions (today totals `1h 15m`, streak reads `6d`), and six spaced-revision topics with three due today.
