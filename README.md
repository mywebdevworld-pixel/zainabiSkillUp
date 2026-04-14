# 🕌 Darasgah Challenge App

A React Native (Expo) mobile app for 50 Darasgahs to compete on weekly tasks,
upload their work, and see winners announced on the Home page.

---

## ✨ Features

| Feature | Description |
|---|---|
| **Public Home Page** | Anyone can see the current task & winner—no login needed |
| **50 Darasgah Accounts** | Each darasgah gets its own username + password |
| **Upload Work** | Photos & videos submitted per task |
| **Admin Panel** | Publish tasks, view all submissions, declare winner |
| **Winner Announcement** | Displayed prominently on the home page |
| **Past Winners** | History of all winners listed on home page |

---

## 🚀 Setup (Step-by-Step)

### Step 1 – Create Firebase Project

1. Go to [https://console.firebase.google.com](https://console.firebase.google.com)
2. Click **Add project** → name it `darasgah-challenge`
3. Enable **Authentication** → Sign-in methods → **Email/Password**
4. Enable **Firestore Database** → Start in **test mode** (update rules before launch)
5. Enable **Storage** → Start in **test mode**

### Step 2 – Add Your Firebase Config

Open `src/config/firebase.js` and replace the placeholder values with your
actual Firebase config (found in Project Settings → Your apps → Web app):

```js
const firebaseConfig = {
  apiKey:            "YOUR_API_KEY",
  authDomain:        "your-project.firebaseapp.com",
  projectId:         "your-project",
  storageBucket:     "your-project.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId:             "YOUR_APP_ID",
};
```

### Step 3 – Seed User Accounts (50 darasgahs + admin)

1. Go to Firebase Console → Project Settings → Service Accounts
2. Click **Generate new private key** → save as `scripts/serviceAccountKey.json`
3. Install firebase-admin: `npm install firebase-admin --save-dev`
4. Run the seeder:
   ```
   node scripts/seedAccounts.js
   ```
   This creates:
  - `admin@maktab.app` (password: `Admin@Maktab2024`)
  - `maktab01@maktab.app` … `maktab50@maktab.app` (password: `Maktab@123`)

### Step 4 – Run the App

```bash
cd DarasgahApp
npx expo start
```

Scan the QR code with **Expo Go** app on your phone. Done!

---

## 🔑 Credentials

| Account | Username | Password |
|---|---|---|
| Admin | `admin` | `Admin@Maktab2024` |
| Maktab 1 | `maktab01` | `Maktab@123` |
| Maktab 2 | `maktab02` | `Maktab@123` |
| ... | ... | ... |
| Maktab 50 | `maktab50` | `Maktab@123` |

> ⚠️ **Change the admin password** in `src/context/AuthContext.js` before distributing.

---

## 📱 App Screens

```
Home (public)
  ├─ Current Task Card
  ├─ Winner Announcement
  ├─ Past Winners list
  └─ [Login] button

Login
  └─ Username + Password

Darasgah Dashboard (after login)
  ├─ Current task preview
  ├─ Upload submission (photos + videos)
  └─ Past submissions

Admin Panel
  ├─ Stats overview
  ├─ Publish New Task
  ├─ View All Submissions
  └─ Declare Winner
```

---

## 📋 Firestore Collections

| Collection | Purpose |
|---|---|
| `users` | User profiles (uid, username, name, role) |
| `tasks` | Published tasks (title, description, deadline, isActive) |
| `submissions` | Work submitted by darasgahs (mediaUrls, description) |
| `winners` | Declared winners (shown on home page) |

---

## 🛡️ Firestore Security Rules (Production)

Use the rules in `firestore.rules` (project root). They allow:

- Public read for tasks/winners
- Admin-only write for tasks/winners
- Darasgah own submission access + admin full submission access
- Own profile access + admin read access

Copy the full contents of `firestore.rules` into Firebase Console → Firestore Database → Rules and click **Publish**.

---

## 🤝 Support

Contact your developer if accounts need to be reset or renamed.
