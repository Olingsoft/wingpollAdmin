"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  CreditCard,
  Edit3,
  Eye,
  Download,
  FileText,
  FileUp,
  Film,
  FolderOpen,
  History,
  LayoutDashboard,
  Loader2,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  MessageCircle,
  Monitor,
  MonitorPlay,
  MonitorSmartphone,
  MoreVertical,
  PlusCircle,
  Power,
  Settings,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import {
  AdFormat,
  AdPosition,
  ChatMessage,
  DesktopAdsConfig,
  DesktopAdPlacement,
  SoftwareDownload,
  SoftwareFileType,
  SoftwarePlatform,
  Submission,
  SubmissionFormat,
  SubmissionStatus,
  ReferralRecord,
  Task,
  TaskAttachment,
  TaskCategory,
  TaskDifficulty,
  UserProfile,
} from "@/lib/types";
import { formatFileSize, uploadToCloudinary } from "@/lib/cloudinary";
import {
  DEFAULT_DESKTOP_ADS_CONFIG,
  deleteDownloadFromFirestore,
  fetchAllChatMessagesFromFirestore,
  fetchAllDownloadsFromFirestore,
  fetchAllUsersFromFirestore,
  fetchDesktopAdsConfig,
  getFirebaseAuthErrorMessage,
  markChatMessagesReadInFirestore,
  saveDesktopAdsConfig,
  saveDownloadToFirestore,
  sendChatMessageToFirestore,
  WINGPOLL_DOMAIN,
} from "@/lib/firebase";
import { StatsCard } from "@/components/StatsCard";
import { StatusBadge } from "@/components/StatusBadge";
import { AdvertisementBanner } from "@/components/AdvertisementBanner";
import { TransactionTable } from "@/components/TransactionTable";
import { EarningsChart } from "@/components/EarningsChart";
import { AdminEmailTab } from "@/components/AdminEmailTab";
import { SiteControls } from "@/components/SiteControls";
import { Pagination } from "@/components/Pagination";

// Suggested desktop online-presence rates (USD/hour) per rate tier.
const TIER_ONLINE_RATES: Record<string, number> = {
  Basic: 0.1,
  Apprentice: 0.25,
  Advance: 0.5,
  Pro: 1.0,
};

const DOWNLOAD_PLATFORMS: SoftwarePlatform[] = [
  "Windows",
  "Android",
  "macOS",
  "Linux",
  "Other",
];

const DOWNLOAD_ALLOWED_EXTENSIONS = [
  "exe",
  "apk",
  "msi",
  "dmg",
  "zip",
] as const;

function detectDownloadFileType(fileName: string): SoftwareFileType {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (
    ext === "exe" ||
    ext === "apk" ||
    ext === "msi" ||
    ext === "dmg" ||
    ext === "zip"
  ) {
    return ext;
  }
  return "other";
}

function formatChatTime(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-KE", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// submittedAt is stored as a locale string like "21/12/2026, 19:30" — parse it
// explicitly because new Date() would misread the day/month order.
function parseSubmittedAt(value: string): number {
  const match = value.match(
    /(\d{1,2})[/-](\d{1,2})[/-](\d{4}),?\s*(\d{1,2}):(\d{2})/
  );
  if (!match) return 0;
  const [, dd, mm, yyyy, hh, mi] = match;
  return new Date(
    Number(yyyy),
    Number(mm) - 1,
    Number(dd),
    Number(hh),
    Number(mi)
  ).getTime();
}

type AdminSection =
  | "overview"
  | "manage_tasks"
  | "create_task"
  | "submissions"
  | "messages"
  | "users"
  | "email"
  | "create_user"
  | "payouts"
  | "desktop_sessions"
  | "desktop_ads"
  | "file_manager"
  | "referrals"
  | "withdrawals"
  | "transactions"
  | "advertisements"
  | "reports"
  | "settings";

const ADMIN_NAV: {
  id: AdminSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "manage_tasks", label: "Manage Tasks", icon: Briefcase },
  { id: "create_task", label: "Create Task", icon: PlusCircle },
  { id: "submissions", label: "Task Submissions", icon: ClipboardCheck },
  { id: "messages", label: "Messages", icon: MessageCircle },
  { id: "users", label: "Manage Users", icon: Users },
  { id: "email", label: "Email Users", icon: Mail },
  { id: "create_user", label: "Create Admin User", icon: UserPlus },
  { id: "payouts", label: "Pay Users", icon: Wallet },
  { id: "desktop_sessions", label: "Desktop Sessions", icon: MonitorSmartphone },
  { id: "desktop_ads", label: "Desktop Ads", icon: MonitorPlay },
  { id: "file_manager", label: "File Manager", icon: FolderOpen },
  { id: "referrals", label: "Referral Management", icon: UserCheck },
  { id: "withdrawals", label: "Withdrawal Requests", icon: CreditCard },
  { id: "transactions", label: "Transactions", icon: History },
  { id: "advertisements", label: "Advertisements", icon: Megaphone },
  { id: "reports", label: "Reports", icon: BarChart3 },
  { id: "settings", label: "Settings", icon: Settings },
];

export default function AdminDashboardPage() {
  const {
    user,
    firebaseUser,
    authLoading,
    logoutUser,
    allUsers,
    tasks,
    submissions,
    withdrawals,
    transactions,
    referrals,
    ads,
    desktopSessions,
    createAdminAccount,
    createTask,
    updateTask,
    deleteTask,
    toggleTaskActive,
    reviewSubmission,
    deleteSubmissions,
    updateUserEarnings,
    deleteUserEarnings,
    resetAllUserEarnings,
    processWithdrawal,
    createAd,
    toggleAdActive,
    deleteAd,
    toggleUserStatus,
    approveUserAccount,
    updateUserAccountStatus,
    updateUserRole,
    updateUserDesktopRate,
    confirmUserMpesa,
    markUserPaid,
    sendWithdrawalInvite,
    grantReferralBonusManual,
    resetAllReferralRewards,
  } = useApp();

  const [activeTab, setActiveTab] = useState<AdminSection>("overview");
  const [submissionFilter, setSubmissionFilter] = useState<
    "ALL" | SubmissionStatus
  >("ALL");
  const [wipingSubmissions, setWipingSubmissions] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteScope, setDeleteScope] = useState<
    "all" | "pending" | "approved" | "rejected"
  >("all");
  const [deleteProgress, setDeleteProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [subSearch, setSubSearch] = useState("");
  const [subUserFilter, setSubUserFilter] = useState("ALL");
  const [subCategoryFilter, setSubCategoryFilter] = useState("ALL");
  const [subDateFilter, setSubDateFilter] = useState("");
  const [usersPage, setUsersPage] = useState(1);
  const [tasksPage, setTasksPage] = useState(1);
  const [subsPage, setSubsPage] = useState(1);
  const [withdrawalsPage, setWithdrawalsPage] = useState(1);
  const [referralsPage, setReferralsPage] = useState(1);
  const [adsPage, setAdsPage] = useState(1);
  const [payoutsPage, setPayoutsPage] = useState(1);
  const ADMIN_PAGE_SIZE = 10;
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [selectedChatUserId, setSelectedChatUserId] = useState<string | null>(
    null
  );
  const [chatReply, setChatReply] = useState("");
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [broadcastText, setBroadcastText] = useState("");
  const [broadcastSending, setBroadcastSending] = useState(false);
  const [broadcastProgress, setBroadcastProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [chatSending, setChatSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [userSearch, setUserSearch] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userApprovalToast, setUserApprovalToast] = useState<string | null>(
    null
  );
  const [openUserMenuId, setOpenUserMenuId] = useState<string | null>(null);
  const [rateTierDraft, setRateTierDraft] = useState("Basic");
  const [rateDraft, setRateDraft] = useState("0");
  const [onlineRateDraft, setOnlineRateDraft] = useState("");
  const [rateSaving, setRateSaving] = useState(false);
  const [mpesaSaving, setMpesaSaving] = useState(false);
  const [inviteSendingId, setInviteSendingId] = useState<string | null>(
    null
  );
  const [reviewWthId, setReviewWthId] = useState<string | null>(null);
  const [reviewNotes, setReviewNotes] = useState("");
  const [inviteUser, setInviteUser] = useState<UserProfile | null>(null);
  const [earningsUser, setEarningsUser] = useState<UserProfile | null>(null);
  const [earningsEdit, setEarningsEdit] = useState<
    Record<string, string>
  >({});
  const [earningsSaving, setEarningsSaving] = useState(false);
  const [wipingEarnings, setWipingEarnings] = useState(false);
  const [resettingReferrals, setResettingReferrals] = useState(false);
  const [referrerDialogRef, setReferrerDialogRef] =
    useState<ReferralRecord | null>(null);
  const [refGrantAmounts, setRefGrantAmounts] = useState<
    Record<string, string>
  >({});
  const [refGrantingId, setRefGrantingId] = useState<string | null>(null);
  const [referralSearch, setReferralSearch] = useState("");
  const [onlineDesktopUsers, setOnlineDesktopUsers] = useState<UserProfile[]>(
    []
  );

  // Poll for desktop-online users while the Desktop Sessions tab is open.
  // The desktop app heartbeats users/{uid}.desktopLastSeen every ~2 min.
  useEffect(() => {
    if (activeTab !== "desktop_sessions") return;
    let cancelled = false;
    const ONLINE_WINDOW_MS = 5 * 60 * 1000;
    const load = () => {
      fetchAllUsersFromFirestore().then((users) => {
        if (cancelled) return;
        const now = Date.now();
        setOnlineDesktopUsers(
          users
            .filter((u) => {
              if (!u.desktopLastSeen) return false;
              const seen = new Date(u.desktopLastSeen).getTime();
              return !Number.isNaN(seen) && now - seen < ONLINE_WINDOW_MS;
            })
            .sort(
              (a, b) =>
                new Date(b.desktopLastSeen!).getTime() -
                new Date(a.desktopLastSeen!).getTime()
            )
        );
      });
    };
    load();
    const interval = setInterval(load, 60_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [activeTab]);
  const [inviteSubject, setInviteSubject] = useState("");
  const [inviteBody, setInviteBody] = useState("");
  const [desktopAdsDraft, setDesktopAdsDraft] =
    useState<DesktopAdsConfig>(DEFAULT_DESKTOP_ADS_CONFIG);
  const [adsConfigLoaded, setAdsConfigLoaded] = useState(false);
  const [adsConfigSaving, setAdsConfigSaving] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [fileDownloads, setFileDownloads] = useState<SoftwareDownload[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [filesLoaded, setFilesLoaded] = useState(false);
  const [fileUploading, setFileUploading] = useState(false);
  const [fileUploadProgress, setFileUploadProgress] = useState<number | null>(
    null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const [fileSuccess, setFileSuccess] = useState<string | null>(null);
  const [dlName, setDlName] = useState("");
  const [dlDescription, setDlDescription] = useState("");
  const [dlVersion, setDlVersion] = useState("");
  const [dlPlatform, setDlPlatform] = useState<SoftwarePlatform>("Windows");
  const [dlFile, setDlFile] = useState<File | null>(null);
  const dlFileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab") as AdminSection | null;
      if (tab && ADMIN_NAV.some((n) => n.id === tab)) {
        setActiveTab(tab);
      }
      const status = params.get("status");
      if (
        status === "Pending Review" ||
        status === "Approved" ||
        status === "Rejected" ||
        status === "Revision Required"
      ) {
        setSubmissionFilter(status);
      }
    }
  }, []);

  // Poll support-chat messages so the unread badge and Messages tab stay fresh.
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const list = await fetchAllChatMessagesFromFirestore();
      if (cancelled) return;
      list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      setChatMessages(list);
    };
    load();
    const interval = setInterval(load, 15000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    if (activeTab === "desktop_ads" && !adsConfigLoaded) {
      fetchDesktopAdsConfig().then((cfg) => {
        setDesktopAdsDraft(cfg);
        setAdsConfigLoaded(true);
      });
    }
  }, [activeTab, adsConfigLoaded]);

  useEffect(() => {
    if (activeTab === "file_manager" && !filesLoaded) {
      setFilesLoading(true);
      fetchAllDownloadsFromFirestore()
        .then((items) =>
          setFileDownloads(
            items.sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt))
          )
        )
        .finally(() => {
          setFilesLoading(false);
          setFilesLoaded(true);
        });
    }
  }, [activeTab, filesLoaded]);

  const resetDownloadForm = () => {
    setDlName("");
    setDlDescription("");
    setDlVersion("");
    setDlPlatform("Windows");
    setDlFile(null);
    setFileError(null);
    if (dlFileInputRef.current) dlFileInputRef.current.value = "";
  };

  const handleDlFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    setFileError(null);
    if (!selected) {
      setDlFile(null);
      return;
    }
    const ext = selected.name.split(".").pop()?.toLowerCase() ?? "";
    if (
      !DOWNLOAD_ALLOWED_EXTENSIONS.includes(
        ext as (typeof DOWNLOAD_ALLOWED_EXTENSIONS)[number]
      )
    ) {
      setFileError("Only .exe, .apk, .msi, .dmg, and .zip files are allowed.");
      setDlFile(null);
      e.target.value = "";
      return;
    }
    setDlFile(selected);
  };

  const handleDlSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFileError(null);
    setFileSuccess(null);
    if (!dlName.trim()) {
      setFileError("Please enter a software name.");
      return;
    }
    if (!dlFile) {
      setFileError("Please choose a .exe or .apk file to upload.");
      return;
    }
    setFileUploading(true);
    setFileUploadProgress(0);
    try {
      const result = await uploadToCloudinary(
        dlFile,
        "wingpoll_downloads",
        setFileUploadProgress
      );
      const item: SoftwareDownload = {
        id: `dl-${Date.now().toString(36)}-${Math.floor(Math.random() * 999)}`,
        name: dlName.trim(),
        description: dlDescription.trim(),
        version: dlVersion.trim() || undefined,
        platform: dlPlatform,
        fileType: detectDownloadFileType(
          result.originalFilename || dlFile.name
        ),
        fileName: result.originalFilename || dlFile.name,
        fileSize: formatFileSize(result.bytes || dlFile.size),
        fileBytes: result.bytes || dlFile.size,
        fileUrl: result.secureUrl,
        cloudinaryPublicId: result.publicId,
        active: true,
        downloads: 0,
        uploadedAt: new Date().toISOString(),
        uploadedBy: user.email || user.name,
      };
      await saveDownloadToFirestore(item);
      setFileDownloads((prev) => [item, ...prev]);
      setFileSuccess(`"${item.name}" published to the downloads page.`);
      resetDownloadForm();
    } catch (err) {
      setFileError(
        err instanceof Error ? err.message : "Upload failed. Please try again."
      );
    } finally {
      setFileUploading(false);
      setFileUploadProgress(null);
    }
  };

  const handleDlToggleActive = async (item: SoftwareDownload) => {
    const updated = { ...item, active: !item.active };
    setFileDownloads((prev) =>
      prev.map((d) => (d.id === item.id ? updated : d))
    );
    await saveDownloadToFirestore(updated);
  };

  const handleDlDelete = async (item: SoftwareDownload) => {
    if (!window.confirm(`Delete "${item.name}"? This cannot be undone.`)) {
      return;
    }
    setFileDownloads((prev) => prev.filter((d) => d.id !== item.id));
    await deleteDownloadFromFirestore(item.id);
  };

  // Create / Edit Task State
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDesc, setTaskDesc] = useState("");
  const [taskCategory, setTaskCategory] =
    useState<TaskCategory>("Email Extraction");
  const [taskReward, setTaskReward] = useState(75);
  const [taskTime, setTaskTime] = useState("15 mins");
  const [taskDifficulty, setTaskDifficulty] =
    useState<TaskDifficulty>("Easy");
  const [taskSlots, setTaskSlots] = useState(30);
  const [taskDeadline, setTaskDeadline] = useState("2026-11-25");
  const [taskFormat, setTaskFormat] =
    useState<SubmissionFormat>("multiline_text");
  const [taskAttachmentName, setTaskAttachmentName] = useState(
    "Scanned_Batch_Document.png"
  );
  const [taskAttachmentType, setTaskAttachmentType] =
    useState<TaskAttachment["type"]>("image");
  const [taskAttachmentSize, setTaskAttachmentSize] = useState("1.1 MB");
  const [taskAttachmentUrl, setTaskAttachmentUrl] = useState<string>("");
  const [taskCloudinaryId, setTaskCloudinaryId] = useState<string>("");
  const [isUploadingTaskFile, setIsUploadingTaskFile] = useState(false);
  const [taskUploadError, setTaskUploadError] = useState<string | null>(null);
  const [taskSampleContentText, setTaskSampleContentText] = useState(
    "1. Contact: info@kenyabusiness.co.ke | Tel: 0722 000 111\n2. Record verified for extraction."
  );
  const [taskInstructionsText, setTaskInstructionsText] = useState(
    "Download or preview the attached file.\nExtract all required records accurately.\nSubmit your structured answer for review."
  );
  const [taskToast, setTaskToast] = useState<string | null>(null);

  // Create Admin Account / Promote User State
  const [createUserMode, setCreateUserMode] = useState<"create" | "promote">(
    "promote"
  );
  const [selectedPromoteUserId, setSelectedPromoteUserId] = useState("");
  const [promoteUserSearch, setPromoteUserSearch] = useState("");
  const [isPromotingUser, setIsPromotingUser] = useState(false);
  const [adminFullName, setAdminFullName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPhone, setAdminPhone] = useState("0712345678");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminRole, setAdminRole] = useState<"agent-admin" | "admin">(
    "agent-admin"
  );
  const [isCreatingAdmin, setIsCreatingAdmin] = useState(false);
  const [adminFormStatus, setAdminFormStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Advertisement Creation State
  const [adTitle, setAdTitle] = useState("");
  const [adSponsor, setAdSponsor] = useState("");
  const [adDesc, setAdDesc] = useState("");
  const [adCta, setAdCta] = useState("Learn More");
  const [adFormat, setAdFormat] = useState<AdFormat>("banner");
  const [adVideoDuration, setAdVideoDuration] = useState("0:45");
  const [adVastUrl, setAdVastUrl] = useState("");
  const [adPosition, setAdPosition] =
    useState<AdPosition>("task_list_banner");
  const [previewAdId, setPreviewAdId] = useState<string | null>(null);

  // Platform Settings State
  const [minWithdrawalSetting, setMinWithdrawalSetting] = useState(300);
  const [referralBonusSetting, setReferralBonusSetting] = useState(20);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Overview Computed Metrics
  const totalRegisteredUsers = allUsers.length;
  const activeUsersCount = allUsers.filter((u) => u.status === "Active").length;
  const pendingUsersCount = allUsers.filter(
    (u) => u.status === "Pending Approval"
  ).length;
  const totalTasksCount = tasks.length;
  const pendingSubmissionsCount = submissions.filter(
    (s) => s.status === "Pending Review"
  ).length;
  const approvedSubmissionsCount = submissions.filter(
    (s) => s.status === "Approved"
  ).length;
  const submissionStatusCounts: Record<SubmissionStatus, number> = {
    "Pending Review": submissions.filter((s) => s.status === "Pending Review")
      .length,
    "Revision Required": submissions.filter(
      (s) => s.status === "Revision Required"
    ).length,
    Approved: submissions.filter((s) => s.status === "Approved").length,
    Rejected: submissions.filter((s) => s.status === "Rejected").length,
  };
  const filteredUsers = (() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return allUsers;
    return allUsers.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone || "").toLowerCase().includes(q) ||
        (u.mpesaNumber || "").toLowerCase().includes(q)
    );
  })();

  const submissionDeletableIds = (scope: typeof deleteScope) =>
    submissions
      .filter((s) => {
        if (scope === "pending") return s.status === "Pending Review";
        if (scope === "approved") return s.status === "Approved";
        if (scope === "rejected")
          return s.status === "Rejected" || s.status === "Revision Required";
        return true;
      })
      .map((s) => s.id);

  const submissionScopeCounts: Record<typeof deleteScope, number> = {
    all: submissions.length,
    pending: submissions.filter((s) => s.status === "Pending Review").length,
    approved: submissions.filter((s) => s.status === "Approved").length,
    rejected: submissions.filter(
      (s) => s.status === "Rejected" || s.status === "Revision Required"
    ).length,
  };

  const filteredSubmissions = (
    submissionFilter === "ALL"
      ? submissions
      : submissions.filter((s) => s.status === submissionFilter)
  )
    .filter((s) => {
      if (subUserFilter !== "ALL" && s.userId !== subUserFilter) return false;
      if (subCategoryFilter !== "ALL" && s.category !== subCategoryFilter)
        return false;
      if (subDateFilter) {
        const subDay = new Date(parseSubmittedAt(s.submittedAt));
        const filterDay = new Date(`${subDateFilter}T00:00:00`);
        if (subDay.toDateString() !== filterDay.toDateString()) return false;
      }
      if (subSearch.trim()) {
        const q = subSearch.trim().toLowerCase();
        const haystack = `${s.taskTitle} ${s.userName} ${s.userEmail} ${s.category} ${s.id}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    })
    .slice()
    .sort(
      (a, b) => parseSubmittedAt(a.submittedAt) - parseSubmittedAt(b.submittedAt)
    );

  const submissionUsers = Array.from(
    new Map(submissions.map((s) => [s.userId, `${s.userName} (${s.userEmail})`])).entries()
  );
  const submissionCategories = Array.from(
    new Set(submissions.map((s) => s.category).filter(Boolean))
  ).sort();

  const pagedUsers = filteredUsers.slice(
    (usersPage - 1) * ADMIN_PAGE_SIZE,
    usersPage * ADMIN_PAGE_SIZE
  );
  const pagedTasks = tasks.slice(
    (tasksPage - 1) * ADMIN_PAGE_SIZE,
    tasksPage * ADMIN_PAGE_SIZE
  );
  const pagedSubmissions = filteredSubmissions.slice(
    (subsPage - 1) * ADMIN_PAGE_SIZE,
    subsPage * ADMIN_PAGE_SIZE
  );
  const pagedWithdrawals = withdrawals.slice(
    (withdrawalsPage - 1) * ADMIN_PAGE_SIZE,
    withdrawalsPage * ADMIN_PAGE_SIZE
  );
  const referralQuery = referralSearch.trim().toLowerCase();
  const filteredReferrals = (
    referralQuery
      ? referrals.filter((r) =>
          [
            r.referredName,
            r.referredPhone,
            r.referredEmail,
            r.referrerName,
            r.referrerCode,
            r.id,
          ].some((v) => v?.toLowerCase().includes(referralQuery))
        )
      : [...referrals]
  ).sort(
    (a, b) =>
      new Date(b.createdAt || b.registrationDate).getTime() -
      new Date(a.createdAt || a.registrationDate).getTime()
  );
  const pagedReferrals = filteredReferrals.slice(
    (referralsPage - 1) * ADMIN_PAGE_SIZE,
    referralsPage * ADMIN_PAGE_SIZE
  );
  const pagedAds = ads.slice(
    (adsPage - 1) * ADMIN_PAGE_SIZE,
    adsPage * ADMIN_PAGE_SIZE
  );
  const payoutUsers = [...allUsers].sort(
    (a, b) => (b.availableBalance || 0) - (a.availableBalance || 0)
  );
  const pagedPayoutUsers = payoutUsers.slice(
    (payoutsPage - 1) * ADMIN_PAGE_SIZE,
    payoutsPage * ADMIN_PAGE_SIZE
  );

  const handleDeleteSubmissions = async () => {
    const ids = submissionDeletableIds(deleteScope);
    if (ids.length === 0) {
      setDeleteDialogOpen(false);
      return;
    }
    setWipingSubmissions(true);
    setDeleteProgress({ done: 0, total: ids.length });
    try {
      await deleteSubmissions(ids, (done, total) =>
        setDeleteProgress({ done, total })
      );
      setDeleteDialogOpen(false);
    } finally {
      setWipingSubmissions(false);
      setDeleteProgress(null);
    }
  };

  // Support chat: unread earner -> staff messages and per-user threads
  const unreadChatCount = chatMessages.filter(
    (m) => m.senderRole === "user" && !m.read
  ).length;

  const chatThreads = (() => {
    const byUser = new Map<
      string,
      {
        userId: string;
        userName: string;
        userEmail: string;
        lastMessage: ChatMessage;
        unreadCount: number;
      }
    >();
    for (const m of chatMessages) {
      const existing = byUser.get(m.userId);
      const unread =
        (existing?.unreadCount ?? 0) + (m.senderRole === "user" && !m.read ? 1 : 0);
      if (!existing || m.createdAt > existing.lastMessage.createdAt) {
        byUser.set(m.userId, {
          userId: m.userId,
          userName: m.userName,
          userEmail: m.userEmail,
          lastMessage: m,
          unreadCount: unread,
        });
      } else {
        byUser.set(m.userId, { ...existing, unreadCount: unread });
      }
    }
    return Array.from(byUser.values()).sort((a, b) =>
      b.lastMessage.createdAt.localeCompare(a.lastMessage.createdAt)
    );
  })();

  const selectedThreadMessages = selectedChatUserId
    ? chatMessages.filter((m) => m.userId === selectedChatUserId)
    : [];

  const selectedChatUser = selectedChatUserId
    ? allUsers.find((u) => u.id === selectedChatUserId)
    : undefined;
  const selectedChatThread = selectedChatUserId
    ? chatThreads.find((t) => t.userId === selectedChatUserId)
    : undefined;
  const selectedChatDisplayName =
    selectedChatThread?.userName || selectedChatUser?.name || "Earner";
  const selectedChatDisplayEmail =
    selectedChatThread?.userEmail || selectedChatUser?.email || "";

  const openChatThread = (userId: string) => {
    setSelectedChatUserId(userId);
    const unreadIds = chatMessages
      .filter((m) => m.userId === userId && m.senderRole === "user" && !m.read)
      .map((m) => m.id);
    if (unreadIds.length > 0) {
      markChatMessagesReadInFirestore(unreadIds);
      setChatMessages((prev) =>
        prev.map((m) =>
          unreadIds.includes(m.id) ? { ...m, read: true } : m
        )
      );
    }
  };

  const handleSendChatReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatReply.trim();
    if (!text || !selectedChatUserId || chatSending) return;

    const msg: ChatMessage = {
      id:
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      threadId: selectedChatUserId,
      userId: selectedChatUserId,
      userName: selectedChatDisplayName,
      userEmail: selectedChatDisplayEmail,
      senderId: user.id,
      senderName: user.name,
      senderRole: user.role === "agent-admin" ? "agent-admin" : "admin",
      text,
      createdAt: new Date().toISOString(),
      read: false,
    };

    setChatSending(true);
    setChatError(null);
    setChatReply("");
    setChatMessages((prev) => [...prev, msg]);
    try {
      await sendChatMessageToFirestore(msg);
    } catch {
      setChatMessages((prev) => prev.filter((m) => m.id !== msg.id));
      setChatReply(text);
      setChatError("Reply failed to send. Please try again.");
    }
    setChatSending(false);
  };

  const broadcastTargets = allUsers.filter(
    (u) => u.role !== "admin" && u.role !== "agent-admin"
  );

  const handleBroadcast = async () => {
    const text = broadcastText.trim();
    if (!text || broadcastSending || broadcastTargets.length === 0) return;
    if (
      !window.confirm(
        `Send this message to ALL ${broadcastTargets.length} earner accounts? Each user will receive it in their messages thread.`
      )
    ) {
      return;
    }
    setBroadcastSending(true);
    setBroadcastProgress({ done: 0, total: broadcastTargets.length });
    const sentIds: string[] = [];
    try {
      for (let i = 0; i < broadcastTargets.length; i++) {
        const target = broadcastTargets[i];
        const msg: ChatMessage = {
          id:
            typeof crypto !== "undefined" && "randomUUID" in crypto
              ? crypto.randomUUID()
              : `${Date.now()}-${i}-${Math.random().toString(36).slice(2)}`,
          threadId: target.id,
          userId: target.id,
          userName: target.name,
          userEmail: target.email,
          senderId: user.id,
          senderName: user.name,
          senderRole: user.role === "agent-admin" ? "agent-admin" : "admin",
          text,
          createdAt: new Date().toISOString(),
          read: false,
        };
        sentIds.push(msg.id);
        setChatMessages((prev) => [...prev, msg]);
        try {
          await sendChatMessageToFirestore(msg);
        } catch {
          setChatMessages((prev) => prev.filter((m) => m.id !== msg.id));
        }
        setBroadcastProgress({ done: i + 1, total: broadcastTargets.length });
      }
      setBroadcastOpen(false);
      setBroadcastText("");
    } finally {
      setBroadcastSending(false);
      setBroadcastProgress(null);
    }
  };

  const pendingWithdrawalsCount = withdrawals.filter(
    (w) => w.status === "Processing"
  ).length;
  const totalRewardsIssued = allUsers.reduce(
    (sum, u) => sum + u.totalEarnings,
    0
  );

  const startEditTask = (task: Task) => {
    setEditingTaskId(task.id);
    setTaskTitle(task.title);
    setTaskDesc(task.shortDescription);
    setTaskCategory(task.category);
    setTaskReward(task.reward);
    setTaskTime(task.estimatedTime);
    setTaskDifficulty(task.difficulty);
    setTaskSlots(task.availableSlots);
    setTaskDeadline(task.deadline);
    setTaskFormat(task.submissionFormat);
    setTaskAttachmentName(task.attachment.name);
    setTaskAttachmentType(task.attachment.type);
    setTaskAttachmentSize(task.attachment.size || "1.1 MB");
    setTaskAttachmentUrl(task.attachment.previewUrl || "");
    setTaskCloudinaryId(task.attachment.cloudinaryPublicId || "");
    setTaskSampleContentText((task.attachment.sampleContent || []).join("\n"));
    setTaskInstructionsText(task.instructions.join("\n"));
    setActiveTab("create_task");
  };

  const handleTaskFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setTaskUploadError(null);
    setIsUploadingTaskFile(true);
    setTaskAttachmentName(file.name);
    setTaskAttachmentSize(formatFileSize(file.size));

    if (file.type.startsWith("video/")) {
      setTaskAttachmentType("video");
      if (taskCategory !== "Video Extraction") {
        setTaskCategory("Video Extraction");
      }
    } else if (file.type.startsWith("image/")) {
      setTaskAttachmentType("image");
    } else if (file.type === "application/pdf") {
      setTaskAttachmentType("pdf");
    }

    try {
      const uploaded = await uploadToCloudinary(file, "wingpoll_tasks");
      setTaskAttachmentUrl(uploaded.secureUrl);
      setTaskCloudinaryId(uploaded.publicId);
      setTaskAttachmentSize(formatFileSize(uploaded.bytes || file.size));
      if (
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf") ||
        uploaded.format === "pdf"
      ) {
        setTaskAttachmentType("pdf");
      } else if (uploaded.resourceType === "video") {
        setTaskAttachmentType("video");
      } else if (uploaded.resourceType === "image") {
        setTaskAttachmentType("image");
      }
    } catch (err) {
      setTaskUploadError(
        err instanceof Error
          ? err.message
          : "Failed to upload file to Cloudinary."
      );
    } finally {
      setIsUploadingTaskFile(false);
    }
  };

  const handlePromoteUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFormStatus(null);
    if (!selectedPromoteUserId) {
      setAdminFormStatus({
        type: "error",
        message: "Please select a user from the list to promote.",
      });
      return;
    }
    const targetUser = allUsers.find((u) => u.id === selectedPromoteUserId);
    if (!targetUser) {
      setAdminFormStatus({
        type: "error",
        message: "Selected user could not be found.",
      });
      return;
    }
    setIsPromotingUser(true);
    try {
      await updateUserRole(targetUser.id, adminRole);
      const roleLabel =
        adminRole === "agent-admin"
          ? "Agent Admin (agent-admin)"
          : "Super Admin (admin)";
      setAdminFormStatus({
        type: "success",
        message: `${targetUser.name} (${targetUser.email}) has been promoted to ${roleLabel}.`,
      });
      setSelectedPromoteUserId("");
      setPromoteUserSearch("");
    } catch (err) {
      setAdminFormStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to promote user.",
      });
    } finally {
      setIsPromotingUser(false);
    }
  };

  const handleCreateAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminFormStatus(null);
    if (!adminFullName.trim() || !adminEmail.trim() || !adminPassword.trim()) {
      setAdminFormStatus({
        type: "error",
        message: "Please fill in full name, email, and password.",
      });
      return;
    }
    setIsCreatingAdmin(true);
    try {
      const createdAdmin = await createAdminAccount({
        fullName: adminFullName,
        email: adminEmail,
        phone: adminPhone,
        password: adminPassword,
        role: adminRole,
      });
      const roleLabel =
        createdAdmin.role === "agent-admin"
          ? "Agent Admin (agent-admin)"
          : "Super Admin (admin)";
      setAdminFormStatus({
        type: "success",
        message: `${roleLabel} account created for ${createdAdmin.name} (${createdAdmin.email}) and saved to Firestore users table.`,
      });
      setAdminFullName("");
      setAdminEmail("");
      setAdminPassword("");
      setAdminRole("agent-admin");
    } catch (err) {
      setAdminFormStatus({
        type: "error",
        message: getFirebaseAuthErrorMessage(err),
      });
    } finally {
      setIsCreatingAdmin(false);
    }
  };

  const handleSaveTask = (e: React.FormEvent) => {
    e.preventDefault();
    const instructionsList = taskInstructionsText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const sampleContentList = taskSampleContentText
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    const attachmentObj: TaskAttachment = {
      name:
        taskAttachmentName ||
        (taskAttachmentType === "video"
          ? "Task_Source_Video.mp4"
          : "Task_Source_File.png"),
      size: taskAttachmentSize || "1.2 MB",
      type: taskAttachmentType,
      previewUrl: taskAttachmentUrl || undefined,
      cloudinaryPublicId: taskCloudinaryId || undefined,
      sampleContent:
        sampleContentList.length > 0
          ? sampleContentList
          : [
              `SAMPLE CONTENT FOR: ${taskTitle || "New Task"}`,
              "1. Contact: info@kenyabusiness.co.ke | Tel: 0722 000 111",
            ],
    };

    if (editingTaskId) {
      updateTask(editingTaskId, {
        title: taskTitle,
        shortDescription: taskDesc,
        category: taskCategory,
        reward: Number(taskReward),
        estimatedTime: taskTime,
        difficulty: taskDifficulty,
        availableSlots: Number(taskSlots),
        deadline: taskDeadline,
        submissionFormat: taskFormat,
        instructions:
          instructionsList.length > 0
            ? instructionsList
            : ["Follow task instructions carefully."],
        attachment: attachmentObj,
      });
      setTaskToast("Task updated and saved to Firestore!");
      setEditingTaskId(null);
    } else {
      createTask({
        title: taskTitle || "New Digital Microtask",
        shortDescription:
          taskDesc ||
          "Complete the extraction instructions and submit for verification.",
        category: taskCategory,
        reward: Number(taskReward) || 60,
        estimatedTime: taskTime || "15 mins",
        difficulty: taskDifficulty,
        availableSlots: Number(taskSlots) || 25,
        totalSlots: Number(taskSlots) || 25,
        deadline: taskDeadline || "2026-11-30",
        active: true,
        submissionFormat: taskFormat,
        instructions:
          instructionsList.length > 0
            ? instructionsList
            : ["Complete the task and submit for review."],
        attachment: attachmentObj,
      });
      setTaskToast(
        "New task created, uploaded to Cloudinary, and saved to Firestore!"
      );
    }

    setTaskTitle("");
    setTaskDesc("");
    setTaskAttachmentUrl("");
    setTaskCloudinaryId("");
    setTimeout(() => {
      setTaskToast(null);
      setActiveTab("manage_tasks");
    }, 1200);
  };

  const handleAddAd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim() || !adSponsor.trim()) return;
    createAd({
      title: adTitle,
      sponsor: adSponsor,
      description:
        adDesc ||
        "Exclusive partner offer for registered Wingpoll microtask earners.",
      ctaText: adCta || "Learn More",
      ctaUrl: "#partner",
      position: adPosition,
      format: adFormat,
      videoDuration: adFormat === "video" ? adVideoDuration || "0:45" : undefined,
      videoHeadline: adFormat === "video" ? adTitle : undefined,
      vastUrl: adFormat === "video" ? adVastUrl.trim() || undefined : undefined,
      active: true,
      badgeText:
        adFormat === "video" ? "Sponsored Video Ad" : "Sponsored Banner",
    });
    setAdTitle("");
    setAdSponsor("");
    setAdDesc("");
  };

  const downloadUserEmailsCsv = () => {
    const seen = new Set<string>();
    const emails: string[] = [];
    allUsers.forEach((u) => {
      const email = (u.email || "").trim();
      if (!email) return;
      const key = email.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      emails.push(email);
    });
    emails.sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));

    if (emails.length === 0) {
      setUserApprovalToast("No user emails found to download.");
      return;
    }

    const blob = new Blob([emails.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `wingpoll-user-emails-${new Date()
      .toISOString()
      .slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setUserApprovalToast(
      `Downloaded ${emails.length} user email${emails.length === 1 ? "" : "s"} as CSV.`
    );
  };

  // 1. Wait while Firebase Auth & Firestore User Role are loading
  if (authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-sm w-full text-center space-y-3 shadow-xs">
          <Loader2 className="w-8 h-8 animate-spin text-[#16A34A] mx-auto" />
          <h2 className="text-base font-bold text-slate-900">
            Verifying Admin Access...
          </h2>
          <p className="text-xs text-slate-500">
            Checking your authentication session and role in Firestore.
          </p>
        </div>
      </div>
    );
  }

  // 2. Check if user is logged in
  if (!firebaseUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] p-6">
        <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-md w-full text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto text-amber-600">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-900">
              Admin Sign-In Required
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              You must be logged in with an Administrator account (
              <code className="font-mono text-slate-700">role: &quot;admin&quot;</code>) to
              access the WingPoll Admin Portal.
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md transition-colors"
            >
              Log In as Admin
            </Link>
            <a
              href={WINGPOLL_DOMAIN}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              Public Site
            </a>
          </div>
        </div>
      </div>
    );
  }

  // 3. Check admin role — only Super Admins get the full console.
  // Agent Admins use the limited /agent-admin portal instead.
  const hasAdminAccess = user.role === "admin";
  if (!hasAdminAccess) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-md w-full text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900">
              Admin Access Required
            </h1>
            <p className="text-xs text-slate-500 leading-relaxed">
              You are signed in as{" "}
              <strong className="text-slate-800">
                {user.email || firebaseUser.email}
              </strong>{" "}
              with role{" "}
              <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[11px]">
                {user.role || "user"}
              </span>
              . Only accounts with the{" "}
              <code className="font-mono text-[#14532D] font-semibold">
                admin
              </code>{" "}
              role can use this console.
            </p>
            {user.role === "agent-admin" && (
              <p className="text-xs text-slate-500">
                Agent Admins should use the{" "}
                <Link
                  href="/agent-admin"
                  className="font-semibold text-[#16A34A] hover:underline"
                >
                  Agent Admin portal
                </Link>{" "}
                instead.
              </p>
            )}
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={async () => {
                await logoutUser();
              }}
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md transition-colors cursor-pointer"
            >
              Switch Account
            </button>
            <Link
              href="/"
              className="w-full sm:w-auto px-5 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
            >
              Back to Login
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-[#F8FAFC]">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Admin Sidebar */}
      <aside
        className={`fixed top-0 left-0 z-50 h-screen w-64 bg-white border-r border-slate-200 flex flex-col transition-transform duration-200 lg:sticky lg:translate-x-0 ${
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex flex-col items-start">
            <img
              src="/logo.png"
              alt="WingPoll"
              className="h-7 w-auto object-contain object-left"
            />
            <span className="text-[9px] font-semibold uppercase tracking-wider text-[#16A34A] mt-0.5">
              ADMIN CONSOLE
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-400 hover:text-slate-600"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? "bg-[#F0FDF4] text-[#14532D] font-semibold border border-emerald-200"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      active ? "text-[#16A34A]" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {item.id === "submissions" && pendingSubmissionsCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded">
                    {pendingSubmissionsCount}
                  </span>
                )}
                {item.id === "users" && pendingUsersCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-100 text-amber-800 rounded">
                    {pendingUsersCount}
                  </span>
                )}
                {item.id === "withdrawals" && pendingWithdrawalsCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-emerald-100 text-[#14532D] rounded">
                    {pendingWithdrawalsCount}
                  </span>
                )}
                {item.id === "messages" && unreadChatCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold bg-red-100 text-red-700 rounded">
                    {unreadChatCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="p-3 border-t border-slate-200 bg-slate-50/50 space-y-1.5">
          <button
            type="button"
            onClick={async () => {
              await logoutUser();
            }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-md text-xs font-semibold text-red-600 bg-red-50/70 border border-red-200 hover:bg-red-100 cursor-pointer transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Admin Header */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-md text-slate-600 hover:bg-slate-100"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#16A34A]" />
              <h1 className="text-sm sm:text-base font-bold text-slate-900">
                Wingpoll Administration —{" "}
                <span className="text-[#16A34A]">
                  {ADMIN_NAV.find((n) => n.id === activeTab)?.label}
                </span>
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingTaskId(null);
                setActiveTab("create_task");
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#16A34A] text-white rounded-md hover:bg-[#15803d] cursor-pointer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Create Task</span>
            </button>

            {/* Admin Notification Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className="relative p-2 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                aria-label="Admin notifications"
              >
                <Bell className="w-4 h-4" />
                {pendingUsersCount +
                  pendingSubmissionsCount +
                  pendingWithdrawalsCount +
                  unreadChatCount >
                  0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center">
                    {pendingUsersCount +
                      pendingSubmissionsCount +
                      pendingWithdrawalsCount +
                      unreadChatCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Pending Reviews
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {pendingUsersCount === 0 &&
                    pendingSubmissionsCount === 0 &&
                    pendingWithdrawalsCount === 0 &&
                    unreadChatCount === 0 ? (
                      <p className="p-4 text-center text-slate-400">
                        All caught up! No pending reviews.
                      </p>
                    ) : (
                      <>
                        {pendingUsersCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("users");
                              setNotifOpen(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium text-slate-800">
                              New users waiting approval
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              {pendingUsersCount}
                            </span>
                          </button>
                        )}
                        {pendingSubmissionsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("submissions");
                              setNotifOpen(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium text-slate-800">
                              Task submissions to review
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              {pendingSubmissionsCount}
                            </span>
                          </button>
                        )}
                        {pendingWithdrawalsCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("withdrawals");
                              setNotifOpen(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium text-slate-800">
                              Withdrawals to review
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-[#14532D] font-bold text-[10px]">
                              {pendingWithdrawalsCount}
                            </span>
                          </button>
                        )}
                        {unreadChatCount > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveTab("messages");
                              setNotifOpen(false);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between cursor-pointer"
                          >
                            <span className="font-medium text-slate-800">
                              New messages from earners
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-700 font-bold text-[10px]">
                              {unreadChatCount}
                            </span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Admin Name & Email */}
            <div className="hidden md:flex flex-col items-end border-l border-slate-200 pl-3">
              <span className="text-xs font-bold text-slate-900 leading-tight">
                {user.name}
              </span>
              <span className="text-[11px] text-slate-500 leading-tight">
                {user.email}
              </span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {/* 1. ADMIN OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Platform Operations Overview
                </h2>
                <p className="text-xs text-slate-500">
                  Real-time summary of registered earners, tasks, submissions,
                  and M-Pesa payouts.
                </p>
              </div>

              {/* 7 Required Admin Overview Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatsCard
                  title="Total Registered Users"
                  value={`${totalRegisteredUsers}`}
                  subtitle="Verified phone accounts"
                  icon={<Users className="w-5 h-5" />}
                />
                <StatsCard
                  title="Active Users"
                  value={`${activeUsersCount}`}
                  subtitle="Completing tasks this week"
                  icon={<UserCheck className="w-5 h-5" />}
                />
                <StatsCard
                  title="Total Tasks"
                  value={`${totalTasksCount}`}
                  subtitle={`${tasks.filter((t) => t.active).length} active in marketplace`}
                  icon={<Briefcase className="w-5 h-5" />}
                />
                <StatsCard
                  title="Total Rewards Issued"
                  value={`KSh ${totalRewardsIssued.toLocaleString()}`}
                  subtitle="Approved tasks + referrals"
                  icon={<Wallet className="w-5 h-5" />}
                  highlighted
                />
                <StatsCard
                  title="Pending Submissions"
                  value={`${pendingSubmissionsCount}`}
                  subtitle="Awaiting moderator review"
                  icon={<ClipboardCheck className="w-5 h-5" />}
                />
                <StatsCard
                  title="Approved Submissions"
                  value={`${approvedSubmissionsCount}`}
                  subtitle="Quality verified"
                  icon={<CheckCircle2 className="w-5 h-5" />}
                />
                <StatsCard
                  title="Pending Withdrawals"
                  value={`${pendingWithdrawalsCount}`}
                  subtitle="M-Pesa disbursement queue"
                  icon={<CreditCard className="w-5 h-5" />}
                />
              </div>

              {/* Quick Action Queues */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Pending Submissions Queue */}
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Recent Task Submissions Queue
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("submissions")}
                      className="text-xs font-semibold text-[#16A34A] hover:underline cursor-pointer"
                    >
                      Review All ({submissions.length}) →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {submissions.slice(0, 4).map((sub) => (
                      <div
                        key={sub.id}
                        className="py-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {sub.taskTitle}
                          </p>
                          <p className="text-[11px] text-slate-500">
                            by {sub.userName} • KSh {sub.reward}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={sub.status} />
                          <Link
                            href={`/admin/submissions/${sub.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded"
                          >
                            <ClipboardCheck className="w-3.5 h-3.5" />
                            <span>Review</span>
                          </Link>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pending M-Pesa Withdrawals Queue */}
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      M-Pesa Withdrawal Requests
                    </h3>
                    <button
                      type="button"
                      onClick={() => setActiveTab("withdrawals")}
                      className="text-xs font-semibold text-[#16A34A] hover:underline cursor-pointer"
                    >
                      Manage All ({withdrawals.length}) →
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 text-xs">
                    {withdrawals.slice(0, 4).map((wth) => (
                      <div
                        key={wth.id}
                        className="py-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-semibold text-slate-900">
                            {wth.userName} — KSh {wth.amount.toLocaleString()}
                          </p>
                          <p className="text-[11px] text-slate-500 font-mono">
                            M-Pesa: {wth.mpesaNumber} • {wth.reference}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <StatusBadge status={wth.status} />
                          {wth.status === "Processing" && (
                            <button
                              type="button"
                              onClick={() =>
                                processWithdrawal(
                                  wth.id,
                                  "Completed",
                                  "M-Pesa Receipt: SL99P40K2M (Approved by Admin)"
                                )
                              }
                              className="px-2.5 py-1 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded cursor-pointer"
                            >
                              Approve
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 2. MANAGE TASKS */}
          {activeTab === "manage_tasks" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Manage Marketplace Tasks
                  </h2>
                  <p className="text-xs text-slate-500">
                    Edit rewards, available slots, deadlines, or activate and
                    deactivate tasks.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setEditingTaskId(null);
                    setActiveTab("create_task");
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#16A34A] text-white rounded-md hover:bg-[#15803d] cursor-pointer self-start"
                >
                  <PlusCircle className="w-4 h-4" />
                  <span>Create New Task</span>
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Task Title</th>
                        <th className="py-3.5 px-4">Category</th>
                        <th className="py-3.5 px-4">Reward</th>
                        <th className="py-3.5 px-4">Slots</th>
                        <th className="py-3.5 px-4">Deadline</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {pagedTasks.map((task) => (
                        <tr key={task.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900">
                              {task.title}
                            </p>
                            <span className="text-[11px] text-slate-400">
                              Format: {task.submissionFormat} •{" "}
                              {task.attachment.name}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {task.category}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#14532D] whitespace-nowrap">
                            KSh {task.reward}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                            {task.availableSlots} / {task.totalSlots}
                          </td>
                          <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                            {task.deadline}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusBadge
                              status={task.active ? "Active" : "Inactive"}
                            />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => startEditTask(task)}
                                className="p-1.5 text-slate-600 hover:text-[#16A34A] bg-slate-100 rounded cursor-pointer"
                                title="Edit Task"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleTaskActive(task.id)}
                                className="p-1.5 text-slate-600 hover:text-amber-600 bg-slate-100 rounded cursor-pointer"
                                title={
                                  task.active
                                    ? "Deactivate Task"
                                    : "Activate Task"
                                }
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteTask(task.id)}
                                className="p-1.5 text-slate-600 hover:text-red-600 bg-slate-100 rounded cursor-pointer"
                                title="Delete Task"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={tasksPage}
                  totalItems={tasks.length}
                  pageSize={ADMIN_PAGE_SIZE}
                  onPageChange={setTasksPage}
                />
              </div>
            </div>
          )}

          {/* 3. CREATE / EDIT TASK */}
          {activeTab === "create_task" && (
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-base font-bold text-slate-900">
                    {editingTaskId
                      ? `Edit Task (${editingTaskId})`
                      : "Create New Microtask"}
                  </h2>
                  <p className="text-xs text-slate-500">
                    Configure task instructions, reward in KSh, attachment file,
                    and submission format.
                  </p>
                </div>
                {editingTaskId && (
                  <button
                    type="button"
                    onClick={() => setEditingTaskId(null)}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Switch to New Task
                  </button>
                )}
              </div>

              {taskToast && (
                <div className="p-3 rounded-md bg-[#F0FDF4] border border-emerald-200 text-xs font-semibold text-[#14532D]">
                  {taskToast}
                </div>
              )}

              <form onSubmit={handleSaveTask} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Task Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={taskTitle}
                      onChange={(e) => setTaskTitle(e.target.value)}
                      placeholder="e.g. Extract Email Addresses From Scanned Business Directory"
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Short Summary Description *
                    </label>
                    <input
                      type="text"
                      required
                      value={taskDesc}
                      onChange={(e) => setTaskDesc(e.target.value)}
                      placeholder="Brief explanation shown on marketplace task card..."
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Task Category
                    </label>
                    <select
                      value={taskCategory}
                      onChange={(e) => {
                        const cat = e.target.value as TaskCategory;
                        setTaskCategory(cat);
                        if (cat === "Video Extraction") {
                          setTaskAttachmentType("video");
                          setTaskAttachmentName("Business_Clip_Task.mp4");
                          setTaskInstructionsText(
                            "Watch the attached task video carefully.\nPause at key frames and extract all requested names, contacts, or figures from the video.\nEnter the extracted information into the submission form.\nSubmit your work for admin verification."
                          );
                        }
                      }}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value="Video Extraction">
                        Video Extraction (Extract Info From Video)
                      </option>
                      <option value="Email Extraction">Email Extraction</option>
                      <option value="Image to Text">Image to Text</option>
                      <option value="Data Entry">Data Entry</option>
                      <option value="Document Formatting">
                        Document Formatting
                      </option>
                      <option value="PDF Creation">PDF Creation</option>
                      <option value="Text Transcription">
                        Text Transcription
                      </option>
                      <option value="Information Sorting">
                        Information Sorting
                      </option>
                      <option value="Simple Research">Simple Research</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Submission Format
                    </label>
                    <select
                      value={taskFormat}
                      onChange={(e) =>
                        setTaskFormat(e.target.value as SubmissionFormat)
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value="multiline_text">
                        Multiline Text Area
                      </option>
                      <option value="text_input">Single Text Input</option>
                      <option value="structured_table">
                        Structured Table Entry
                      </option>
                      <option value="multiple_fields">
                        Multiple Input Fields
                      </option>
                      <option value="file_upload">File Upload</option>
                      <option value="pdf_upload">PDF Upload</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Task Reward (KSh)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={taskReward}
                      onChange={(e) => setTaskReward(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Available Slots
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={taskSlots}
                      onChange={(e) => setTaskSlots(Number(e.target.value))}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Estimated Completion Time
                    </label>
                    <input
                      type="text"
                      value={taskTime}
                      onChange={(e) => setTaskTime(e.target.value)}
                      placeholder="e.g. 15 mins"
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Task Deadline
                    </label>
                    <input
                      type="date"
                      value={taskDeadline}
                      onChange={(e) => setTaskDeadline(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Difficulty Level
                    </label>
                    <select
                      value={taskDifficulty}
                      onChange={(e) =>
                        setTaskDifficulty(e.target.value as TaskDifficulty)
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value="Easy">Easy</option>
                      <option value="Medium">Medium</option>
                      <option value="Hard">Hard</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Attachment Media Type
                    </label>
                    <select
                      value={taskAttachmentType}
                      onChange={(e) =>
                        setTaskAttachmentType(
                          e.target.value as TaskAttachment["type"]
                        )
                      }
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    >
                      <option value="video">
                        Video File (.mp4, .webm, .mov)
                      </option>
                      <option value="image">
                        Image Scan (.png, .jpg, .webp)
                      </option>
                      <option value="pdf">PDF Document (.pdf)</option>
                      <option value="document">Word / Text Document</option>
                      <option value="spreadsheet">
                        Spreadsheet (.xlsx, .csv)
                      </option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Upload Task Attachment to Cloudinary (Video, Image, PDF,
                      or Document)
                    </label>
                    <div className="border-2 border-dashed border-slate-300 rounded-lg p-5 bg-slate-50/70 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-md bg-white border border-slate-200 flex items-center justify-center text-[#16A34A] shrink-0">
                            {taskAttachmentType === "video" ? (
                              <Film className="w-5 h-5" />
                            ) : (
                              <Upload className="w-5 h-5" />
                            )}
                          </div>
                          <div>
                            <p className="text-xs font-semibold text-slate-800">
                              {isUploadingTaskFile
                                ? "Uploading media to Cloudinary (dp5j28dmc)..."
                                : taskAttachmentUrl
                                ? `Uploaded: ${taskAttachmentName} (${taskAttachmentSize})`
                                : `Attachment Name: ${taskAttachmentName}`}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {taskAttachmentUrl
                                ? `Cloudinary URL: ${taskAttachmentUrl}`
                                : "Upload a video, image, or document file to Cloudinary CDN"}
                            </p>
                          </div>
                        </div>

                        <label className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded-md cursor-pointer shrink-0">
                          {isUploadingTaskFile ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Uploading...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload File to Cloudinary</span>
                            </>
                          )}
                          <input
                            type="file"
                            disabled={isUploadingTaskFile}
                            accept="video/*,image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt"
                            onChange={handleTaskFileUpload}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {taskUploadError && (
                        <p className="text-xs text-red-600 font-medium">
                          {taskUploadError}
                        </p>
                      )}

                      {/* Live Preview of Uploaded Cloudinary Video or Image */}
                      {taskAttachmentUrl && taskAttachmentType === "video" && (
                        <div className="rounded-md overflow-hidden border border-slate-800 bg-black">
                          <video
                            src={taskAttachmentUrl}
                            controls
                            className="w-full max-h-60 object-contain"
                          />
                        </div>
                      )}

                      {taskAttachmentUrl && taskAttachmentType === "image" && (
                        <div className="rounded-md overflow-hidden border border-slate-200 bg-white p-2">
                          <img
                            src={taskAttachmentUrl}
                            alt={taskAttachmentName}
                            className="max-h-56 object-contain mx-auto rounded"
                          />
                        </div>
                      )}

                      {taskAttachmentUrl && taskAttachmentType === "pdf" && (
                        <div className="rounded-md overflow-hidden border border-slate-200 bg-white">
                          <iframe
                            src={`${taskAttachmentUrl}#toolbar=1&navpanes=0`}
                            title={taskAttachmentName}
                            className="w-full h-72 bg-white"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200/80">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Attachment Display File Name
                          </label>
                          <input
                            type="text"
                            value={taskAttachmentName}
                            onChange={(e) =>
                              setTaskAttachmentName(e.target.value)
                            }
                            placeholder="e.g. Product_Demo_Clip.mp4"
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            Direct Media URL (Auto-filled by Cloudinary)
                          </label>
                          <input
                            type="text"
                            value={taskAttachmentUrl}
                            onChange={(e) =>
                              setTaskAttachmentUrl(e.target.value)
                            }
                            placeholder="https://res.cloudinary.com/dp5j28dmc/..."
                            className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md font-mono"
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Step-by-Step Instructions (One instruction per line)
                    </label>
                    <textarea
                      rows={4}
                      value={taskInstructionsText}
                      onChange={(e) => setTaskInstructionsText(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Reference Keyframes / Sample Preview Notes (One line per
                      entry)
                    </label>
                    <textarea
                      rows={3}
                      value={taskSampleContentText}
                      onChange={(e) => setTaskSampleContentText(e.target.value)}
                      placeholder="[00:05] Speaker / Company details..."
                      className="w-full px-3.5 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-md"
                    />
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveTab("manage_tasks")}
                    className="px-4 py-2 text-xs font-medium text-slate-600 bg-slate-100 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md cursor-pointer"
                  >
                    {editingTaskId ? "Save Task Updates" : "Publish Task"}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* 4. SUBMISSION MANAGEMENT */}
          {activeTab === "submissions" && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Task Submissions Moderation
                  </h2>
                  <p className="text-xs text-slate-500">
                    Click &ldquo;Review&rdquo; on any submission to open its
                    dedicated review page and Approve, Request Corrections, or
                    Reject.
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      "ALL",
                      "Pending Review",
                      "Revision Required",
                      "Approved",
                      "Rejected",
                    ] as const
                  ).map((filterVal) => (
                    <button
                      key={filterVal}
                      type="button"
                      onClick={() => setSubmissionFilter(filterVal)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${submissionFilter === filterVal
                        ? "bg-[#14532D] text-white"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                        }`}
                    >
                      {(() => {
                        const label =
                          filterVal === "ALL"
                            ? "All"
                            : filterVal === "Pending Review"
                              ? "Pending"
                              : filterVal === "Revision Required"
                                ? "Request Corrections"
                                : filterVal;
                        const count =
                          filterVal === "ALL"
                            ? submissions.length
                            : submissionStatusCounts[filterVal];
                        return `${label} (${count})`;
                      })()}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setDeleteDialogOpen(true)}
                    disabled={submissions.length === 0}
                    className="px-3 py-1.5 rounded-md text-xs font-semibold bg-red-50 border border-red-200 text-red-700 hover:bg-red-100 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Delete…
                  </button>
                </div>
              </div>

              {/* Search & advanced filters */}
              <div className="flex flex-col lg:flex-row gap-2.5">
                <input
                  type="text"
                  value={subSearch}
                  onChange={(e) => setSubSearch(e.target.value)}
                  placeholder="Search by task, earner name/email, category or ID..."
                  className="flex-1 px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
                />
                <select
                  value={subUserFilter}
                  onChange={(e) => setSubUserFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
                >
                  <option value="ALL">All Earners</option>
                  {submissionUsers.map(([uid, label]) => (
                    <option key={uid} value={uid}>
                      {label}
                    </option>
                  ))}
                </select>
                <select
                  value={subCategoryFilter}
                  onChange={(e) => setSubCategoryFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
                >
                  <option value="ALL">All Types</option>
                  {submissionCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="date"
                  value={subDateFilter}
                  onChange={(e) => setSubDateFilter(e.target.value)}
                  className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-md"
                  title="Filter by submission date"
                />
                {(subSearch || subUserFilter !== "ALL" || subCategoryFilter !== "ALL" || subDateFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSubSearch("");
                      setSubUserFilter("ALL");
                      setSubCategoryFilter("ALL");
                      setSubDateFilter("");
                    }}
                    className="px-3 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Submission / Task</th>
                        <th className="py-3.5 px-4">Earner</th>
                        <th className="py-3.5 px-4">Submitted Date</th>
                        <th className="py-3.5 px-4">Reward</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">
                          Review Submission
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredSubmissions.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 px-4 text-center text-slate-400"
                          >
                            No matching submissions found.
                          </td>
                        </tr>
                      ) : (
                        pagedSubmissions.map((sub) => (
                          <tr key={sub.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-slate-900">
                                {sub.taskTitle}
                              </p>
                              <span className="text-[11px] text-slate-400">
                                #{sub.id} • {sub.category}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <p className="font-medium text-slate-800">
                                {sub.userName}
                              </p>
                              <span className="text-[11px] text-slate-400">
                                {sub.userEmail}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                              {sub.submittedAt}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#14532D] whitespace-nowrap">
                              KSh {sub.reward}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <StatusBadge status={sub.status} />
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              <Link
                                href={`/admin/submissions/${sub.id}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#16A34A] hover:bg-[#15803d] text-white transition-colors"
                              >
                                <ClipboardCheck className="w-3.5 h-3.5" />
                                <span>Review</span>
                              </Link>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={subsPage}
                  totalItems={filteredSubmissions.length}
                  pageSize={ADMIN_PAGE_SIZE}
                  onPageChange={setSubsPage}
                />
              </div>
            </div>
          )}

          {/* Broadcast message to all earners dialog */}
          {broadcastOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
              onClick={() => !broadcastSending && setBroadcastOpen(false)}
            >
              <div
                className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    Message All Earners
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Sends to {broadcastTargets.length} accounts — each user
                    gets it in their own messages thread.
                  </p>
                </div>
                <div className="px-5 py-4">
                  <textarea
                    rows={5}
                    value={broadcastText}
                    onChange={(e) => setBroadcastText(e.target.value)}
                    placeholder="Type your announcement or message to all earners..."
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
                  />
                  {broadcastSending && broadcastProgress && (
                    <div className="mt-3 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                        <span>
                          Sending to {broadcastProgress.done} of{" "}
                          {broadcastProgress.total}…
                        </span>
                        <span>
                          {Math.round(
                            (broadcastProgress.done /
                              broadcastProgress.total) *
                              100
                          )}
                          %
                        </span>
                      </div>
                      <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-[#16A34A] transition-all duration-300"
                          style={{
                            width: `${
                              (broadcastProgress.done /
                                broadcastProgress.total) *
                              100
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setBroadcastOpen(false)}
                    disabled={broadcastSending}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleBroadcast}
                    disabled={
                      broadcastSending ||
                      !broadcastText.trim() ||
                      broadcastTargets.length === 0
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md cursor-pointer disabled:opacity-60"
                  >
                    {broadcastSending
                      ? "Sending..."
                      : `Send to All (${broadcastTargets.length})`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Delete submissions dialog — choose scope */}
          {deleteDialogOpen && (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
              onClick={() => !wipingSubmissions && setDeleteDialogOpen(false)}
            >
              <div
                className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 border-b border-slate-100">
                  <h3 className="text-sm font-bold text-slate-900">
                    Delete Submissions
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Choose how much submission data to remove. Task slots are
                    restored and affected balances are reversed.
                  </p>
                </div>
                <div className="px-5 py-4 space-y-2">
                  {(
                    [
                      ["all", "All submissions"],
                      ["pending", "Pending Review only"],
                      ["approved", "Approved only"],
                      ["rejected", "Rejected & Revision Required"],
                    ] as const
                  ).map(([scope, label]) => (
                    <label
                      key={scope}
                      className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-md border cursor-pointer text-xs font-semibold ${
                        deleteScope === scope
                          ? "border-red-300 bg-red-50 text-red-800"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="inline-flex items-center gap-2">
                        <input
                          type="radio"
                          name="deleteScope"
                          checked={deleteScope === scope}
                          onChange={() => setDeleteScope(scope)}
                          className="accent-red-600"
                        />
                        {label}
                      </span>
                      <span className="text-slate-500 font-normal">
                        {submissionScopeCounts[scope]} item
                        {submissionScopeCounts[scope] === 1 ? "" : "s"}
                      </span>
                    </label>
                  ))}
                </div>
                {wipingSubmissions && deleteProgress && (
                  <div className="px-5 pb-4 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                      <span>
                        Deleting {deleteProgress.done} of{" "}
                        {deleteProgress.total} submissions…
                      </span>
                      <span>
                        {Math.round(
                          (deleteProgress.done / deleteProgress.total) * 100
                        )}
                        %
                      </span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-red-500 transition-all duration-300"
                        style={{
                          width: `${
                            (deleteProgress.done / deleteProgress.total) * 100
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                )}
                <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setDeleteDialogOpen(false)}
                    disabled={wipingSubmissions}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleDeleteSubmissions}
                    disabled={
                      wipingSubmissions ||
                      submissionScopeCounts[deleteScope] === 0
                    }
                    className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                  >
                    {wipingSubmissions
                      ? "Deleting..."
                      : "Delete Selected"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 4b. SUPPORT CHAT MESSAGES */}
          {activeTab === "messages" && (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Earner Messages
                    </h2>
                    <p className="text-xs text-slate-500">
                      Conversations between earners and the admin team. Select a
                      conversation to read and reply.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setBroadcastOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Message All Users ({broadcastTargets.length})</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Conversation list */}
                <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-100 space-y-2">
                    <p className="text-xs font-bold text-slate-900">
                      Conversations ({chatThreads.length})
                    </p>
                    <select
                      value=""
                      onChange={(e) => {
                        if (e.target.value === "__broadcast__") {
                          setBroadcastOpen(true);
                          e.target.value = "";
                          return;
                        }
                        if (e.target.value) openChatThread(e.target.value);
                      }}
                      className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A]"
                    >
                      <option value="">+ Message a user…</option>
                      <option value="__broadcast__">
                        ✉ Message ALL users ({broadcastTargets.length})…
                      </option>
                      {allUsers
                        .filter((u) => u.status === "Active")
                        .map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name} ({u.email})
                          </option>
                        ))}
                    </select>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-[560px] overflow-y-auto">
                    {chatThreads.length === 0 ? (
                      <p className="p-6 text-center text-xs text-slate-400">
                        No messages yet. Earner messages will appear here.
                      </p>
                    ) : (
                      chatThreads.map((thread) => {
                        const active = selectedChatUserId === thread.userId;
                        return (
                          <button
                            key={thread.userId}
                            type="button"
                            onClick={() => openChatThread(thread.userId)}
                            className={`w-full text-left px-4 py-3 flex items-start justify-between gap-2 transition-colors cursor-pointer ${
                              active
                                ? "bg-[#F0FDF4]"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 truncate">
                                {thread.userName}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {thread.userEmail}
                              </p>
                              <p
                                className={`text-[11px] mt-1 truncate ${
                                  thread.unreadCount > 0
                                    ? "font-semibold text-slate-800"
                                    : "text-slate-500"
                                }`}
                              >
                                {thread.lastMessage.senderRole === "user"
                                  ? ""
                                  : `${thread.lastMessage.senderName}: `}
                                {thread.lastMessage.text}
                              </p>
                            </div>
                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                {formatChatTime(thread.lastMessage.createdAt)}
                              </span>
                              {thread.unreadCount > 0 && (
                                <span className="px-1.5 py-0.5 rounded-full bg-red-500 text-white text-[10px] font-bold min-w-[18px] text-center">
                                  {thread.unreadCount}
                                </span>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Thread view + reply */}
                <div className="lg:col-span-8 bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden">
                  {selectedChatUserId ? (
                    <>
                      <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {selectedChatDisplayName}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {selectedChatDisplayEmail}
                          </p>
                        </div>
                      </div>

                      <div className="h-[460px] overflow-y-auto px-4 sm:px-5 py-4 space-y-3 bg-slate-50/60">
                        {selectedThreadMessages.length === 0 && (
                          <div className="h-full flex flex-col items-center justify-center text-center gap-1.5">
                            <MessageCircle className="w-6 h-6 text-slate-300" />
                            <p className="text-xs text-slate-500">
                              No messages yet — say hello to start the
                              conversation.
                            </p>
                          </div>
                        )}
                        {selectedThreadMessages.map((m) => {
                          const fromStaff = m.senderRole !== "user";
                          return (
                            <div
                              key={m.id}
                              className={`flex ${fromStaff ? "justify-end" : "justify-start"}`}
                            >
                              <div
                                className={`max-w-[80%] rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                                  fromStaff
                                    ? "bg-[#16A34A] text-white rounded-br-sm"
                                    : "bg-white border border-slate-200 text-slate-800 rounded-bl-sm"
                                }`}
                              >
                                <p
                                  className={`text-[10px] font-bold uppercase tracking-wide mb-0.5 ${
                                    fromStaff
                                      ? "text-emerald-100"
                                      : "text-[#16A34A]"
                                  }`}
                                >
                                  {fromStaff
                                    ? m.senderName || "Admin"
                                    : m.senderName || "Earner"}
                                </p>
                                <p className="whitespace-pre-wrap break-words">
                                  {m.text}
                                </p>
                                <p
                                  className={`text-[10px] mt-1 ${
                                    fromStaff
                                      ? "text-emerald-100"
                                      : "text-slate-400"
                                  }`}
                                >
                                  {formatChatTime(m.createdAt)}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {chatError && (
                        <div className="px-3.5 pt-3">
                          <p className="text-[11px] font-semibold text-red-600 bg-red-50 border border-red-200 rounded-md px-3 py-1.5">
                            {chatError}
                          </p>
                        </div>
                      )}
                      <form
                        onSubmit={handleSendChatReply}
                        className="border-t border-slate-100 p-3.5 flex items-end gap-2"
                      >
                        <textarea
                          rows={1}
                          value={chatReply}
                          onChange={(e) => setChatReply(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey) {
                              e.preventDefault();
                              handleSendChatReply(e);
                            }
                          }}
                          placeholder="Type a reply to this earner..."
                          className="flex-1 px-3.5 py-2.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A] resize-none"
                        />
                        <button
                          type="submit"
                          disabled={!chatReply.trim() || chatSending}
                          className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] disabled:opacity-50 rounded-md cursor-pointer transition-colors"
                        >
                          {chatSending ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <MessageCircle className="w-3.5 h-3.5" />
                          )}
                          <span>Reply</span>
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="flex-1 min-h-[560px] flex flex-col items-center justify-center text-center gap-2 p-8">
                      <div className="w-11 h-11 rounded-full bg-[#F0FDF4] border border-emerald-200 text-[#16A34A] flex items-center justify-center">
                        <MessageCircle className="w-5 h-5" />
                      </div>
                      <p className="text-sm font-semibold text-slate-800">
                        Select a conversation
                      </p>
                      <p className="text-xs text-slate-500 max-w-xs">
                        Choose an earner on the left to view the message thread
                        and reply.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 5. MANAGE USERS */}
          {activeTab === "users" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Manage Users &amp; Admin Accounts (Firestore Users Table)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Manage registered earners (
                    <code className="font-mono text-slate-700">role: user</code>
                    ), their randomly assigned agents, and admin roles.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 self-start">
                  <button
                    type="button"
                    onClick={downloadUserEmailsCsv}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-white border border-slate-200 text-slate-700 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Download Emails CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAdminFormStatus(null);
                      setActiveTab("create_user");
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-[#16A34A] text-white rounded-md hover:bg-[#15803d] cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Create Admin User</span>
                  </button>
                </div>
              </div>

              {userApprovalToast && (
                <div className="p-3.5 rounded-lg bg-[#F0FDF4] border border-emerald-200 text-xs font-semibold text-[#14532D] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span>{userApprovalToast}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUserApprovalToast(null)}
                    className="p-1 text-emerald-800 hover:text-emerald-950 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs font-bold text-slate-900">
                    All Users ({filteredUsers.length}
                    {userSearch.trim() ? ` of ${allUsers.length}` : ""})
                  </p>
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search by name, email, phone or M-Pesa..."
                    className="w-full sm:w-80 px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A]"
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-4">Role</th>
                        <th className="py-3.5 px-4">Assigned Agent</th>
                        <th className="py-3.5 px-4">M-Pesa Phone</th>
                        <th className="py-3.5 px-4">Available Balance</th>
                        <th className="py-3.5 px-4">Total Earned</th>
                        <th className="py-3.5 px-4">Session Rate</th>
                        <th className="py-3.5 px-4">Tasks Done</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredUsers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={10}
                            className="py-8 px-4 text-center text-slate-400"
                          >
                            No users match your search.
                          </td>
                        </tr>
                      ) : (
                        pagedUsers.map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4">
                            <Link
                              href={`/admin/users/${u.id}`}
                              className="font-semibold text-slate-900 hover:text-[#16A34A] hover:underline"
                            >
                              {u.name}
                            </Link>
                            <span className="text-[11px] text-slate-400 block">
                              {u.email}
                            </span>
                            <div className="flex flex-wrap items-center gap-1 mt-1">
                              <span
                                className={`inline-block px-1.5 py-0.5 rounded border text-[10px] font-semibold ${
                                  u.emailVerified || u.role === "admin"
                                    ? "bg-[#F0FDF4] border-emerald-200 text-[#14532D]"
                                    : "bg-amber-50 border-amber-200 text-amber-800"
                                }`}
                              >
                                {u.emailVerified || u.role === "admin"
                                  ? "Email Verified ✓"
                                  : "Awaiting Email Verification"}
                              </span>
                              {u.referredByCode && (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-[#14532D]">
                                  Referred by: {u.referredByCode}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                                u.role === "admin"
                                  ? "bg-[#14532D] text-white"
                                  : u.role === "agent-admin"
                                  ? "bg-emerald-100 text-[#14532D] border border-emerald-300"
                                  : "bg-slate-100 text-slate-700"
                              }`}
                            >
                              {u.role === "admin"
                                ? "Super Admin"
                                : u.role === "agent-admin"
                                ? "Agent Admin"
                                : "User"}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            {u.role === "user" || !u.role ? (
                              u.assignedAgentName ? (
                                <div>
                                  <p className="font-medium text-slate-800">
                                    {u.assignedAgentName}
                                  </p>
                                  <span className="text-[10px] text-slate-400">
                                    {u.assignedAgentRole === "admin"
                                      ? "Super Admin"
                                      : "Agent Admin"}
                                  </span>
                                </div>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Unassigned
                                </span>
                              )
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                —
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-slate-700">
                            {u.mpesaNumber || u.phone || "—"}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-[#16A34A]">
                            KSh {(u.availableBalance || 0).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-800">
                            KSh {(u.totalEarnings || 0).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {u.sessionRate ? (
                              <div>
                                <span className="inline-block px-1.5 py-0.5 rounded bg-violet-50 border border-violet-200 text-[10px] font-semibold text-violet-800">
                                  {u.rateTier || "Custom"}
                                </span>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                  KSh {u.sessionRate}/session
                                  {u.onlineRateUsd != null &&
                                    u.onlineRateUsd > 0 && (
                                      <span className="text-emerald-600">
                                        {" "}
                                        · ${u.onlineRateUsd}/hr online
                                      </span>
                                    )}
                                </p>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                Not set
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">
                            {u.completedTasks}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <StatusBadge status={u.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5 relative">
                              <Link
                                href={`/admin/users/${u.id}`}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 rounded cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>View</span>
                              </Link>
                              {(u.status === "Pending Approval" ||
                                u.status === "Rejected") && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await approveUserAccount(u.id);
                                    setOpenUserMenuId(null);
                                    setUserApprovalToast(
                                      u.referredByCode
                                        ? `Activated ${u.name}'s account & granted KSh 20 referral bonus to referrer (${u.referredByCode})!`
                                        : `Activated ${u.name}'s earner account! They can now access tasks.`
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded cursor-pointer shadow-2xs"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>Approve</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setRateTierDraft(u.rateTier || "Basic");
                                  setRateDraft(
                                    String(u.sessionRate ?? 0)
                                  );
                                  setOnlineRateDraft(
                                    u.onlineRateUsd != null
                                      ? String(u.onlineRateUsd)
                                      : ""
                                  );
                                  setOpenUserMenuId(u.id);
                                }}
                                className="p-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 cursor-pointer"
                                aria-label={`More actions for ${u.name}`}
                              >
                                <MoreVertical className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={usersPage}
                  totalItems={filteredUsers.length}
                  pageSize={ADMIN_PAGE_SIZE}
                  onPageChange={setUsersPage}
                />
              </div>

              {(() => {
                const selectedActionUser = allUsers.find(
                  (u) => u.id === openUserMenuId
                );
                if (!selectedActionUser) return null;
                return (
                  <div
                    className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
                    onClick={() => setOpenUserMenuId(null)}
                  >
                    <div
                      className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-sm w-full overflow-hidden"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-slate-900 truncate">
                            {selectedActionUser.name}
                          </h3>
                          <p className="text-xs text-slate-500 truncate">
                            {selectedActionUser.email}
                          </p>
                          <div className="flex items-center gap-2 mt-2">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                              {selectedActionUser.role === "admin"
                                ? "Super Admin"
                                : selectedActionUser.role === "agent-admin"
                                ? "Agent Admin"
                                : "User"}
                            </span>
                            <StatusBadge status={selectedActionUser.status} />
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setOpenUserMenuId(null)}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                          aria-label="Close menu"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="p-3 space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenUserMenuId(null);
                            setEarningsUser(selectedActionUser);
                          }}
                          className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer flex items-center gap-2"
                        >
                          <BarChart3 className="w-3.5 h-3.5 text-[#16A34A]" />
                          View Earnings Breakdown
                        </button>

                        {selectedActionUser.role !== "admin" &&
                          (selectedActionUser.role === "agent-admin" ? (
                            <button
                              type="button"
                              onClick={async () => {
                                setOpenUserMenuId(null);
                                await updateUserRole(
                                  selectedActionUser.id,
                                  "user"
                                );
                                setUserApprovalToast(
                                  `${selectedActionUser.name} has been demoted from Agent Admin to User.`
                                );
                              }}
                              className="w-full text-left px-3.5 py-2.5 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-xs font-semibold text-amber-900 transition-colors cursor-pointer"
                            >
                              Demote to User
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  setOpenUserMenuId(null);
                                  await updateUserRole(
                                    selectedActionUser.id,
                                    "agent-admin"
                                  );
                                  setUserApprovalToast(
                                    `${selectedActionUser.name} has been promoted to Agent Admin and can now create tasks & manage submissions.`
                                  );
                                }}
                                className="w-full text-left px-3.5 py-2.5 rounded-lg border border-emerald-200 bg-[#F0FDF4] hover:bg-emerald-100 text-xs font-semibold text-[#14532D] transition-colors cursor-pointer"
                              >
                                Promote to Agent Admin
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  setOpenUserMenuId(null);
                                  await updateUserRole(
                                    selectedActionUser.id,
                                    "admin"
                                  );
                                  setUserApprovalToast(
                                    `${selectedActionUser.name} has been promoted to Super Admin.`
                                  );
                                }}
                                className="w-full text-left px-3.5 py-2.5 rounded-lg border border-emerald-200 bg-white hover:bg-[#F0FDF4] text-xs font-semibold text-[#14532D] transition-colors cursor-pointer"
                              >
                                Promote to Super Admin
                              </button>
                            </>
                          ))}

                        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                          <div className="flex items-center gap-1.5">
                            <MonitorSmartphone className="w-3.5 h-3.5 text-slate-500" />
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Desktop Session Payout
                            </p>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                Rate Tier
                              </label>
                              <select
                                value={rateTierDraft}
                                onChange={(e) =>
                                  setRateTierDraft(e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                              >
                                <option value="Basic">Basic</option>
                                <option value="Apprentice">Apprentice</option>
                                <option value="Advance">Advance</option>
                                <option value="Pro">Pro</option>
                                <option value="Custom">Custom</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                KSh / session
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={rateDraft}
                                onChange={(e) => setRateDraft(e.target.value)}
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                USD / online hr
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="0.05"
                                value={onlineRateDraft}
                                placeholder={
                                  TIER_ONLINE_RATES[rateTierDraft] != null
                                    ? `≈ $${TIER_ONLINE_RATES[rateTierDraft]}`
                                    : "e.g. 0.5"
                                }
                                onChange={(e) =>
                                  setOnlineRateDraft(e.target.value)
                                }
                                className="w-full px-2 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={rateSaving}
                            onClick={async () => {
                              setRateSaving(true);
                              try {
                                await updateUserDesktopRate(
                                  selectedActionUser.id,
                                  rateTierDraft,
                                  parseFloat(rateDraft) || 0,
                                  onlineRateDraft.trim() === ""
                                    ? undefined
                                    : parseFloat(onlineRateDraft) || 0
                                );
                                setUserApprovalToast(
                                  `Desktop rate for ${selectedActionUser.name} set to ${rateTierDraft} — KSh ${parseFloat(rateDraft) || 0}/session${
                                    onlineRateDraft.trim() !== ""
                                      ? `, $${parseFloat(onlineRateDraft) || 0}/online hr`
                                      : ""
                                  }.`
                                );
                              } finally {
                                setRateSaving(false);
                              }
                            }}
                            className="w-full px-3 py-2 text-xs font-semibold bg-[#14532D] hover:bg-[#0f3d22] text-white rounded-md transition-colors cursor-pointer disabled:opacity-60"
                          >
                            {rateSaving ? "Saving..." : "Save Desktop Rate"}
                          </button>
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                          <div className="flex items-center gap-1.5">
                            <Smartphone className="w-3.5 h-3.5 text-slate-500" />
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Payout Number (M-Pesa)
                            </p>
                          </div>
                          <div className="flex items-center justify-between gap-2 rounded-md bg-white border border-slate-200 px-2.5 py-2">
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-slate-800 truncate">
                                {selectedActionUser.mpesaNumber ||
                                  selectedActionUser.phone ||
                                  "No number saved"}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {selectedActionUser.mpesaConfirmed
                                  ? `Confirmed${
                                      selectedActionUser.mpesaConfirmedAt
                                        ? ` ${new Date(
                                            selectedActionUser.mpesaConfirmedAt
                                          ).toLocaleDateString()}`
                                        : ""
                                    }`
                                  : "Awaiting confirmation"}
                              </p>
                            </div>
                            {selectedActionUser.mpesaConfirmed ? (
                              <span className="shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700">
                                Confirmed
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={
                                  mpesaSaving ||
                                  !(selectedActionUser.mpesaNumber ||
                                    selectedActionUser.phone)
                                }
                                onClick={async () => {
                                  setMpesaSaving(true);
                                  try {
                                    await confirmUserMpesa(
                                      selectedActionUser.id
                                    );
                                    setUserApprovalToast(
                                      `M-Pesa number for ${selectedActionUser.name} confirmed — desktop payouts enabled.`
                                    );
                                  } finally {
                                    setMpesaSaving(false);
                                  }
                                }}
                                className="shrink-0 px-2.5 py-1 text-[11px] font-semibold bg-[#14532D] hover:bg-[#0f3d22] text-white rounded-md transition-colors cursor-pointer disabled:opacity-50"
                              >
                                {mpesaSaving ? "..." : "Confirm"}
                              </button>
                            )}
                          </div>
                          <p className="text-[10px] text-slate-400 leading-snug">
                            Desktop users save their M-Pesa number in the
                            Payments tab. Confirm the number once —
                            withdrawals are paid out twice monthly
                            (1st–15th, 16th–end).
                          </p>
                          {selectedActionUser.desktopVersion && (
                            <p className="text-[10px] text-slate-400 leading-snug pt-1 border-t border-slate-200">
                              Desktop app v
                              {selectedActionUser.desktopVersion}
                              {selectedActionUser.desktopLastSeen &&
                                ` · last seen ${new Date(
                                  selectedActionUser.desktopLastSeen
                                ).toLocaleString()}`}
                            </p>
                          )}
                        </div>

                        {(selectedActionUser.status === "Pending Approval" ||
                          selectedActionUser.status === "Rejected") && (
                          <button
                            type="button"
                            onClick={async () => {
                              setOpenUserMenuId(null);
                              await approveUserAccount(selectedActionUser.id);
                              setUserApprovalToast(
                                selectedActionUser.referredByCode
                                  ? `Activated ${selectedActionUser.name}'s account & granted KSh 20 referral bonus to referrer (${selectedActionUser.referredByCode})!`
                                  : `Activated ${selectedActionUser.name}'s earner account! They can now access tasks.`
                              );
                            }}
                            className="w-full text-left px-3.5 py-2.5 rounded-lg bg-[#16A34A] hover:bg-[#15803d] text-xs font-semibold text-white transition-colors cursor-pointer"
                          >
                            Approve &amp; Activate Account
                          </button>
                        )}

                        {selectedActionUser.status === "Pending Approval" && (
                          <button
                            type="button"
                            onClick={() => {
                              setOpenUserMenuId(null);
                              updateUserAccountStatus(
                                selectedActionUser.id,
                                "Rejected"
                              );
                            }}
                            className="w-full text-left px-3.5 py-2.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-xs font-semibold text-red-700 transition-colors cursor-pointer"
                          >
                            Reject Account
                          </button>
                        )}

                        {selectedActionUser.status !== "Pending Approval" &&
                          selectedActionUser.status !== "Rejected" && (
                            <button
                              type="button"
                              onClick={() => {
                                setOpenUserMenuId(null);
                                toggleUserStatus(selectedActionUser.id);
                              }}
                              className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition-colors cursor-pointer"
                            >
                              {selectedActionUser.status === "Active"
                                ? "Suspend Account"
                                : "Activate Account"}
                            </button>
                          )}
                      </div>

                      <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex justify-end">
                        <button
                          type="button"
                          onClick={() => setOpenUserMenuId(null)}
                          className="px-3.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer"
                        >
                          Close
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* EMAIL USERS */}
          {activeTab === "email" && <AdminEmailTab users={allUsers} />}

          {/* 5A. DESKTOP SESSIONS */}
          {activeTab === "desktop_sessions" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Desktop App Sessions
                </h2>
                <p className="text-xs text-slate-500">
                  Focused-minute sessions completed in the Wingpoll desktop
                  app, with the per-session payout applied from each
                  user&apos;s rate tier.
                </p>
              </div>

              {(() => {
                const completed = desktopSessions.filter((s) => s.completed);
                const totalEarned = desktopSessions.reduce(
                  (sum, s) => sum + (Number(s.earned) || 0),
                  0
                );
                const earners = new Set(
                  desktopSessions.map((s) => s.userId).filter(Boolean)
                ).size;
                const now = Date.now();
                return (
                  <>
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                      <StatsCard
                        title="Total Sessions"
                        value={String(desktopSessions.length)}
                        icon={<MonitorSmartphone className="w-5 h-5" />}
                      />
                      <StatsCard
                        title="Completed"
                        value={String(completed.length)}
                        icon={<CheckCircle2 className="w-5 h-5" />}
                      />
                      <StatsCard
                        title="Desktop Payouts"
                        value={`KSh ${totalEarned.toLocaleString()}`}
                        icon={<Wallet className="w-5 h-5" />}
                      />
                      <StatsCard
                        title="Active Earners"
                        value={String(earners)}
                        icon={<Users className="w-5 h-5" />}
                      />
                    </div>

                    <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
                          </span>
                          <h3 className="text-sm font-bold text-slate-900">
                            Online Now — Desktop App (
                            {onlineDesktopUsers.length})
                          </h3>
                        </div>
                        <span className="text-[10px] text-slate-400">
                          Updates every ~2 min · online = seen in last 5 min
                        </span>
                      </div>
                      {onlineDesktopUsers.length === 0 ? (
                        <p className="px-4 py-6 text-center text-xs text-slate-400">
                          No desktop users online right now. Users appear here
                          while the Wingpoll desktop app is running.
                        </p>
                      ) : (
                        <ul className="divide-y divide-slate-100">
                          {onlineDesktopUsers.map((u) => {
                            const seen = u.desktopLastSeen
                              ? new Date(u.desktopLastSeen).getTime()
                              : 0;
                            const minsAgo = Math.max(
                              0,
                              Math.floor((now - seen) / 60000)
                            );
                            return (
                              <li
                                key={u.id}
                                className="flex items-center justify-between gap-3 px-4 py-2.5"
                              >
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-slate-900 truncate">
                                    {u.name}
                                  </p>
                                  <p className="text-[11px] text-slate-400 truncate">
                                    {u.email}
                                    {u.desktopVersion &&
                                      ` · v${u.desktopVersion}`}
                                  </p>
                                </div>
                                <div className="text-right shrink-0">
                                  <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                                    Online
                                  </span>
                                  <p className="text-[10px] text-slate-400 mt-1">
                                    seen {minsAgo === 0 ? "just now" : `${minsAgo}m ago`}
                                    {u.onlineSeconds
                                      ? ` · ${(u.onlineSeconds / 3600).toFixed(1)}h online`
                                      : ""}
                                  </p>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  </>
                );
              })()}

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">User</th>
                        <th className="py-3.5 px-4">Session</th>
                        <th className="py-3.5 px-4">Ended At</th>
                        <th className="py-3.5 px-4">Duration</th>
                        <th className="py-3.5 px-4">Rate</th>
                        <th className="py-3.5 px-4">Earned</th>
                        <th className="py-3.5 px-4">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {desktopSessions.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="py-10 px-4 text-center text-slate-400"
                          >
                            No desktop sessions recorded yet. Sessions appear
                            here once users complete them in the desktop app.
                          </td>
                        </tr>
                      ) : (
                        desktopSessions.map((s) => (
                          <tr key={s.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 px-4">
                              <p className="font-semibold text-slate-900">
                                {s.userName || "—"}
                              </p>
                              <span className="text-[11px] text-slate-400 block">
                                {s.userEmail}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              #{s.sessionNumber || "—"}
                            </td>
                            <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                              {s.endedAt
                                ? new Date(s.endedAt).toLocaleString(
                                    "en-KE",
                                    {
                                      year: "numeric",
                                      month: "short",
                                      day: "2-digit",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    }
                                  )
                                : "—"}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                              {Math.floor((s.durationSeconds || 0) / 60)}:
                              {String((s.durationSeconds || 0) % 60).padStart(
                                2,
                                "0"
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 whitespace-nowrap">
                              {s.rateApplied
                                ? `${s.currency || "KSh"} ${s.rateApplied}/session`
                                : "Not set"}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-[#14532D] whitespace-nowrap">
                              {s.earned
                                ? `${s.currency || "KSh"} ${Number(
                                    s.earned
                                  ).toLocaleString()}`
                                : "—"}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap">
                              <StatusBadge
                                status={s.completed ? "Completed" : "Pending"}
                              />
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5C. DESKTOP ADS (ADSTERRA) */}
          {activeTab === "desktop_ads" && (
            <div className="space-y-6 max-w-3xl">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Desktop App Advertisements
                </h2>
                <p className="text-xs text-slate-500">
                  Adsterra placements shown inside the Wingpoll desktop app.
                  Stored in Firestore{" "}
                  <code className="font-mono">settings/desktopAds</code> and
                  read by the desktop client — no credentials are exposed to
                  the app.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={desktopAdsDraft.enabled}
                    onChange={(e) =>
                      setDesktopAdsDraft((d) => ({
                        ...d,
                        enabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 accent-[#16A34A]"
                  />
                  <span className="text-sm font-semibold text-slate-800">
                    Ads enabled on desktop
                  </span>
                </label>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rotation interval (seconds)
                  </label>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    value={desktopAdsDraft.rotateSeconds}
                    onChange={(e) =>
                      setDesktopAdsDraft((d) => ({
                        ...d,
                        rotateSeconds: Number(e.target.value) || 30,
                      }))
                    }
                    className="w-32 px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    How long each placement is shown before rotating to the
                    next one.
                  </p>
                </div>

                <div className="space-y-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Placements
                  </p>
                  {desktopAdsDraft.placements.map((p, idx) => (
                    <div
                      key={p.id || idx}
                      className="border border-slate-200 rounded-lg p-4 space-y-3 bg-slate-50/50"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <label className="flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={(e) =>
                              setDesktopAdsDraft((d) => ({
                                ...d,
                                placements: d.placements.map((pl, i) =>
                                  i === idx
                                    ? { ...pl, enabled: e.target.checked }
                                    : pl
                                ),
                              }))
                            }
                            className="w-4 h-4 accent-[#16A34A]"
                          />
                          <span className="text-xs font-semibold text-slate-700">
                            Enabled
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setDesktopAdsDraft((d) => ({
                              ...d,
                              placements: d.placements.filter(
                                (_, i) => i !== idx
                              ),
                            }))
                          }
                          className="text-[11px] font-semibold text-red-600 hover:text-red-700 cursor-pointer"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Name
                          </label>
                          <input
                            type="text"
                            value={p.name}
                            onChange={(e) =>
                              setDesktopAdsDraft((d) => ({
                                ...d,
                                placements: d.placements.map((pl, i) =>
                                  i === idx
                                    ? { ...pl, name: e.target.value }
                                    : pl
                                ),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Format
                          </label>
                          <select
                            value={p.type}
                            onChange={(e) =>
                              setDesktopAdsDraft((d) => ({
                                ...d,
                                placements: d.placements.map((pl, i) =>
                                  i === idx
                                    ? {
                                        ...pl,
                                        type: e.target
                                          .value as DesktopAdPlacement["type"],
                                      }
                                    : pl
                                ),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                          >
                            <option value="banner">Banner</option>
                            <option value="native">Native</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Adsterra Key
                          </label>
                          <input
                            type="text"
                            value={p.key}
                            onChange={(e) =>
                              setDesktopAdsDraft((d) => ({
                                ...d,
                                placements: d.placements.map((pl, i) =>
                                  i === idx
                                    ? { ...pl, key: e.target.value }
                                    : pl
                                ),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                            Script URL
                          </label>
                          <input
                            type="text"
                            value={p.scriptUrl}
                            onChange={(e) =>
                              setDesktopAdsDraft((d) => ({
                                ...d,
                                placements: d.placements.map((pl, i) =>
                                  i === idx
                                    ? { ...pl, scriptUrl: e.target.value }
                                    : pl
                                ),
                              }))
                            }
                            className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md font-mono"
                          />
                        </div>
                        {p.type === "banner" && (
                          <>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                Width (px)
                              </label>
                              <input
                                type="number"
                                value={p.width ?? 468}
                                onChange={(e) =>
                                  setDesktopAdsDraft((d) => ({
                                    ...d,
                                    placements: d.placements.map((pl, i) =>
                                      i === idx
                                        ? {
                                            ...pl,
                                            width: Number(e.target.value),
                                          }
                                        : pl
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                                Height (px)
                              </label>
                              <input
                                type="number"
                                value={p.height ?? 60}
                                onChange={(e) =>
                                  setDesktopAdsDraft((d) => ({
                                    ...d,
                                    placements: d.placements.map((pl, i) =>
                                      i === idx
                                        ? {
                                            ...pl,
                                            height: Number(e.target.value),
                                          }
                                        : pl
                                    ),
                                  }))
                                }
                                className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                              />
                            </div>
                          </>
                        )}
                        {p.type === "native" && (
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                              Height (px)
                            </label>
                            <input
                              type="number"
                              value={p.height ?? 320}
                              onChange={(e) =>
                                setDesktopAdsDraft((d) => ({
                                  ...d,
                                  placements: d.placements.map((pl, i) =>
                                    i === idx
                                      ? {
                                          ...pl,
                                          height: Number(e.target.value),
                                        }
                                      : pl
                                  ),
                                }))
                              }
                              className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setDesktopAdsDraft((d) => ({
                        ...d,
                        placements: [
                          ...d.placements,
                          {
                            id: `placement-${Date.now()}`,
                            name: "New Placement",
                            type: "banner",
                            enabled: true,
                            key: "",
                            scriptUrl: "",
                            width: 468,
                            height: 60,
                          },
                        ],
                      }))
                    }
                    className="text-xs font-semibold text-[#16A34A] hover:text-[#15803d] cursor-pointer"
                  >
                    + Add Placement
                  </button>
                </div>

                <button
                  type="button"
                  disabled={adsConfigSaving}
                  onClick={async () => {
                    setAdsConfigSaving(true);
                    try {
                      await saveDesktopAdsConfig(desktopAdsDraft);
                      setUserApprovalToast(
                        "Desktop ads configuration saved to Firestore."
                      );
                    } finally {
                      setAdsConfigSaving(false);
                    }
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[#16A34A] text-white rounded-md cursor-pointer disabled:opacity-60"
                >
                  {adsConfigSaving ? "Saving..." : "Save Ads Configuration"}
                </button>
              </div>
            </div>
          )}

          {/* 5B. CREATE ADMIN USER PAGE */}
          {activeTab === "file_manager" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  File Manager
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload .exe and .apk installers to Cloudinary — they appear
                  on the public{" "}
                  <a
                    href={`${WINGPOLL_DOMAIN}/en-ke/downloads`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-[#16A34A] hover:underline"
                  >
                    downloads page
                  </a>
                  .
                </p>
              </div>

              {/* Upload form */}
              <form
                onSubmit={handleDlSubmit}
                className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <FileUp className="w-4 h-4 text-[#16A34A]" />
                  Upload New Software
                </h3>

                {fileError && (
                  <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                    {fileError}
                  </div>
                )}
                {fileSuccess && (
                  <div className="p-3 rounded-md bg-[#F0FDF4] border border-emerald-200 text-xs text-[#14532D]">
                    {fileSuccess}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Software Name *
                    </label>
                    <input
                      type="text"
                      value={dlName}
                      onChange={(e) => setDlName(e.target.value)}
                      placeholder="e.g. WingPoll Desktop for Windows"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#16A34A]/30 focus:border-[#16A34A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Version
                    </label>
                    <input
                      type="text"
                      value={dlVersion}
                      onChange={(e) => setDlVersion(e.target.value)}
                      placeholder="e.g. 1.0.0"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#16A34A]/30 focus:border-[#16A34A]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Platform
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {DOWNLOAD_PLATFORMS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setDlPlatform(p)}
                        className={`px-3 py-1.5 rounded-md text-xs font-semibold border transition-colors cursor-pointer ${
                          dlPlatform === p
                            ? "bg-[#16A34A] border-[#16A34A] text-white"
                            : "bg-white border-slate-300 text-slate-600 hover:border-[#16A34A] hover:text-[#16A34A]"
                        }`}
                      >
                        {p}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Description
                  </label>
                  <textarea
                    value={dlDescription}
                    onChange={(e) => setDlDescription(e.target.value)}
                    rows={2}
                    placeholder="Short description shown on the downloads page..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#16A34A]/30 focus:border-[#16A34A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Installer File (.exe / .apk) *
                  </label>
                  <input
                    ref={dlFileInputRef}
                    type="file"
                    accept=".exe,.apk,.msi,.dmg,.zip"
                    onChange={handleDlFileChange}
                    className="w-full text-xs text-slate-600 file:mr-3 file:px-3 file:py-1.5 file:rounded-md file:border-0 file:bg-[#F0FDF4] file:text-[#14532D] file:text-xs file:font-semibold hover:file:bg-emerald-100 cursor-pointer"
                  />
                  {dlFile && (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      Selected: {dlFile.name} (
                      {formatFileSize(dlFile.size)})
                    </p>
                  )}
                </div>

                {fileUploading && fileUploadProgress !== null && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="text-slate-600">
                        {fileUploadProgress >= 100
                          ? "Upload complete — publishing to downloads page..."
                          : "Uploading to Cloudinary..."}
                      </span>
                      <span className="text-[#14532D] tabular-nums">
                        {fileUploadProgress}%
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#16A34A] transition-all duration-200"
                        style={{ width: `${fileUploadProgress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={fileUploading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md disabled:opacity-60 cursor-pointer"
                  >
                    {fileUploading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>
                          {fileUploadProgress !== null &&
                          fileUploadProgress < 100
                            ? `Uploading... ${fileUploadProgress}%`
                            : "Publishing..."}
                        </span>
                      </>
                    ) : (
                      <>
                        <FileUp className="w-4 h-4" />
                        <span>Publish Download</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Published files */}
              <div className="bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(0,0,0,0.03)] overflow-hidden">
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900">
                    Published Files ({fileDownloads.length})
                  </h3>
                  <a
                    href={`${WINGPOLL_DOMAIN}/en-ke/downloads`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A34A] hover:underline"
                  >
                    <Download className="w-3.5 h-3.5" />
                    View public page
                  </a>
                </div>

                {filesLoading ? (
                  <div className="p-8 flex items-center justify-center text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                    <span className="text-xs">Loading...</span>
                  </div>
                ) : fileDownloads.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">
                    No files uploaded yet. Use the form above to publish the
                    first download.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100">
                    {fileDownloads.map((item) => (
                      <li
                        key={item.id}
                        className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3"
                      >
                        <div className="w-10 h-10 rounded-md bg-[#F0FDF4] border border-emerald-200 text-[#16A34A] flex items-center justify-center shrink-0">
                          {item.platform === "Android" ? (
                            <Smartphone className="w-5 h-5" />
                          ) : (
                            <Monitor className="w-5 h-5" />
                          )}
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {item.name}
                            </span>
                            {item.version && (
                              <span className="text-[10px] font-semibold text-slate-400">
                                v{item.version}
                              </span>
                            )}
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                item.active
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-slate-100 text-slate-500 border border-slate-200"
                              }`}
                            >
                              {item.active ? "Live" : "Hidden"}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 truncate">
                            {item.fileName} • {item.fileSize} •{" "}
                            {item.downloads} downloads • {item.platform}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <a
                            href={item.fileUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-md text-slate-500 hover:text-[#16A34A] hover:bg-[#F0FDF4]"
                            title="Open file URL"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                          <button
                            type="button"
                            onClick={() => handleDlToggleActive(item)}
                            className={`px-2.5 py-1.5 rounded-md text-[11px] font-semibold border cursor-pointer ${
                              item.active
                                ? "border-amber-300 text-amber-700 bg-amber-50 hover:bg-amber-100"
                                : "border-emerald-300 text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                            }`}
                          >
                            {item.active ? "Hide" : "Publish"}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDlDelete(item)}
                            className="p-2 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          {activeTab === "create_user" && (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Create New Admin User
                  </h2>
                  <p className="text-xs text-slate-500">
                    Create a Firebase Authentication account and assign either{" "}
                    <code className="font-mono text-[#14532D]">agent-admin</code>{" "}
                    or{" "}
                    <code className="font-mono text-[#14532D]">admin</code>{" "}
                    (Super Admin) role in Firestore.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("users")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-200 hover:border-slate-300 text-slate-700 rounded-md cursor-pointer self-start"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back to Manage Users</span>
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-md bg-[#F0FDF4] border border-emerald-200 flex items-center justify-center text-[#16A34A]">
                      <UserPlus className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        {createUserMode === "promote"
                          ? "Promote Existing User"
                          : "Create New Account"}
                      </h3>
                      <p className="text-[11px] text-slate-500">
                        {createUserMode === "promote"
                          ? "Select an existing user from Firestore and promote them to Agent Admin or Super Admin."
                          : "New admin accounts are activated immediately without interrupting your current Super Admin session."}
                      </p>
                    </div>
                  </div>

                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 self-start">
                    <button
                      type="button"
                      onClick={() => {
                        setCreateUserMode("promote");
                        setAdminFormStatus(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                        createUserMode === "promote"
                          ? "bg-[#14532D] text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Promote Existing User
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCreateUserMode("create");
                        setAdminFormStatus(null);
                      }}
                      className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
                        createUserMode === "create"
                          ? "bg-[#14532D] text-white"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      Create New Account
                    </button>
                  </div>
                </div>

                {adminFormStatus && (
                  <div
                    className={`p-3 rounded-md border text-xs font-medium ${
                      adminFormStatus.type === "success"
                        ? "bg-[#F0FDF4] border-emerald-200 text-[#14532D]"
                        : "bg-red-50 border-red-200 text-red-700"
                    }`}
                  >
                    {adminFormStatus.message}
                  </div>
                )}

                {createUserMode === "promote" ? (
                  <form onSubmit={handlePromoteUserSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Filter Users (by name or email)
                      </label>
                      <input
                        type="text"
                        value={promoteUserSearch}
                        onChange={(e) => setPromoteUserSearch(e.target.value)}
                        placeholder="Search users by name or email..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md mb-2"
                      />
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Select User to Promote *
                      </label>
                      <select
                        required
                        value={selectedPromoteUserId}
                        onChange={(e) => setSelectedPromoteUserId(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      >
                        <option value="">-- Choose a user --</option>
                        {allUsers
                          .filter((u) => {
                            if (u.id === user.id) return false;
                            const q = promoteUserSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              u.name.toLowerCase().includes(q) ||
                              u.email.toLowerCase().includes(q)
                            );
                          })
                          .map((u) => {
                            const currentRoleLabel =
                              u.role === "admin"
                                ? "Super Admin"
                                : u.role === "agent-admin"
                                ? "Agent Admin"
                                : "User";
                            return (
                              <option key={u.id} value={u.id}>
                                {u.name} ({u.email}) — Current: {currentRoleLabel}
                              </option>
                            );
                          })}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-2">
                        Promote To Role *
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <label
                          className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                            adminRole === "agent-admin"
                              ? "bg-[#F0FDF4] border-[#16A34A]"
                              : "bg-slate-50 border-slate-200 hover:bg-slate-100/70"
                          }`}
                        >
                          <input
                            type="radio"
                            name="promoteRole"
                            value="agent-admin"
                            checked={adminRole === "agent-admin"}
                            onChange={() => setAdminRole("agent-admin")}
                            className="mt-0.5 accent-[#16A34A]"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              Agent Admin
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Can create tasks and manage submissions for the
                              tasks they created only. No withdrawals or
                              transactions access.
                            </p>
                          </div>
                        </label>

                        <label
                          className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                            adminRole === "admin"
                              ? "bg-[#F0FDF4] border-[#16A34A]"
                              : "bg-slate-50 border-slate-200 hover:bg-slate-100/70"
                          }`}
                        >
                          <input
                            type="radio"
                            name="promoteRole"
                            value="admin"
                            checked={adminRole === "admin"}
                            onChange={() => setAdminRole("admin")}
                            className="mt-0.5 accent-[#16A34A]"
                          />
                          <div>
                            <p className="text-xs font-bold text-slate-900">
                              Super Admin
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              Full access to users, roles, tasks, all
                              submissions, withdrawals, transactions, ads, and
                              settings.
                            </p>
                          </div>
                        </label>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={isPromotingUser || !selectedPromoteUserId}
                        className="py-2.5 px-5 bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {isPromotingUser ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Promoting User...</span>
                          </>
                        ) : (
                          <>
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>
                              Promote to{" "}
                              {adminRole === "agent-admin"
                                ? "Agent Admin"
                                : "Super Admin"}
                            </span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("users")}
                        className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <form onSubmit={handleCreateAdminSubmit} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={adminFullName}
                        onChange={(e) => setAdminFullName(e.target.value)}
                        placeholder="e.g. Sarah Njeri"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        required
                        value={adminEmail}
                        onChange={(e) => setAdminEmail(e.target.value)}
                        placeholder="agent@wingpoll.co.ke"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Phone Number
                      </label>
                      <input
                        type="text"
                        value={adminPhone}
                        onChange={(e) => setAdminPhone(e.target.value)}
                        placeholder="0712345678"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Password (min 6 chars) *
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={adminPassword}
                        onChange={(e) => setAdminPassword(e.target.value)}
                        placeholder="••••••••"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Select User Role *
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                          adminRole === "agent-admin"
                            ? "bg-[#F0FDF4] border-[#16A34A]"
                            : "bg-slate-50 border-slate-200 hover:bg-slate-100/70"
                        }`}
                      >
                        <input
                          type="radio"
                          name="adminRole"
                          value="agent-admin"
                          checked={adminRole === "agent-admin"}
                          onChange={() => setAdminRole("agent-admin")}
                          className="mt-0.5 accent-[#16A34A]"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            Agent Admin
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Can create tasks and manage submissions for the
                            tasks they created only. No withdrawals or
                            transactions access.
                          </p>
                        </div>
                      </label>

                      <label
                        className={`flex items-start gap-2.5 p-3 rounded-lg border cursor-pointer transition-colors ${
                          adminRole === "admin"
                            ? "bg-[#F0FDF4] border-[#16A34A]"
                            : "bg-slate-50 border-slate-200 hover:bg-slate-100/70"
                        }`}
                      >
                        <input
                          type="radio"
                          name="adminRole"
                          value="admin"
                          checked={adminRole === "admin"}
                          onChange={() => setAdminRole("admin")}
                          className="mt-0.5 accent-[#16A34A]"
                        />
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            Super Admin
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            Full access to users, roles, tasks, all submissions,
                            withdrawals, transactions, ads, and settings.
                          </p>
                        </div>
                      </label>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={isCreatingAdmin}
                      className="py-2.5 px-5 bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                    >
                      {isCreatingAdmin ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Creating Account...</span>
                        </>
                      ) : (
                        <>
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>
                            Create{" "}
                            {adminRole === "agent-admin"
                              ? "Agent Admin"
                              : "Super Admin"}
                          </span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab("users")}
                      className="py-2.5 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-md cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
                )}
              </div>
            </div>
          )}

          {/* 6. REFERRAL MANAGEMENT */}
          {activeTab === "referrals" && (
            <div className="space-y-4">
              <div>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      Referral Program Management
                    </h2>
                    <p className="text-xs text-slate-500">
                      Monitor referral invitations, account approvals, and KSh 20
                      commission payouts.
                    </p>
                  </div>
                  <input
                    type="text"
                    value={referralSearch}
                    onChange={(e) => setReferralSearch(e.target.value)}
                    placeholder="Search referred user, referrer, phone, email..."
                    className="w-full sm:w-72 px-3 py-2 text-xs bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-[#16A34A]/30 focus:border-[#16A34A]"
                  />
                  <button
                    type="button"
                    disabled={resettingReferrals || referrals.length === 0}
                    onClick={async () => {
                      if (
                        !window.confirm(
                          `Mark ALL ${referrals.length} referrals as ungranted? This clears every referral reward so the KSh 20 bonus can be granted again. It does NOT claw back bonuses already paid.`
                        )
                      )
                        return;
                      setResettingReferrals(true);
                      try {
                        await resetAllReferralRewards();
                      } finally {
                        setResettingReferrals(false);
                      }
                    }}
                    className="px-3.5 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {resettingReferrals
                      ? "Resetting..."
                      : "Reset All Referral Rewards"}
                  </button>
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Referred User</th>
                        <th className="py-3.5 px-4">Referred By</th>
                        <th className="py-3.5 px-4">Registration Date</th>
                        <th className="py-3.5 px-4">Tasks Completed</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">
                          Commission / Action
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredReferrals.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-8 px-4 text-center text-slate-400"
                          >
                            {referralQuery
                              ? "No referrals match your search."
                              : "No referrals recorded yet."}
                          </td>
                        </tr>
                      ) : (
                        pagedReferrals.map((ref) => (
                          <tr key={ref.id} className="hover:bg-slate-50/80">
                            <td className="py-3.5 px-4 font-semibold text-slate-900">
                              {ref.referredName} ({ref.referredPhone})
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              {ref.referrerName || ref.referrerCode ? (
                                <button
                                  type="button"
                                  onClick={() => setReferrerDialogRef(ref)}
                                  className="font-semibold text-[#14532D] hover:underline cursor-pointer"
                                  title="View all users referred by this referrer"
                                >
                                  {ref.referrerName
                                    ? `${ref.referrerName} (${ref.referrerCode || ""})`
                                    : ref.referrerCode}
                                </button>
                              ) : (
                                "—"
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-slate-500">
                              {ref.registrationDate}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              {ref.tasksCompleted} tasks
                            </td>
                            <td className="py-3.5 px-4">
                              <StatusBadge status={ref.status} />
                            </td>
                            <td className="py-3.5 px-4 text-right whitespace-nowrap">
                              {ref.rewardEarned > 0 ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span className="px-2.5 py-1.5 text-[11px] font-bold text-[#14532D] bg-[#F0FDF4] border border-emerald-200 rounded">
                                    Granted KSh {ref.rewardEarned} ✓
                                  </span>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const defaultAmt =
                                        ref.rewardEarned || 20;
                                      const raw = window.prompt(
                                        `Re-grant referral bonus for ${ref.referredName}.\nAmount (KSh):`,
                                        String(defaultAmt)
                                      );
                                      if (raw === null) return;
                                      const value = Number(raw);
                                      if (!value || value <= 0) {
                                        window.alert(
                                          "Enter a valid amount greater than 0."
                                        );
                                        return;
                                      }
                                      if (
                                        !window.confirm(
                                          `Re-grant KSh ${value} to the referrer for ${ref.referredName}? This credits the amount on top of the previous bonus.`
                                        )
                                      )
                                        return;
                                      setRefGrantingId(ref.id);
                                      try {
                                        await grantReferralBonusManual(
                                          ref.id,
                                          value,
                                          true
                                        );
                                      } finally {
                                        setRefGrantingId(null);
                                      }
                                    }}
                                    disabled={refGrantingId === ref.id}
                                    className="px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-600 text-white rounded cursor-pointer disabled:opacity-60"
                                  >
                                    {refGrantingId === ref.id
                                      ? "..."
                                      : "Re-grant"}
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    grantReferralBonusManual(ref.id)
                                  }
                                  className="px-3 py-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded cursor-pointer"
                                >
                                  Grant KSh 20 Bonus
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={referralsPage}
                  totalItems={filteredReferrals.length}
                  pageSize={ADMIN_PAGE_SIZE}
                  onPageChange={setReferralsPage}
                />
              </div>

              {/* Referrer detail dialog — all members + per-member regrant */}
              {referrerDialogRef &&
                (() => {
                  const dlg = referrerDialogRef;
                  const sameReferrer = (r: ReferralRecord) =>
                    (dlg.referrerId &&
                      r.referrerId &&
                      r.referrerId === dlg.referrerId) ||
                    (dlg.referrerCode &&
                      r.referrerCode &&
                      r.referrerCode === dlg.referrerCode) ||
                    (dlg.referrerName &&
                      r.referrerName &&
                      r.referrerName === dlg.referrerName);
                  const members = referrals.filter(sameReferrer);
                  const referrerLabel =
                    dlg.referrerName || dlg.referrerCode || "Unknown referrer";
                  return (
                    <div
                      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
                      onClick={() => setReferrerDialogRef(null)}
                    >
                      <div
                        className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900">
                              Referrals by {referrerLabel}
                            </h3>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {members.length} referred member
                              {members.length === 1 ? "" : "s"} — grant or
                              re-grant bonuses one by one with a custom amount.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setReferrerDialogRef(null)}
                            className="p-1.5 text-slate-400 hover:text-slate-600 rounded cursor-pointer"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                        <div className="overflow-y-auto divide-y divide-slate-100">
                          {members.length === 0 ? (
                            <p className="py-8 text-center text-xs text-slate-400">
                              No referral records found for this referrer.
                            </p>
                          ) : (
                            members.map((m) => {
                              const amt =
                                refGrantAmounts[m.id] ??
                                String(m.rewardEarned || 20);
                              const granting = refGrantingId === m.id;
                              return (
                                <div
                                  key={m.id}
                                  className="px-5 py-3 flex flex-wrap items-center gap-3"
                                >
                                  <div className="flex-1 min-w-[160px]">
                                    <p className="text-xs font-semibold text-slate-900">
                                      {m.referredName} ({m.referredPhone})
                                    </p>
                                    <p className="text-[11px] text-slate-400">
                                      {m.tasksCompleted} tasks ·{" "}
                                      {m.registrationDate} ·{" "}
                                      {m.rewardEarned > 0
                                        ? `KSh ${m.rewardEarned} granted`
                                        : "Not granted"}
                                    </p>
                                  </div>
                                  <label className="flex items-center gap-1.5">
                                    <span className="text-[10px] font-semibold text-slate-500">
                                      KSh
                                    </span>
                                    <input
                                      type="number"
                                      min={1}
                                      value={amt}
                                      onChange={(e) =>
                                        setRefGrantAmounts((p) => ({
                                          ...p,
                                          [m.id]: e.target.value,
                                        }))
                                      }
                                      className="w-20 px-2 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    disabled={granting}
                                    onClick={async () => {
                                      const value = Number(amt);
                                      if (
                                        !value ||
                                        value <= 0 ||
                                        !window.confirm(
                                          `${m.rewardEarned > 0 ? "Re-grant" : "Grant"} KSh ${value} to ${dlg.referrerName || "the referrer"} for ${m.referredName}?`
                                        )
                                      )
                                        return;
                                      setRefGrantingId(m.id);
                                      try {
                                        await grantReferralBonusManual(
                                          m.id,
                                          value,
                                          m.rewardEarned > 0
                                        );
                                      } finally {
                                        setRefGrantingId(null);
                                      }
                                    }}
                                    className="px-3 py-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded cursor-pointer disabled:opacity-60"
                                  >
                                    {granting
                                      ? "..."
                                      : m.rewardEarned > 0
                                      ? "Re-grant"
                                      : "Grant"}
                                  </button>
                                </div>
                              );
                            })
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })()}
            </div>
          )}

          {/* 7. WITHDRAWAL MANAGEMENT */}
          {activeTab === "withdrawals" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  M-Pesa Withdrawal Requests
                </h2>
                <p className="text-xs text-slate-500">
                  Verify earner balances and M-Pesa phone numbers, then approve
                  or reject payout requests.
                </p>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Reference</th>
                        <th className="py-3.5 px-4">User Details</th>
                        <th className="py-3.5 px-4">M-Pesa Number</th>
                        <th className="py-3.5 px-4">Requested Amount</th>
                        <th className="py-3.5 px-4">Status</th>
                        <th className="py-3.5 px-4 text-right">
                          Admin Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {pagedWithdrawals.map((wth) => (
                        <tr key={wth.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-4 font-mono font-semibold text-slate-800 whitespace-nowrap">
                            {wth.reference}
                            <span className="block text-[10px] font-sans text-slate-400">
                              {wth.requestedAt}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <p className="font-semibold text-slate-900">
                              {wth.userName}
                            </p>
                            <span className="text-[11px] text-slate-400">
                              {wth.userEmail}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 font-mono font-semibold text-[#14532D]">
                            {wth.mpesaNumber}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-slate-900">
                            KSh {wth.amount.toLocaleString()}
                          </td>
                          <td className="py-3.5 px-4">
                            <StatusBadge status={wth.status} />
                          </td>
                          <td className="py-3.5 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                setReviewNotes("");
                                setReviewWthId(wth.id);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md bg-[#16A34A] hover:bg-[#15803d] text-white transition-colors cursor-pointer"
                            >
                              <CreditCard className="w-3.5 h-3.5" />
                              <span>Review</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={withdrawalsPage}
                  totalItems={withdrawals.length}
                  pageSize={ADMIN_PAGE_SIZE}
                  onPageChange={setWithdrawalsPage}
                />
              </div>
            </div>
          )}

          {/* PAYOUTS — payment management: invite links & mark paid */}
          {activeTab === "payouts" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Payment Management
                </h2>
                <p className="text-xs text-slate-500">
                  Review user balances, send a withdrawal invite link by
                  email, then mark users paid once M-Pesa is sent —
                  payouts run twice monthly (1st–15th, 16th–end).
                </p>
                <button
                  type="button"
                  disabled={wipingEarnings}
                  onClick={async () => {
                    if (
                      !window.confirm(
                        "DELETE ALL earnings data for EVERY user? This zeroes all balances and earnings and deletes the entire transaction ledger. This cannot be undone."
                      )
                    )
                      return;
                    setWipingEarnings(true);
                    try {
                      await resetAllUserEarnings();
                    } finally {
                      setWipingEarnings(false);
                    }
                  }}
                  className="mt-3 px-3.5 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  {wipingEarnings
                    ? "Deleting all earnings data..."
                    : "Delete All Earnings Data"}
                </button>
              </div>
              <div className="bg-white border border-slate-200 rounded-lg overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-500 uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Balance</th>
                      <th className="py-3 px-4">Total Earned</th>
                      <th className="py-3 px-4">Online Time</th>
                      <th className="py-3 px-4">M-Pesa</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {pagedPayoutUsers.map((u) => {
                        const secs = u.onlineSeconds || 0;
                        const online =
                          secs >= 3600
                            ? `${Math.floor(secs / 3600)}h ${Math.floor(
                                (secs % 3600) / 60
                              )}m`
                            : `${Math.floor(secs / 60)}m`;
                        return (
                          <tr key={u.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4">
                              <p className="font-semibold text-slate-800">
                                {u.name}
                              </p>
                              <p className="text-[11px] text-slate-400">
                                {u.email}
                                {u.lastPayoutInviteAt && (
                                  <span className="block text-emerald-600">
                                    Invite sent{" "}
                                    {new Date(
                                      u.lastPayoutInviteAt
                                    ).toLocaleDateString()}
                                  </span>
                                )}
                              </p>
                            </td>
                            <td className="py-3 px-4 font-bold text-[#16A34A]">
                              KSh {(u.availableBalance || 0).toLocaleString()}
                            </td>
                            <td className="py-3 px-4 font-semibold text-slate-700">
                              KSh {(u.totalEarnings || 0).toLocaleString()}
                            </td>
                            <td className="py-3 px-4 text-slate-600">
                              {online}
                            </td>
                            <td className="py-3 px-4">
                              {u.mpesaConfirmed ? (
                                <span className="inline-block px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-semibold text-emerald-700">
                                  Confirmed
                                </span>
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  {u.mpesaNumber || u.phone || "—"}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={
                                    inviteSendingId === u.id ||
                                    !(u.availableBalance || 0)
                                  }
                                  onClick={() => {
                                    const amt = Math.floor(
                                      u.availableBalance || 0
                                    );
                                    const link = `${WINGPOLL_DOMAIN}/en-ke/withdraw-request${
                                      amt >= 550 ? `?amount=${amt}` : ""
                                    }`;
                                    setInviteUser(u);
                                    setInviteSubject(
                                      "Your Wingpoll withdrawal is ready to request"
                                    );
                                    setInviteBody(
                                      `Hi ${u.name || "there"},\n\n` +
                                        `You have KSh ${amt.toLocaleString()} available in your Wingpoll account. Tap the button below to request your M-Pesa withdrawal.\n\n` +
                                        `Withdrawal link: ${link}\n\n` +
                                        `Withdrawals are paid out twice monthly (1st–15th and 16th–end of month).`
                                    );
                                  }}
                                  className="px-2.5 py-1.5 text-[11px] font-semibold bg-sky-600 hover:bg-sky-700 text-white rounded-md transition-colors cursor-pointer disabled:opacity-40"
                                >
                                  {inviteSendingId === u.id
                                    ? "..."
                                    : "Send Link"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
                <Pagination
                  page={payoutsPage}
                  totalItems={payoutUsers.length}
                  pageSize={ADMIN_PAGE_SIZE}
                  onPageChange={setPayoutsPage}
                />
              </div>
            </div>
          )}

          {/* 8. TRANSACTIONS */}
          {activeTab === "transactions" && (
            <div className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Platform Transaction Ledger
                </h2>
                <p className="text-xs text-slate-500">
                  All task rewards, referral commissions, M-Pesa payouts, and
                  reversal entries.
                </p>
              </div>
              <TransactionTable transactions={transactions} />
            </div>
          )}

          {/* 9. ADVERTISEMENT MANAGEMENT */}
          {activeTab === "advertisements" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Advertisement Management
                </h2>
                <p className="text-xs text-slate-500">
                  Add sponsored placements, configure ad positions, preview
                  banners, and monitor impressions & clicks.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Create Ad Form */}
                <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <h3 className="text-sm font-bold text-slate-900 pb-2 border-b border-slate-100">
                    Add New Advertisement
                  </h3>
                  <form onSubmit={handleAddAd} className="space-y-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Headline / Campaign Title *
                      </label>
                      <input
                        type="text"
                        required
                        value={adTitle}
                        onChange={(e) => setAdTitle(e.target.value)}
                        placeholder="e.g. Safaricom 5G Router Promo"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Sponsor Brand Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={adSponsor}
                        onChange={(e) => setAdSponsor(e.target.value)}
                        placeholder="e.g. Safaricom PLC"
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          Ad Format
                        </label>
                        <select
                          value={adFormat}
                          onChange={(e) =>
                            setAdFormat(e.target.value as AdFormat)
                          }
                          className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                        >
                          <option value="banner">Banner Ad</option>
                          <option value="video">Video Ad</option>
                        </select>
                      </div>

                      {adFormat === "video" ? (
                        <>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Video Duration
                            </label>
                            <input
                              type="text"
                              value={adVideoDuration}
                              onChange={(e) => setAdVideoDuration(e.target.value)}
                              placeholder="e.g. 0:45"
                              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              VAST Tag URL (optional)
                            </label>
                            <input
                              type="url"
                              value={adVastUrl}
                              onChange={(e) => setAdVastUrl(e.target.value)}
                              placeholder="https://example.com/vast.xml"
                              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                            />
                            <p className="text-[10px] text-slate-400 mt-1">
                              When set, earners watch the real ad via a VAST
                              player on Daily Easy Earning.
                            </p>
                          </div>
                        </>
                      ) : (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Button CTA Label
                          </label>
                          <input
                            type="text"
                            value={adCta}
                            onChange={(e) => setAdCta(e.target.value)}
                            className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Placement Position (Tasks, Banners & Video Slots)
                      </label>
                      <select
                        value={adPosition}
                        onChange={(e) =>
                          setAdPosition(e.target.value as AdPosition)
                        }
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      >
                        <option value="task_list_banner">
                          Tasks Marketplace Top Banner (task_list_banner)
                        </option>
                        <option value="task_list_inline">
                          Between Task Cards Inline Banner (task_list_inline)
                        </option>
                        <option value="task_list_video">
                          Tasks Marketplace Video Ad (task_list_video)
                        </option>
                        <option value="task_details_video">
                          Task Details Sidebar Video Ad (task_details_video)
                        </option>
                        <option value="task_details_sidebar">
                          Task Details Sidebar Banner (task_details_sidebar)
                        </option>
                        <option value="task_instructions_below">
                          Below Task Instructions Banner (task_instructions_below)
                        </option>
                        <option value="dashboard_banner">
                          User Dashboard Top Banner (dashboard_banner)
                        </option>
                        <option value="dashboard_section">
                          User Dashboard Content Section (dashboard_section)
                        </option>
                        <option value="homepage_top_leaderboard">
                          Landing Page Top Leaderboard (homepage_top_leaderboard)
                        </option>
                        <option value="homepage_promo">
                          Landing Page Mid Promo Banner (homepage_promo)
                        </option>
                        <option value="homepage_video_spotlight">
                          Landing Page Video Spotlight (homepage_video_spotlight)
                        </option>
                        <option value="homepage_native_left">
                          Landing Page Native Card Left (homepage_native_left)
                        </option>
                        <option value="homepage_native_right">
                          Landing Page Native Card Right (homepage_native_right)
                        </option>
                        <option value="homepage_bottom_banner">
                          Landing Page Bottom Banner (homepage_bottom_banner)
                        </option>
                        <option value="recording_program_top">
                          Recording Program Top Banner (recording_program_top)
                        </option>
                        <option value="recording_program_bottom">
                          Recording Program Bottom Banner
                          (recording_program_bottom)
                        </option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Ad Copy / Description
                      </label>
                      <textarea
                        rows={2}
                        value={adDesc}
                        onChange={(e) => setAdDesc(e.target.value)}
                        placeholder="Short promotional copy..."
                        className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md"
                      />
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2 px-4 bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold rounded-md cursor-pointer"
                    >
                      Add Advertisement
                    </button>
                  </form>
                </div>

                {/* Ad List & Stats */}
                <div className="lg:col-span-7 space-y-4">
                  {previewAdId && (
                    <div className="bg-slate-100 border border-slate-200 rounded-lg p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                        <span>Live Advertisement Preview</span>
                        <button
                          type="button"
                          onClick={() => setPreviewAdId(null)}
                          className="text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Close Preview
                        </button>
                      </div>
                      <AdvertisementBanner
                        position="dashboard_banner"
                        customAd={ads.find((a) => a.id === previewAdId)}
                      />
                    </div>
                  )}

                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                            <th className="py-3 px-4">Campaign / Sponsor</th>
                            <th className="py-3 px-4">Position</th>
                            <th className="py-3 px-4">Impressions / Clicks</th>
                            <th className="py-3 px-4">Status</th>
                            <th className="py-3 px-4 text-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-xs">
                          {pagedAds.map((ad) => {
                            const ctr = (
                              (ad.clicks / Math.max(1, ad.impressions)) *
                              100
                            ).toFixed(1);
                            return (
                              <tr key={ad.id} className="hover:bg-slate-50/80">
                                <td className="py-3.5 px-4">
                                  <p className="font-semibold text-slate-900">
                                    {ad.title}
                                  </p>
                                  <span className="text-[11px] text-slate-400">
                                    {ad.sponsor}
                                  </span>
                                </td>
                                <td className="py-3.5 px-4">
                                  <div className="flex items-center gap-1.5 mb-0.5">
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider ${
                                        ad.format === "video"
                                          ? "bg-emerald-50 text-[#16A34A] border border-emerald-200"
                                          : "bg-slate-100 text-slate-600"
                                      }`}
                                    >
                                      {ad.format === "video"
                                        ? "Video Ad"
                                        : "Banner Ad"}
                                    </span>
                                    <span className="font-mono text-[11px] text-slate-600">
                                      {ad.position}
                                    </span>
                                  </div>
                                </td>
                                <td className="py-3.5 px-4 text-slate-700 whitespace-nowrap">
                                  <strong>
                                    {ad.impressions.toLocaleString()}
                                  </strong>{" "}
                                  views • <strong>{ad.clicks}</strong> clicks (
                                  {ctr}%)
                                </td>
                                <td className="py-3.5 px-4">
                                  <StatusBadge
                                    status={ad.active ? "Active" : "Inactive"}
                                  />
                                </td>
                                <td className="py-3.5 px-4 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => setPreviewAdId(ad.id)}
                                      className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                                      title="Preview Ad"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => toggleAdActive(ad.id)}
                                      className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded cursor-pointer"
                                      title="Toggle Active"
                                    >
                                      <Power className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => deleteAd(ad.id)}
                                      className="p-1.5 bg-slate-100 hover:text-red-600 text-slate-700 rounded cursor-pointer"
                                      title="Delete Ad"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                    <Pagination
                      page={adsPage}
                      totalItems={ads.length}
                      pageSize={ADMIN_PAGE_SIZE}
                      onPageChange={setAdsPage}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 10. REPORTS */}
          {activeTab === "reports" && (
            <div className="space-y-6">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  Platform Performance Reports
                </h2>
                <p className="text-xs text-slate-500">
                  Analytics on task completion volume, approval rates, and
                  disbursed rewards.
                </p>
              </div>
              <EarningsChart />
            </div>
          )}

          {/* 11. SETTINGS */}
          {activeTab === "settings" && (
            <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-lg p-6 max-w-xl space-y-4">
              <h2 className="text-base font-bold text-slate-900">
                Platform Rules & Payout Configuration
              </h2>
              {settingsSaved && (
                <div className="p-3 rounded-md bg-[#F0FDF4] border border-emerald-200 text-xs font-semibold text-[#14532D]">
                  Platform settings saved!
                </div>
              )}
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Minimum M-Pesa Withdrawal Threshold (KSh)
                  </label>
                  <input
                    type="number"
                    value={minWithdrawalSetting}
                    onChange={(e) =>
                      setMinWithdrawalSetting(Number(e.target.value))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Referral Commission Per Qualified Friend (KSh)
                  </label>
                  <input
                    type="number"
                    value={referralBonusSetting}
                    onChange={(e) =>
                      setReferralBonusSetting(Number(e.target.value))
                    }
                    className="w-full px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSettingsSaved(true);
                    setTimeout(() => setSettingsSaved(false), 2500);
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[#16A34A] text-white rounded-md cursor-pointer"
                >
                  Save Configuration
                </button>
              </div>
            </div>

            {/* Site announcement + maintenance mode controls */}
            <SiteControls />
            </div>
          )}
        </main>

        {/* Withdrawal review dialog — amount & M-Pesa number large */}
        {(() => {
          const wth = withdrawals.find((w) => w.id === reviewWthId);
          if (!wth) return null;
          const act = (status: "Completed" | "On Hold" | "Failed") => {
            processWithdrawal(
              wth.id,
              status,
              reviewNotes.trim() || undefined
            );
            setReviewWthId(null);
            setUserApprovalToast(
              `${wth.reference} marked ${status.toLowerCase()} for ${wth.userName}.`
            );
          };
          return (
            <div
              className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
              onClick={() => setReviewWthId(null)}
            >
              <div
                className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Review Withdrawal — {wth.reference}
                    </h3>
                    <p className="text-xs text-slate-500">
                      Send the money manually via M-Pesa, then mark paid.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setReviewWthId(null)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-5 py-5 space-y-4">
                  <div className="rounded-lg bg-[#F0FDF4] border border-emerald-200 p-4 text-center space-y-1">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                      Amount to Send
                    </p>
                    <p className="text-3xl font-bold text-[#14532D]">
                      KSh {wth.amount.toLocaleString()}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      to M-Pesa
                    </p>
                    <p className="text-2xl font-mono font-bold text-slate-900 tracking-wide">
                      {wth.mpesaNumber}
                    </p>
                  </div>

                  <div className="text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">User</span>
                      <span className="font-semibold text-slate-800">
                        {wth.userName} ({wth.userEmail})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Requested</span>
                      <span className="text-slate-700">{wth.requestedAt}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Status</span>
                      <StatusBadge status={wth.status} />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Notes / M-Pesa Receipt (optional)
                    </label>
                    <textarea
                      rows={2}
                      value={reviewNotes}
                      onChange={(e) => setReviewNotes(e.target.value)}
                      placeholder="e.g. M-Pesa code QGH7X2TP4A"
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
                    />
                  </div>

                  <div className="space-y-2">
                    <button
                      type="button"
                      onClick={() => act("Completed")}
                      className="w-full py-2.5 px-4 bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold rounded-md flex items-center justify-center gap-2 cursor-pointer"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>I Sent the Money — Mark Paid</span>
                    </button>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => act("On Hold")}
                        className="py-2 px-3 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold rounded-md cursor-pointer"
                      >
                        Hold
                      </button>
                      <button
                        type="button"
                        onClick={() => act("Failed")}
                        className="py-2 px-3 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold rounded-md cursor-pointer"
                      >
                        Failed
                      </button>
                    </div>
                    <Link
                      href={`/admin/withdrawals/${wth.id}`}
                      className="block text-center text-[11px] font-semibold text-slate-500 hover:text-[#16A34A]"
                    >
                      Open full earnings audit →
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {/* Withdrawal invite composer — custom email to the user */}
        {inviteUser && (
          <div
            className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
            onClick={() => setInviteUser(null)}
          >
            <div
              className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-lg w-full overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Send Withdrawal Invite
                  </h3>
                  <p className="text-xs text-slate-500">
                    To: {inviteUser.email} · Balance: KSh{" "}
                    {(inviteUser.availableBalance || 0).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInviteUser(null)}
                  className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-5 py-5 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Subject
                  </label>
                  <input
                    type="text"
                    value={inviteSubject}
                    onChange={(e) => setInviteSubject(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Message
                  </label>
                  <textarea
                    rows={9}
                    value={inviteBody}
                    onChange={(e) => setInviteBody(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:border-[#16A34A] font-mono"
                  />
                  <p className="text-[10px] text-slate-400 mt-1">
                    A green &quot;Request Withdrawal&quot; button linked to
                    their balance is appended automatically.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={inviteSendingId === inviteUser.id}
                  onClick={async () => {
                    setInviteSendingId(inviteUser.id);
                    try {
                      const link = await sendWithdrawalInvite(
                        inviteUser.id,
                        {
                          subject: inviteSubject,
                          body: inviteBody,
                        }
                      );
                      if (link) {
                        try {
                          await navigator.clipboard.writeText(link);
                        } catch {
                          /* clipboard unavailable */
                        }
                        setUserApprovalToast(
                          `Withdrawal invite emailed to ${inviteUser.email} — link copied to clipboard.`
                        );
                        setInviteUser(null);
                      } else {
                        setUserApprovalToast(
                          `${inviteUser.name} has no email on file.`
                        );
                      }
                    } finally {
                      setInviteSendingId(null);
                    }
                  }}
                  className="w-full py-2.5 px-4 bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <Mail className="w-4 h-4" />
                  <span>
                    {inviteSendingId === inviteUser.id
                      ? "Sending..."
                      : "Send Email"}
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Per-user earnings breakdown modal */}
        {earningsUser &&
          (() => {
            const userTxns = transactions.filter(
              (t) => t.userId === earningsUser.id
            );
            const byType = new Map<string, number>();
            userTxns.forEach((t) => {
              byType.set(t.type, (byType.get(t.type) ?? 0) + t.amount);
            });
            const typeRows = Array.from(byType.entries()).sort(
              (a, b) => b[1] - a[1]
            );
            const ledgerNet = userTxns.reduce((s, t) => s + t.amount, 0);
            return (
              <div
                className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
                onClick={() => setEarningsUser(null)}
              >
                <div
                  className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 sticky top-0 bg-white">
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-slate-900 truncate">
                        Earnings Breakdown — {earningsUser.name}
                      </h3>
                      <p className="text-xs text-slate-500 truncate">
                        {earningsUser.email}
                      </p>
                      <div className="flex flex-wrap gap-2 mt-2">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[#F0FDF4] border border-emerald-200 text-[#14532D]">
                          Available: KSh{" "}
                          {(earningsUser.availableBalance || 0).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700">
                          Total Earned: KSh{" "}
                          {(earningsUser.totalEarnings || 0).toLocaleString()}
                        </span>
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-sky-50 border border-sky-200 text-sky-800">
                          Ledger Net: {ledgerNet >= 0 ? "+" : "-"}KSh{" "}
                          {Math.abs(ledgerNet).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEarningsUser(null)}
                      className="p-1 rounded-md text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
                      aria-label="Close"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="px-5 py-4 space-y-4">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Earnings by Source
                      </h4>
                      {typeRows.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          No ledger entries recorded for this user yet.
                        </p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {typeRows.map(([type, total]) => (
                            <div
                              key={type}
                              className="flex items-center justify-between px-3 py-2 rounded-md bg-slate-50 border border-slate-200"
                            >
                              <span className="text-xs font-medium text-slate-600">
                                {type}
                              </span>
                              <span
                                className={`text-xs font-bold tabular-nums ${
                                  total >= 0
                                    ? "text-[#16A34A]"
                                    : "text-red-600"
                                }`}
                              >
                                {total >= 0 ? "+" : "-"}KSh{" "}
                                {Math.abs(total).toLocaleString()}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Edit Earnings
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {(
                          [
                            ["availableBalance", "Available Balance"],
                            ["totalEarnings", "Total Earnings"],
                            ["pendingEarnings", "Pending Earnings"],
                            ["taskEarnings", "Task Earnings"],
                            ["referralEarnings", "Referral Earnings"],
                            ["completedTasks", "Completed Tasks"],
                          ] as const
                        ).map(([key, label]) => (
                          <label key={key} className="block">
                            <span className="text-[10px] font-semibold text-slate-500">
                              {label}
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={
                                earningsEdit[key] ??
                                String(
                                  (earningsUser[key as keyof UserProfile] as
                                    | number
                                    | undefined) ?? 0
                                )
                              }
                              onChange={(e) =>
                                setEarningsEdit((p) => ({
                                  ...p,
                                  [key]: e.target.value,
                                }))
                              }
                              className="mt-0.5 w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                            />
                          </label>
                        ))}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <button
                          type="button"
                          disabled={earningsSaving}
                          onClick={async () => {
                            setEarningsSaving(true);
                            try {
                              await updateUserEarnings(earningsUser.id, {
                                availableBalance:
                                  Number(earningsEdit.availableBalance) ||
                                  0,
                                totalEarnings:
                                  Number(earningsEdit.totalEarnings) || 0,
                                pendingEarnings:
                                  Number(earningsEdit.pendingEarnings) || 0,
                                taskEarnings:
                                  Number(earningsEdit.taskEarnings) || 0,
                                referralEarnings:
                                  Number(earningsEdit.referralEarnings) || 0,
                                completedTasks:
                                  Number(earningsEdit.completedTasks) || 0,
                              });
                              setEarningsEdit({});
                            } finally {
                              setEarningsSaving(false);
                            }
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803d] text-white rounded-md cursor-pointer disabled:opacity-60"
                        >
                          {earningsSaving ? "Saving..." : "Save Earnings"}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (
                              !window.confirm(
                                `Delete ALL earnings data for ${earningsUser.name}? This zeroes their balances/earnings and removes their ledger entries.`
                              )
                            )
                              return;
                            await deleteUserEarnings(earningsUser.id);
                            setEarningsUser(null);
                          }}
                          className="px-3.5 py-1.5 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md cursor-pointer"
                        >
                          Delete Earnings Data
                        </button>
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                        Recent Ledger Entries ({userTxns.length})
                      </h4>
                      {userTxns.length === 0 ? (
                        <p className="text-xs text-slate-400">
                          This user has no transactions in the ledger.
                        </p>
                      ) : (
                        <TransactionTable
                          transactions={userTxns}
                          limit={15}
                        />
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })()}
      </div>
    </div>
  );
}

