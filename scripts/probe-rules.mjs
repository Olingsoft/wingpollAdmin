// Probe: what can this fresh user write to users/{uid}?
import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithEmailAndPassword,
  signOut,
} from "firebase/auth";
import { getFirestore, doc, setDoc, getDoc } from "firebase/firestore";

const EMAIL = "support@wingpoll.co.ke";
const PASSWORD = process.env.ADMIN_BOOTSTRAP_PASSWORD;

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
const cred = await signInWithEmailAndPassword(auth, EMAIL, PASSWORD);
const uid = cred.user.uid;
const ref = doc(db, "users", uid);

async function attempt(label, data, merge = true) {
  try {
    await setDoc(ref, data, { merge });
    console.log("OK   ", label);
  } catch (e) {
    console.log("DENY ", label, "->", e?.code || e?.message);
  }
}

await attempt("create minimal {email,name,role:user}", {
  email: EMAIL,
  name: "WingPoll Support",
  role: "user",
});
await attempt("update role->admin", { role: "admin" });
await attempt("update status->Active", { status: "Active" });
await attempt("update emailVerified", { emailVerified: true });

const snap = await getDoc(ref);
console.log("doc exists:", snap.exists(), snap.exists() ? snap.data() : "");
await signOut(auth);
process.exit(0);
