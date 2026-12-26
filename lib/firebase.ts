import { initializeApp, getApps, getApp } from "firebase/app";
import { getAnalytics, isSupported, Analytics } from "firebase/analytics";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  sendPasswordResetEmail,
  sendEmailVerification,
  applyActionCode,
  reload,
  signOut,
  updateProfile,
  onAuthStateChanged,
  User as FirebaseUser,
} from "firebase/auth";
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  collection,
  query,
  where,
  writeBatch,
} from "firebase/firestore";
import {
  Advertisement,
  ChatMessage,
  DesktopAdsConfig,
  DesktopSession,
  MaintenanceSettings,
  SubmissionPauseSettings,
  NotificationItem,
  ReferralRecord,
  SiteAnnouncement,
  SoftwareDownload,
  Submission,
  Task,
  Transaction,
  UserProfile,
  UserRole,
  Withdrawal,
} from "./types";

// Official WingPoll production domain
export const WINGPOLL_DOMAIN = (
  process.env.NEXT_PUBLIC_SITE_URL || "https://wingpoll.co.ke"
).replace(/\/$/, "");

// Comma-separated emails that are always granted Super Admin on sign-in.
// Bootstrap/recovery mechanism: these accounts self-heal to role "admin"
// and status "Active" even if the Firestore users doc is missing or wrong.
export const BOOTSTRAP_ADMIN_EMAILS = (
  process.env.NEXT_PUBLIC_ADMIN_EMAILS || ""
)
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);

// Outgoing mail identity used by the Firestore `mail` queue.
// The Trigger Email extension must be configured with matching SMTP credentials
// (e.g. Yahoo SMTP + app password) for these messages to actually send.
export const WINGPOLL_EMAIL_FROM_ADDRESS =
  process.env.NEXT_PUBLIC_EMAIL_FROM_ADDRESS || "wingpollteam@yahoo.com";
export const WINGPOLL_EMAIL_FROM =
  process.env.NEXT_PUBLIC_EMAIL_FROM ||
  `WingPoll <${WINGPOLL_EMAIL_FROM_ADDRESS}>`;

// Your web app's Firebase configuration loaded from .env
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Initialize Firebase App (singleton pattern for Next.js SSR / HMR)
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firebase Authentication, Google Provider & Firestore Database
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({
  prompt: "select_account",
});

// Initialize Firebase Analytics safely on browser client only
let analytics: Analytics | null = null;
if (typeof window !== "undefined") {
  isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics errors in unsupported environments
    });
}

/**
 * Pick a random available Agent Admin or Super Admin from Firestore `users` collection.
 */
export async function pickRandomAvailableAgent(): Promise<{
  id: string;
  name: string;
  email: string;
  role: UserRole;
} | null> {
  try {
    const q = query(
      collection(db, "users"),
      where("role", "in", ["agent-admin", "admin"])
    );
    const snap = await getDocs(q);
    const candidates: UserProfile[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as UserProfile;
      if (data.status !== "Suspended" && data.status !== "Rejected") {
        candidates.push(data);
      }
    });
    if (candidates.length === 0) return null;
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    return {
      id: chosen.id,
      name: chosen.name,
      email: chosen.email,
      role: chosen.role || "agent-admin",
    };
  } catch (err) {
    console.warn("Firestore pickRandomAvailableAgent warning:", err);
    return null;
  }
}

/**
 * Helper to build a UserProfile object and save/merge it into Firestore `users` table
 */
export async function saveUserToFirestore(
  fbUser: FirebaseUser,
  extra?: {
    fullName?: string;
    phone?: string;
    role?: UserRole;
    referralCodeUsed?: string;
    authProvider?: "email" | "google";
    emailVerified?: boolean;
  }
): Promise<UserProfile> {
  const userRef = doc(db, "users", fbUser.uid);
  let existingData: Partial<UserProfile> = {};
  let userDocExists = false;
  let userDocReadFailed = false;

  try {
    const snap = await getDoc(userRef);
    userDocExists = snap.exists();
    if (userDocExists) {
      existingData = snap.data() as Partial<UserProfile>;
    }
  } catch {
    // Proceed even if offline — but flag it so we don't overwrite the
    // existing document with defaulted values below.
    userDocReadFailed = true;
  }

  // Account-linking fallback: Firebase issues a different UID per provider,
  // so an admin who registered with email/password but signs in with Google
  // (or vice versa) lands on a users/{uid} doc that doesn't exist — and
  // would be demoted to role "user". When the UID doc is missing,
  // unreadable, or has no role, inherit identity fields from an existing
  // user doc with the same email so privileged accounts aren't locked out.
  const needsIdentityFallback =
    userDocReadFailed || !userDocExists || !existingData.role;
  if (needsIdentityFallback && fbUser.email) {
    try {
      const emailMatch = (await fetchAllUsersFromFirestore()).find(
        (u) =>
          u.id !== fbUser.uid &&
          u.email?.toLowerCase() === fbUser.email!.toLowerCase()
      );
      if (emailMatch) {
        existingData = {
          ...existingData,
          role: existingData.role ?? emailMatch.role,
          status: existingData.status ?? emailMatch.status,
          referralCode: existingData.referralCode ?? emailMatch.referralCode,
          phone: existingData.phone ?? emailMatch.phone,
          mpesaNumber: existingData.mpesaNumber ?? emailMatch.mpesaNumber,
          emailVerified:
            existingData.emailVerified ?? emailMatch.emailVerified,
          referredByCode:
            existingData.referredByCode ?? emailMatch.referredByCode,
          referredByUserId:
            existingData.referredByUserId ?? emailMatch.referredByUserId,
          referralRewardPaid:
            existingData.referralRewardPaid ?? emailMatch.referralRewardPaid,
        };
      }
    } catch {
      // Ignore — fall through to defaults
    }
  }

  const displayName =
    extra?.fullName?.trim() ||
    fbUser.displayName ||
    existingData.name ||
    (fbUser.email ? fbUser.email.split("@")[0] : "WingPoll User");

  const initials = displayName
    .trim()
    .split(" ")
    .map((p) => p[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);

  const refCode =
    existingData.referralCode ||
    `${
      displayName
        .replace(/[^a-zA-Z]/g, "")
        .toUpperCase()
        .slice(0, 5) || "WING"
    }${fbUser.uid.slice(0, 3).toUpperCase()}`;

  const phoneVal =
    extra?.phone || fbUser.phoneNumber || existingData.phone || "";

  const userEmail = (
    fbUser.email ||
    existingData.email ||
    ""
  ).toLowerCase();
  const isBootstrapAdmin = BOOTSTRAP_ADMIN_EMAILS.includes(userEmail);

  const role: UserRole =
    extra?.role ||
    (isBootstrapAdmin ? "admin" : existingData.role || "user");
  const defaultStatus =
    role === "admin" || role === "agent-admin"
      ? "Active"
      : ("Pending Approval" as const);

  let assignedAgentId = existingData.assignedAgentId;
  let assignedAgentName = existingData.assignedAgentName;
  let assignedAgentEmail = existingData.assignedAgentEmail;
  let assignedAgentRole = existingData.assignedAgentRole;

  if (role === "user" && !assignedAgentId) {
    const chosenAgent = await pickRandomAvailableAgent();
    if (chosenAgent) {
      assignedAgentId = chosenAgent.id;
      assignedAgentName = chosenAgent.name;
      assignedAgentEmail = chosenAgent.email;
      assignedAgentRole = chosenAgent.role;
    }
  }

  const userProfile: UserProfile = {
    id: fbUser.uid,
    name: displayName,
    email: fbUser.email || existingData.email || "",
    phone: phoneVal,
    mpesaNumber: existingData.mpesaNumber || phoneVal,
    role,
    avatarInitials: initials || "WP",
    photoURL: fbUser.photoURL || existingData.photoURL || undefined,
    emailVerified:
      extra?.emailVerified ??
      Boolean(fbUser.emailVerified || existingData.emailVerified),
    authProvider:
      extra?.authProvider ||
      existingData.authProvider ||
      (fbUser.providerData.some((p) => p.providerId === "google.com")
        ? "google"
        : "email"),
    availableBalance: existingData.availableBalance ?? 0,
    totalEarnings: existingData.totalEarnings ?? 0,
    pendingEarnings: existingData.pendingEarnings ?? 0,
    completedTasks: existingData.completedTasks ?? 0,
    totalReferrals: existingData.totalReferrals ?? 0,
    referralEarnings: existingData.referralEarnings ?? 0,
    taskEarnings: existingData.taskEarnings ?? 0,
    referralCode: refCode,
    referralLink: `${WINGPOLL_DOMAIN}/register?ref=${refCode}`,
    referredByCode:
      extra?.referralCodeUsed?.trim().toUpperCase() ||
      existingData.referredByCode ||
      undefined,
    referredByUserId: existingData.referredByUserId || undefined,
    referralRewardPaid: existingData.referralRewardPaid ?? false,
    joinedDate:
      existingData.joinedDate || new Date().toISOString().slice(0, 10),
    status: isBootstrapAdmin
      ? "Active"
      : existingData.status || defaultStatus,
    assignedAgentId,
    assignedAgentName,
    assignedAgentEmail,
    assignedAgentRole,
  };

  // Only persist when the existing doc was read successfully (or genuinely
  // doesn't exist). If the read failed, existingData is empty and writing
  // the profile would merge defaults over real Firestore values — e.g.
  // resetting role to "user" and zeroing balances. Skip the write instead.
  if (userDocReadFailed) {
    console.warn(
      "Firestore saveUserToFirestore: user doc read failed — skipping write to avoid overwriting existing data with defaults."
    );
  } else {
    try {
      const cleanDoc = JSON.parse(JSON.stringify(userProfile));
      await setDoc(userRef, cleanDoc, { merge: true });
    } catch (err) {
      console.warn("Firestore saveUserToFirestore warning:", err);
    }
  }

  return userProfile;
}

/**
 * Fetch all users from Firestore `users` table
 */
export async function fetchAllUsersFromFirestore(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(collection(db, "users"));
    const list: UserProfile[] = [];
    snap.forEach((docSnap) => {
      const data = docSnap.data() as Partial<UserProfile>;
      list.push({
        ...(data as UserProfile),
        // The Firestore document ID is the Firebase UID — always prefer
        // it over a possibly-missing `id` field inside the document.
        id: docSnap.id,
        email: data.email || "",
      });
    });
    return list.sort((a, b) =>
      String(b.joinedDate || "").localeCompare(String(a.joinedDate || ""))
    );
  } catch (err) {
    console.warn("Firestore fetchAllUsersFromFirestore warning:", err);
    return [];
  }
}

/**
 * Fetch all desktop app session records from Firestore `desktop_sessions`
 */
export async function fetchAllDesktopSessionsFromFirestore(): Promise<
  DesktopSession[]
> {
  try {
    const snap = await getDocs(collection(db, "desktop_sessions"));
    const list: DesktopSession[] = [];
    snap.forEach((docSnap) => {
      list.push({ id: docSnap.id, ...(docSnap.data() as Omit<DesktopSession, "id">) });
    });
    return list.sort((a, b) =>
      String(b.endedAt || "").localeCompare(String(a.endedAt || ""))
    );
  } catch {
    return [];
  }
}

/**
 * Default Adsterra placements for the desktop app — mirrors the units
 * already used on the public website.
 */
export const DEFAULT_DESKTOP_ADS_CONFIG: DesktopAdsConfig = {
  enabled: true,
  rotateSeconds: 30,
  placements: [
    {
      id: "banner-468x60",
      name: "Banner 468×60",
      type: "banner",
      enabled: true,
      key: "68e0a09bbc820de3b32c8d245eebb01f",
      scriptUrl: "https://bauval.org/22/68e0a09bbc820de3b32c8d245eebb01f",
      width: 468,
      height: 60,
    },
    {
      id: "native-1",
      name: "Native Ad",
      type: "native",
      enabled: true,
      key: "74b05cb9a8071cb8f3021300c428446f",
      scriptUrl: "https://bauval.org/21/74b05cb9a8071cb8f3021300c428446f",
      height: 320,
    },
  ],
};

const DESKTOP_ADS_DOC = doc(db, "settings", "desktopAds");

/**
 * Fetch the desktop ads configuration from Firestore `settings/desktopAds`.
 * Falls back to the built-in defaults when unset or unreadable.
 */
export async function fetchDesktopAdsConfig(): Promise<DesktopAdsConfig> {
  try {
    const snap = await getDoc(DESKTOP_ADS_DOC);
    if (!snap.exists()) return DEFAULT_DESKTOP_ADS_CONFIG;
    const data = snap.data() as Partial<DesktopAdsConfig>;
    return {
      enabled: data.enabled ?? DEFAULT_DESKTOP_ADS_CONFIG.enabled,
      rotateSeconds:
        data.rotateSeconds ?? DEFAULT_DESKTOP_ADS_CONFIG.rotateSeconds,
      placements:
        Array.isArray(data.placements) && data.placements.length > 0
          ? data.placements
          : DEFAULT_DESKTOP_ADS_CONFIG.placements,
    };
  } catch {
    return DEFAULT_DESKTOP_ADS_CONFIG;
  }
}

/**
 * Save the desktop ads configuration to Firestore `settings/desktopAds`.
 */
export async function saveDesktopAdsConfig(config: DesktopAdsConfig) {
  try {
    await setDoc(DESKTOP_ADS_DOC, JSON.parse(JSON.stringify(config)), {
      merge: true,
    });
  } catch (err) {
    console.warn("Firestore saveDesktopAdsConfig warning:", err);
  }
}

/**
 * Site announcement banner + maintenance mode.
 * Docs: `settings/announcement`, `settings/maintenance` — read publicly
 * by the earner portal, writable only by admins (see firestore.rules).
 */
export async function fetchSiteAnnouncement(): Promise<SiteAnnouncement> {
  try {
    const snap = await getDoc(doc(db, "settings", "announcement"));
    if (snap.exists()) {
      const data = snap.data();
      return {
        message: String(data.message ?? ""),
        active: Boolean(data.active),
        updatedAt: data.updatedAt,
      };
    }
  } catch {
    // Ignore
  }
  return { message: "", active: false };
}

export async function saveSiteAnnouncement(data: SiteAnnouncement) {
  try {
    await setDoc(
      doc(db, "settings", "announcement"),
      { ...JSON.parse(JSON.stringify(data)), updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore saveSiteAnnouncement warning:", err);
    throw err;
  }
}

export async function fetchMaintenanceSettings(): Promise<MaintenanceSettings> {
  try {
    const snap = await getDoc(doc(db, "settings", "maintenance"));
    if (snap.exists()) {
      const data = snap.data();
      return {
        enabled: Boolean(data.enabled),
        message: String(data.message ?? ""),
        updatedAt: data.updatedAt,
      };
    }
  } catch {
    // Ignore
  }
  return { enabled: false, message: "" };
}

export async function saveMaintenanceSettings(data: MaintenanceSettings) {
  try {
    await setDoc(
      doc(db, "settings", "maintenance"),
      { ...JSON.parse(JSON.stringify(data)), updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore saveMaintenanceSettings warning:", err);
    throw err;
  }
}

export async function fetchSubmissionPauseSettings(): Promise<SubmissionPauseSettings> {
  try {
    const snap = await getDoc(doc(db, "settings", "submissionPause"));
    if (snap.exists()) {
      const data = snap.data();
      return {
        paused: Boolean(data.paused),
        message: String(data.message ?? ""),
        updatedAt: data.updatedAt,
      };
    }
  } catch {
    // Ignore
  }
  return { paused: false, message: "" };
}

export async function saveSubmissionPauseSettings(data: SubmissionPauseSettings) {
  try {
    await setDoc(
      doc(db, "settings", "submissionPause"),
      { ...JSON.parse(JSON.stringify(data)), updatedAt: new Date().toISOString() },
      { merge: true }
    );
  } catch (err) {
    console.warn("Firestore saveSubmissionPauseSettings warning:", err);
    throw err;
  }
}

/**
 * Create a new Admin or Agent Admin account in Firebase Auth (using a secondary app instance
 * so the current admin session is not interrupted) AND save to Firestore `users` table with the selected role
 */
export async function createAdminAccountInFirebase(params: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  role?: "admin" | "agent-admin";
}): Promise<UserProfile> {
  const targetRole: "admin" | "agent-admin" =
    params.role === "agent-admin" ? "agent-admin" : "admin";
  const secondaryAppName = "WingPollSecondaryAdminApp";
  const existingSecondary = getApps().find(
    (a) => a.name === secondaryAppName
  );
  const secondaryApp =
    existingSecondary || initializeApp(firebaseConfig, secondaryAppName);
  const secondaryAuth = getAuth(secondaryApp);

  const credential = await createUserWithEmailAndPassword(
    secondaryAuth,
    params.email,
    params.password
  );

  if (params.fullName.trim()) {
    await updateProfile(credential.user, {
      displayName: params.fullName.trim(),
    });
  }

  // Save to primary Firestore `users` collection with selected role
  const adminProfile = await saveUserToFirestore(credential.user, {
    fullName: params.fullName,
    phone: params.phone,
    role: targetRole,
    authProvider: "email",
    // Admin-created accounts are trusted — mark email verified automatically.
    emailVerified: true,
  });

  // Sign out secondary auth instance cleanly
  await signOut(secondaryAuth);

  return adminProfile;
}

/**
 * Update a user's fields in Firestore `users` collection
 */
export async function updateUserInFirestore(
  userId: string,
  updates: Partial<UserProfile>
) {
  if (!userId) return;
  try {
    const userRef = doc(db, "users", userId);
    const cleanUpdates = JSON.parse(JSON.stringify(updates));
    await setDoc(userRef, cleanUpdates, { merge: true });
  } catch {
    // Ignore
  }
}

/**
 * Reliably grant task reward to an earner's account in Firestore by reading
 * their latest user document and crediting availableBalance, totalEarnings,
 * taskEarnings, completedTasks, and decrementing pendingEarnings.
 */
export async function grantTaskRewardToUserInFirestore(
  userId: string,
  reward: number,
  wasPending = true
): Promise<Partial<UserProfile> | null> {
  if (!userId) return null;
  try {
    const userRef = doc(db, "users", userId);
    const snap = await getDoc(userRef);
    const data = snap.exists() ? (snap.data() as Partial<UserProfile>) : {};

    const updatedFields: Partial<UserProfile> = {
      availableBalance: Number(data.availableBalance ?? 0) + reward,
      totalEarnings: Number(data.totalEarnings ?? 0) + reward,
      taskEarnings: Number(data.taskEarnings ?? 0) + reward,
      pendingEarnings: wasPending
        ? Math.max(0, Number(data.pendingEarnings ?? 0) - reward)
        : Number(data.pendingEarnings ?? 0),
      completedTasks: Number(data.completedTasks ?? 0) + 1,
    };

    await setDoc(userRef, updatedFields, { merge: true });
    return updatedFields;
  } catch (err) {
    console.warn("Firestore grantTaskRewardToUserInFirestore warning:", err);
    return null;
  }
}

/**
 * Reverse a task submission's balance impact in Firestore by reading the
 * earner's latest user document and deducting the reward. Mirrors
 * grantTaskRewardToUserInFirestore — used when an admin removes a
 * submission from the user detail page.
 */
export async function deductTaskSubmissionFromUserInFirestore(
  userId: string,
  reward: number,
  wasPending = false,
  wasApproved = false
): Promise<Partial<UserProfile> | null> {
  if (!userId) return null;
  try {
    const userRef = doc(db, "users", userId);
    const snap = await getDoc(userRef);
    const data = snap.exists() ? (snap.data() as Partial<UserProfile>) : {};

    const updatedFields: Partial<UserProfile> = wasApproved
      ? {
          availableBalance: Math.max(
            0,
            Number(data.availableBalance ?? 0) - reward
          ),
          totalEarnings: Math.max(
            0,
            Number(data.totalEarnings ?? 0) - reward
          ),
          taskEarnings: Math.max(0, Number(data.taskEarnings ?? 0) - reward),
          completedTasks: Math.max(0, Number(data.completedTasks ?? 0) - 1),
        }
      : wasPending
      ? {
          pendingEarnings: Math.max(
            0,
            Number(data.pendingEarnings ?? 0) - reward
          ),
        }
      : {};

    if (Object.keys(updatedFields).length === 0) return {};
    await setDoc(userRef, updatedFields, { merge: true });
    return updatedFields;
  } catch (err) {
    console.warn(
      "Firestore deductTaskSubmissionFromUserInFirestore warning:",
      err
    );
    return null;
  }
}

export async function adjustUserPendingEarningsInFirestore(
  userId: string,
  delta: number
): Promise<number | null> {
  if (!userId) return null;
  try {
    const userRef = doc(db, "users", userId);
    const snap = await getDoc(userRef);
    const data = snap.exists() ? (snap.data() as Partial<UserProfile>) : {};
    const nextPending = Math.max(0, Number(data.pendingEarnings ?? 0) + delta);
    await setDoc(userRef, { pendingEarnings: nextPending }, { merge: true });
    return nextPending;
  } catch {
    return null;
  }
}

/**
 * Tasks collection helpers
 */
export async function saveTaskToFirestore(task: Task) {
  try {
    const taskRef = doc(db, "tasks", task.id);
    const cleanTask = JSON.parse(JSON.stringify(task));
    await setDoc(taskRef, cleanTask, { merge: true });
  } catch (err) {
    console.warn("Firestore saveTaskToFirestore warning:", err);
  }
}

export async function fetchAllTasksFromFirestore(): Promise<Task[]> {
  try {
    const snap = await getDocs(collection(db, "tasks"));
    const list: Task[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as Task);
    });
    return list;
  } catch {
    return [];
  }
}

export async function deleteTaskFromFirestore(taskId: string) {
  try {
    await deleteDoc(doc(db, "tasks", taskId));
  } catch {
    // Ignore
  }
}

/**
 * Submissions collection helpers
 */
export async function saveSubmissionToFirestore(sub: Submission) {
  try {
    const cleanSub = JSON.parse(JSON.stringify(sub));
    await setDoc(doc(db, "submissions", sub.id), cleanSub, { merge: true });
  } catch (err) {
    console.warn("Firestore saveSubmissionToFirestore warning:", err);
  }
}

export async function deleteSubmissionFromFirestore(submissionId: string) {
  try {
    await deleteDoc(doc(db, "submissions", submissionId));
  } catch {
    // Ignore
  }
}

export async function fetchAllSubmissionsFromFirestore(): Promise<
  Submission[]
> {
  try {
    const snap = await getDocs(collection(db, "submissions"));
    const list: Submission[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as Submission);
    });
    return list;
  } catch {
    return [];
  }
}

/**
 * Withdrawals collection helpers
 */
export async function saveWithdrawalToFirestore(wth: Withdrawal) {
  try {
    const cleanWth = JSON.parse(JSON.stringify(wth));
    await setDoc(doc(db, "withdrawals", wth.id), cleanWth, { merge: true });
  } catch (err) {
    console.warn("Firestore saveWithdrawalToFirestore warning:", err);
  }
}

export async function fetchAllWithdrawalsFromFirestore(): Promise<
  Withdrawal[]
> {
  try {
    const snap = await getDocs(collection(db, "withdrawals"));
    const list: Withdrawal[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as Withdrawal);
    });
    return list;
  } catch {
    return [];
  }
}

/**
 * Transactions collection helpers
 */
export async function saveTransactionToFirestore(txn: Transaction) {
  try {
    const cleanTxn = JSON.parse(JSON.stringify(txn));
    await setDoc(doc(db, "transactions", txn.id), cleanTxn, { merge: true });
  } catch (err) {
    console.warn("Firestore saveTransactionToFirestore warning:", err);
  }
}

export interface OutgoingMail {
  to: string;
  subject: string;
  html: string;
  text?: string;
  from?: string;
  replyTo?: string;
}

function buildMailDocument(mail: OutgoingMail) {
  return {
    to: mail.to,
    from: mail.from ?? WINGPOLL_EMAIL_FROM,
    replyTo: mail.replyTo ?? WINGPOLL_EMAIL_FROM_ADDRESS,
    message: {
      subject: mail.subject,
      html: mail.html,
      ...(mail.text ? { text: mail.text } : {}),
    },
  };
}

/**
 * Queue a transactional email via the Firestore `mail` collection.
 * Requires the "Trigger Email" Firebase extension (or equivalent
 * mail-handler) — the doc sits harmlessly if it isn't installed.
 */
export async function queueMailToFirestore(mail: OutgoingMail) {
  try {
    const ref = doc(collection(db, "mail"));
    await setDoc(ref, buildMailDocument(mail));
  } catch (err) {
    console.warn("Firestore queueMailToFirestore warning:", err);
  }
}

/**
 * Queue many emails at once using Firestore write batches.
 * Used by the admin Email tab for all-user / selected-user campaigns.
 */
export async function queueMailBatchToFirestore(mails: OutgoingMail[]) {
  if (mails.length === 0) return;

  const BATCH_SIZE = 400;
  for (let i = 0; i < mails.length; i += BATCH_SIZE) {
    const batch = writeBatch(db);
    const mailCollection = collection(db, "mail");
    mails.slice(i, i + BATCH_SIZE).forEach((mail) => {
      batch.set(doc(mailCollection), buildMailDocument(mail));
    });
    await batch.commit();
  }
}

export async function fetchAllTransactionsFromFirestore(): Promise<
  Transaction[]
> {
  try {
    const snap = await getDocs(collection(db, "transactions"));
    const list: Transaction[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as Transaction);
    });
    return list;
  } catch {
    return [];
  }
}

/**
 * Referrals collection helpers
 */
export async function saveReferralToFirestore(ref: ReferralRecord) {
  try {
    const cleanRef = JSON.parse(JSON.stringify(ref));
    await setDoc(doc(db, "referrals", ref.id), cleanRef, { merge: true });
  } catch (err) {
    console.warn("Firestore saveReferralToFirestore warning:", err);
  }
}

export async function fetchAllReferralsFromFirestore(): Promise<
  ReferralRecord[]
> {
  try {
    const snap = await getDocs(collection(db, "referrals"));
    const list: ReferralRecord[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as ReferralRecord);
    });
    return list;
  } catch {
    return [];
  }
}

/**
 * Advertisements collection helpers
 */
export async function saveAdToFirestore(ad: Advertisement) {
  try {
    const cleanAd = JSON.parse(JSON.stringify(ad));
    await setDoc(doc(db, "ads", ad.id), cleanAd, { merge: true });
  } catch (err) {
    console.warn("Firestore saveAdToFirestore warning:", err);
  }
}

export async function fetchAllAdsFromFirestore(): Promise<Advertisement[]> {
  try {
    const snap = await getDocs(collection(db, "ads"));
    const list: Advertisement[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as Advertisement);
    });
    return list;
  } catch {
    return [];
  }
}

export async function deleteTransactionFromFirestore(txnId: string) {
  try {
    await deleteDoc(doc(db, "transactions", txnId));
  } catch {
    // Ignore
  }
}

export async function deleteAdFromFirestore(adId: string) {
  try {
    await deleteDoc(doc(db, "ads", adId));
  } catch {
    // Ignore
  }
}

/**
 * Notifications collection helpers
 */
export async function saveNotificationToFirestore(notif: NotificationItem) {
  try {
    const cleanNotif = JSON.parse(JSON.stringify(notif));
    await setDoc(doc(db, "notifications", notif.id), cleanNotif, {
      merge: true,
    });
  } catch {
    // Ignore
  }
}

export async function fetchAllNotificationsFromFirestore(): Promise<
  NotificationItem[]
> {
  try {
    const snap = await getDocs(collection(db, "notifications"));
    const list: NotificationItem[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as NotificationItem);
    });
    return list;
  } catch {
    return [];
  }
}

/**
 * Sign in with Email & Password
 */
export async function loginWithEmail(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  await saveUserToFirestore(credential.user);
  return credential.user;
}

/**
 * Link a newly registered user to their referrer and create a ReferralRecord in Firestore
 */
export async function linkReferralOnRegistration(
  newUser: UserProfile,
  referralCodeUsed?: string
): Promise<ReferralRecord | null> {
  const cleanCode = (referralCodeUsed || newUser.referredByCode || "")
    .trim()
    .toUpperCase();
  if (!cleanCode) return null;

  try {
    const allUsers = await fetchAllUsersFromFirestore();
    const referrer = allUsers.find(
      (u) =>
        u.referralCode?.toUpperCase() === cleanCode && u.id !== newUser.id
    );
    if (!referrer) return null;

    // Check if a ReferralRecord already exists for this referred user
    const existingReferrals = await fetchAllReferralsFromFirestore();
    const existingRecord = existingReferrals.find(
      (r) =>
        r.referredUserId === newUser.id ||
        (newUser.email &&
          r.referredEmail?.toLowerCase() === newUser.email.toLowerCase())
    );
    if (existingRecord) return existingRecord;

    const refRecord: ReferralRecord = {
      id: `ref-${newUser.id.slice(0, 8)}`,
      referrerId: referrer.id,
      referrerName: referrer.name,
      referrerCode: referrer.referralCode,
      referredUserId: newUser.id,
      referredEmail: newUser.email,
      referredName: newUser.name,
      referredPhone: newUser.phone || "—",
      registrationDate: new Date().toISOString().slice(0, 10),
      createdAt: new Date().toISOString(),
      tasksCompleted: 0,
      status: "Pending Approval",
      rewardEarned: 0,
    };

    await saveReferralToFirestore(refRecord);

    // Save referrer link on the referred user's document
    await updateUserInFirestore(newUser.id, {
      referredByCode: referrer.referralCode,
      referredByUserId: referrer.id,
      referralRewardPaid: false,
    });

    // Increment totalReferrals on the referrer's user document
    const referrerRef = doc(db, "users", referrer.id);
    const referrerSnap = await getDoc(referrerRef);
    const referrerData = referrerSnap.exists()
      ? (referrerSnap.data() as Partial<UserProfile>)
      : {};
    await setDoc(
      referrerRef,
      {
        totalReferrals: Number(referrerData.totalReferrals ?? 0) + 1,
      },
      { merge: true }
    );

    return refRecord;
  } catch (err) {
    console.warn("Firestore linkReferralOnRegistration warning:", err);
    return null;
  }
}

/**
 * Reliably grant the referral reward (default KSh 20) to the referrer's Firestore account
 * when a referred user is approved by Admin (or completes a task), ensuring it is paid once.
 */
export async function grantReferralRewardInFirestore(
  referredUserId: string,
  bonusAmount = 20,
  incrementTaskCount = false
): Promise<{
  referrerId: string;
  updatedReferrerFields: Partial<UserProfile>;
  updatedReferralRecord: ReferralRecord;
  transaction?: Transaction;
  notification?: NotificationItem;
} | null> {
  if (!referredUserId) return null;

  try {
    const referredRef = doc(db, "users", referredUserId);
    const referredSnap = await getDoc(referredRef);
    const referredData = referredSnap.exists()
      ? (referredSnap.data() as Partial<UserProfile>)
      : {};

    const allReferrals = await fetchAllReferralsFromFirestore();
    const refRecord = allReferrals.find(
      (r) =>
        r.referredUserId === referredUserId ||
        (referredData.email &&
          r.referredEmail &&
          r.referredEmail.toLowerCase() === referredData.email.toLowerCase()) ||
        (referredData.name && r.referredName === referredData.name)
    );

    const referrerId = refRecord?.referrerId || referredData.referredByUserId;

    // If the user has referredByCode on their profile but no referral record yet, look up referrer by code
    let resolvedReferrerId = referrerId;
    let resolvedReferrerName = refRecord?.referrerName || "";
    let resolvedReferrerCode =
      refRecord?.referrerCode || referredData.referredByCode || "";

    if (!resolvedReferrerId && resolvedReferrerCode) {
      const allUsers = await fetchAllUsersFromFirestore();
      const foundReferrer = allUsers.find(
        (u) =>
          u.referralCode?.toUpperCase() ===
            resolvedReferrerCode.toUpperCase() && u.id !== referredUserId
      );
      if (foundReferrer) {
        resolvedReferrerId = foundReferrer.id;
        resolvedReferrerName = foundReferrer.name;
        resolvedReferrerCode = foundReferrer.referralCode;
      }
    }

    if (!resolvedReferrerId) return null;

    const alreadyPaid =
      Boolean(referredData.referralRewardPaid) ||
      Boolean(refRecord && refRecord.rewardEarned > 0);

    const nextTasksCompleted = refRecord
      ? refRecord.tasksCompleted + (incrementTaskCount ? 1 : 0)
      : incrementTaskCount
      ? 1
      : 0;

    if (alreadyPaid) {
      if (refRecord && incrementTaskCount) {
        const updatedRecord: ReferralRecord = {
          ...refRecord,
          tasksCompleted: nextTasksCompleted,
          status: "Active",
        };
        await saveReferralToFirestore(updatedRecord);
        return {
          referrerId: resolvedReferrerId,
          updatedReferrerFields: {},
          updatedReferralRecord: updatedRecord,
        };
      }
      return null;
    }

    // Read referrer's user document and credit KSh bonusAmount
    const referrerRef = doc(db, "users", resolvedReferrerId);
    const referrerSnap = await getDoc(referrerRef);
    const referrerData = referrerSnap.exists()
      ? (referrerSnap.data() as Partial<UserProfile>)
      : {};

    const updatedReferrerFields: Partial<UserProfile> = {
      availableBalance: Number(referrerData.availableBalance ?? 0) + bonusAmount,
      totalEarnings: Number(referrerData.totalEarnings ?? 0) + bonusAmount,
      referralEarnings: Number(referrerData.referralEarnings ?? 0) + bonusAmount,
    };

    await setDoc(referrerRef, updatedReferrerFields, { merge: true });
    await setDoc(
      referredRef,
      {
        referredByUserId: resolvedReferrerId,
        referredByCode: resolvedReferrerCode,
        referralRewardPaid: true,
      },
      { merge: true }
    );

    const updatedReferralRecord: ReferralRecord = refRecord
      ? {
          ...refRecord,
          referrerId: resolvedReferrerId,
          referrerName: resolvedReferrerName || refRecord.referrerName,
          referrerCode: resolvedReferrerCode || refRecord.referrerCode,
          referredUserId,
          tasksCompleted: nextTasksCompleted,
          status: "Active",
          rewardEarned: bonusAmount,
        }
      : {
          id: `ref-${referredUserId.slice(0, 8)}`,
          referrerId: resolvedReferrerId,
          referrerName: resolvedReferrerName || referrerData.name || "Referrer",
          referrerCode: resolvedReferrerCode || referrerData.referralCode || "",
          referredUserId,
          referredEmail: referredData.email || "",
          referredName: referredData.name || "Referred Earner",
          referredPhone: referredData.phone || "—",
          registrationDate:
            referredData.joinedDate || new Date().toISOString().slice(0, 10),
          createdAt: new Date().toISOString(),
          tasksCompleted: nextTasksCompleted,
          status: "Active",
          rewardEarned: bonusAmount,
        };

    await saveReferralToFirestore(updatedReferralRecord);

    const transaction: Transaction = {
      id: `txn-ref-${Date.now().toString().slice(-5)}`,
      userId: resolvedReferrerId,
      reference: `REF-${Math.floor(10000 + Math.random() * 89999)}`,
      date: new Date().toISOString().slice(0, 10),
      description: `Referral Commission: Invited ${
        referredData.name || updatedReferralRecord.referredName
      }`,
      amount: bonusAmount,
      type: "Referral Reward",
      status: "Completed",
    };
    await saveTransactionToFirestore(transaction);

    const notification: NotificationItem = {
      id: `notif-ref-${Date.now()}`,
      userId: resolvedReferrerId,
      title: `Referral Bonus Credited (+KSh ${bonusAmount})`,
      message: `You earned KSh ${bonusAmount} referral commission for inviting ${
        referredData.name || updatedReferralRecord.referredName
      }! Credited to your Available Balance.`,
      time: new Date().toLocaleString("en-KE", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      }),
      read: false,
      type: "referral",
    };
    await saveNotificationToFirestore(notification);

    return {
      referrerId: resolvedReferrerId,
      updatedReferrerFields,
      updatedReferralRecord,
      transaction,
      notification,
    };
  } catch (err) {
    console.warn("Firestore grantReferralRewardInFirestore warning:", err);
    return null;
  }
}

/**
 * Send or Resend Email Verification Link to the current Firebase user.
 * Uses Firebase's native sendEmailVerification directly so it works reliably across all domains
 * without throwing auth/unauthorized-domain.
 */
export async function sendVerificationEmail(targetUser?: FirebaseUser | null) {
  const userToVerify = targetUser ?? auth.currentUser;
  if (!userToVerify) {
    throw new Error("No signed-in user found to verify.");
  }

  await sendEmailVerification(userToVerify);
}

/**
 * Verify a user's email directly using an oobCode or full verification link from their email
 */
export async function verifyEmailWithActionCode(
  codeOrUrl: string
): Promise<boolean> {
  const trimmed = codeOrUrl.trim();
  if (!trimmed) {
    throw new Error(
      "Please enter the verification link or code from your email."
    );
  }

  let oobCode = trimmed;
  if (trimmed.includes("oobCode=")) {
    try {
      const urlObj = new URL(trimmed);
      oobCode = urlObj.searchParams.get("oobCode") || trimmed;
    } catch {
      const match = trimmed.match(/[?&]oobCode=([^&#\s]+)/);
      if (match?.[1]) {
        oobCode = decodeURIComponent(match[1]);
      }
    }
  }

  await applyActionCode(auth, oobCode);
  if (auth.currentUser) {
    await reload(auth.currentUser);
    await updateUserInFirestore(auth.currentUser.uid, { emailVerified: true });
  }
  return true;
}

/**
 * Register a new normal user account with Email & Password, set Display Name,
 * immediately send the Firebase Email Verification link, save user to Firestore
 * `users` table with role="user" and status="Pending Approval", and link referral code.
 */
export async function registerWithEmail(
  fullName: string,
  email: string,
  password: string,
  phone?: string,
  referralCodeUsed?: string
) {
  const credential = await createUserWithEmailAndPassword(
    auth,
    email,
    password
  );
  if (fullName.trim()) {
    await updateProfile(credential.user, {
      displayName: fullName.trim(),
    });
  }

  // Immediately dispatch verification email to the user's email address
  await sendVerificationEmail(credential.user);

  // Save normal user to Firestore `users` collection with role="user" (status="Pending Approval")
  const newUserProfile = await saveUserToFirestore(credential.user, {
    fullName,
    phone,
    role: "user",
    referralCodeUsed,
    authProvider: "email",
  });

  // If a referral code was provided, link it to the referrer in Firestore
  if (referralCodeUsed?.trim()) {
    await linkReferralOnRegistration(newUserProfile, referralCodeUsed);
  }

  return credential.user;
}

/**
 * Reload current Firebase user from server and return updated emailVerified status
 */
export async function reloadFirebaseUser(): Promise<boolean> {
  if (!auth.currentUser) return false;
  await reload(auth.currentUser);
  if (auth.currentUser.emailVerified) {
    await updateUserInFirestore(auth.currentUser.uid, { emailVerified: true });
  }
  return auth.currentUser.emailVerified;
}

/**
 * Sign in or Register with Google (Gmail) Popup and save user to Firestore `users` table
 */
export async function signInWithGooglePopup(referralCodeUsed?: string) {
  const credential = await signInWithPopup(auth, googleProvider);
  const profile = await saveUserToFirestore(credential.user, {
    authProvider: "google",
    referralCodeUsed,
  });
  if (referralCodeUsed?.trim()) {
    await linkReferralOnRegistration(profile, referralCodeUsed);
  }
  return credential.user;
}

/**
 * Send Password Reset Email via Firebase Auth with redirect back to wingpoll.co.ke
 */
export async function sendFirebasePasswordReset(email: string) {
  try {
    await sendPasswordResetEmail(auth, email, {
      url: `${WINGPOLL_DOMAIN}/login`,
      handleCodeInApp: false,
    });
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code: unknown }).code)
        : "";
    if (
      code === "auth/unauthorized-continue-uri" ||
      code === "auth/invalid-continue-uri" ||
      code === "auth/missing-continue-uri"
    ) {
      await sendPasswordResetEmail(auth, email);
      return;
    }
    throw err;
  }
}

/**
 * Sign out current Firebase user
 */
export async function logoutFirebase() {
  await signOut(auth);
}

/**
 * Convert Firebase Auth error codes into friendly messages
 */
export function getFirebaseAuthErrorMessage(error: unknown): string {
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";

  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password. Please check your credentials and try again.";
    case "auth/email-already-in-use":
      return "An account with this email address already exists.";
    case "auth/weak-password":
      return "Password is too weak. Please use at least 6 characters.";
    case "auth/invalid-email":
      return "Please enter a valid email address.";
    case "auth/invalid-action-code":
      return "That verification code or link is invalid or has already been used.";
    case "auth/expired-action-code":
      return "That verification code or link has expired. Please click 'Resend Verification Email' to get a fresh one.";
    case "auth/popup-closed-by-user":
      return "Google sign-in popup was closed before completing authentication.";
    case "auth/cancelled-popup-request":
      return "Another sign-in popup is already open.";
    case "auth/popup-blocked":
      return "Sign-in popup was blocked by your browser. Please allow popups for this site.";
    case "auth/too-many-requests":
      return "A verification email was just sent recently. Please check your inbox (and spam folder) or wait a minute before requesting another.";
    case "auth/network-request-failed":
      return "Network error. Please check your internet connection and try again.";
    default:
      return error instanceof Error
        ? error.message
        : "Authentication failed. Please try again.";
  }
}

export {
  app,
  auth,
  db,
  googleProvider,
  analytics,
  onAuthStateChanged,
  updateDoc,
};
export type { FirebaseUser };

/**
 * Software Downloads collection helpers — shared with the public
 * wingpoll.co.ke /downloads page (same Firestore project).
 */
export async function saveDownloadToFirestore(item: SoftwareDownload) {
  try {
    const cleanItem = JSON.parse(JSON.stringify(item));
    await setDoc(doc(db, "downloads", item.id), cleanItem, { merge: true });
  } catch (err) {
    console.warn("Firestore saveDownloadToFirestore warning:", err);
  }
}

export async function fetchAllDownloadsFromFirestore(): Promise<
  SoftwareDownload[]
> {
  try {
    const snap = await getDocs(collection(db, "downloads"));
    const list: SoftwareDownload[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as SoftwareDownload);
    });
    return list;
  } catch {
    return [];
  }
}

export async function deleteDownloadFromFirestore(downloadId: string) {
  try {
    await deleteDoc(doc(db, "downloads", downloadId));
  } catch {
    // Ignore
  }
}

/**
 * Chat messages collection helpers (earner <-> admin support chat)
 */
export async function sendChatMessageToFirestore(msg: ChatMessage) {
  const cleanMsg = JSON.parse(JSON.stringify(msg));
  await setDoc(doc(db, "chat_messages", msg.id), cleanMsg, { merge: true });
}

export async function fetchChatMessagesForUserFromFirestore(
  userId: string
): Promise<ChatMessage[]> {
  try {
    const q = query(
      collection(db, "chat_messages"),
      where("threadId", "==", userId)
    );
    const snap = await getDocs(q);
    const list: ChatMessage[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as ChatMessage);
    });
    return list;
  } catch (err) {
    console.warn("Firestore fetchChatMessagesForUser warning:", err);
    return [];
  }
}

export async function fetchAllChatMessagesFromFirestore(): Promise<
  ChatMessage[]
> {
  try {
    const snap = await getDocs(collection(db, "chat_messages"));
    const list: ChatMessage[] = [];
    snap.forEach((docSnap) => {
      list.push(docSnap.data() as ChatMessage);
    });
    return list;
  } catch (err) {
    console.warn("Firestore fetchAllChatMessages warning:", err);
    return [];
  }
}

export async function markChatMessagesReadInFirestore(ids: string[]) {
  try {
    await Promise.all(
      ids.map((id) =>
        setDoc(doc(db, "chat_messages", id), { read: true }, { merge: true })
      )
    );
  } catch {
    // Ignore
  }
}
