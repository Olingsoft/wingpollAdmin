// One-off: ensure support@wingpoll.co.ke exists in Firebase Auth with the
// given password and has role "admin" / status "Active" in Firestore.
// Run: node --env-file=.env.local scripts/create-admin.mjs
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { getFirestore, doc, setDoc, getDoc } from "firebase/firestore";

const EMAIL = "support@wingpoll.co.ke";
const PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD;

if (!PASSWORD) {
  console.error("Set ADMIN_BOOTSTRAP_PASSWORD env var.");
  process.exit(1);
}

const app = initializeApp({
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
});

const auth = getAuth(app);
const db = getFirestore(app);

let user;
try {
  const cred = await signInWithEmailAndPassword(auth, EMAIL, PASSWORD);
  user = cred.user;
  console.log("Account exists — password verified.");
} catch (err) {
  const code = err?.code || "";
  if (code === "auth/user-not-found" || code === "auth/invalid-credential") {
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        EMAIL,
        PASSWORD
      );
      user = cred.user;
      console.log("Account created.");
    } catch (e2) {
      console.error("Create failed:", e2?.code || e2?.message);
      process.exit(1);
    }
  } else {
    console.error("Sign-in check failed:", code || err?.message);
    process.exit(1);
  }
}

const userRef = doc(db, "users", user.uid);
const snap = await getDoc(userRef);
const existing = snap.exists() ? snap.data() : {};

await setDoc(
  userRef,
  {
    role: "admin",
    status: "Active",
    email: EMAIL,
    emailVerified: true,
    ...(existing.name ? {} : { name: "WingPoll Support" }),
  },
  { merge: true }
);

console.log("Firestore users/" + user.uid, "-> role: admin, status: Active");
console.log("Previous role was:", existing.role || "(none)");
await signOut(auth);
process.exit(0);
