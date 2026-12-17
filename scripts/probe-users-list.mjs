// Probe: can the admin account LIST the users collection?
// Usage: ADMIN_PASS=... node scripts/probe-users-list.mjs
import { readFileSync } from "node:fs";
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
} from "firebase/auth";
import {
  getFirestore,
  collection,
  getDocs,
  doc,
  getDoc,
} from "firebase/firestore";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    })
);

const app = initializeApp({
  apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
});

const auth = getAuth(app);
const db = getFirestore(app);
const cred = await signInWithEmailAndPassword(
  auth,
  "support@wingpoll.co.ke",
  process.env.ADMIN_PASS
);
console.log("signed in as", cred.user.uid,
  "| emailVerified:", cred.user.emailVerified);

try {
  const snap = await getDocs(collection(db, "users"));
  console.log("users list OK —", snap.size, "docs");
  snap.forEach((d) => {
    const data = d.data();
    console.log(" -", d.id, "|", data.email, "|", data.role, "|", data.status);
  });
} catch (e) {
  console.log("users LIST DENIED ->", e?.code || e?.message);
}

try {
  const own = await getDoc(doc(db, "users", cred.user.uid));
  console.log("own doc read:", own.exists() ? "OK" : "missing");
} catch (e) {
  console.log("own doc DENIED ->", e?.code || e?.message);
}

process.exit(0);
