"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  CreditCard,
  Loader2,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  Users,
  Wallet,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import { StatusBadge } from "@/components/StatusBadge";
import { TransactionTable } from "@/components/TransactionTable";
import type { Submission } from "@/lib/types";

// submittedAt/requestedAt are locale strings like "21/12/2026, 19:30" — parse
// explicitly because lexicographic/Date parsing would misread day/month order.
function parseTimestamp(value: string): number {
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

function AdminUserDetailContent() {
  const params = useParams<{ id: string }>();
  const {
    user,
    firebaseUser,
    authLoading,
    allUsers,
    submissions,
    withdrawals,
    transactions,
    logoutUser,
    deleteSubmission,
    deleteSubmissions,
    deletePendingSubmissionsForUser,
    updateUserEarnings,
  } = useApp();

  const [removingSubId, setRemovingSubId] = useState<string | null>(null);
  const [clearingPending, setClearingPending] = useState(false);
  const [bulkDeleteStatus, setBulkDeleteStatus] = useState<
    "pending" | "approved" | "rejected"
  >("pending");
  const [clearingByStatus, setClearingByStatus] = useState(false);
  const [balanceEditOpen, setBalanceEditOpen] = useState(false);
  const [balanceEdit, setBalanceEdit] = useState<Record<string, string>>({});
  const [balanceSaving, setBalanceSaving] = useState(false);

  const targetUser = allUsers.find((u) => u.id === params.id);

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-sm w-full text-center space-y-3 shadow-xs">
          <Loader2 className="w-7 h-7 text-[#16A34A] animate-spin mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Loading User Profile...
          </p>
        </div>
      </div>
    );
  }

  const canView = user.role === "admin";

  if (!firebaseUser || !canView) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-md w-full text-center space-y-4 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            Admin Access Required
          </h1>
          <p className="text-xs text-slate-500">
            Only administrators can view user details.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Link
              href="/login"
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-md hover:bg-[#15803d]"
            >
              Sign In as Admin
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logoutUser();
              }}
              className="w-full sm:w-auto inline-flex items-center justify-center px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
            >
              Switch Account
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!targetUser) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center">
          <Link
            href="/admin?tab=users"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-[#16A34A]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Manage Users</span>
          </Link>
        </header>
        <main className="flex-1 p-6 max-w-3xl w-full mx-auto flex items-center justify-center">
          <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3 w-full">
            <p className="text-sm font-bold text-slate-900">
              User not found
            </p>
            <p className="text-xs text-slate-500">
              This user may have been removed from Firestore.
            </p>
          </div>
        </main>
      </div>
    );
  }

  const userTxns = transactions.filter((t) => t.userId === targetUser.id);
  const userSubs = submissions
    .filter((s) => s.userId === targetUser.id)
    .sort((a, b) => parseTimestamp(b.submittedAt) - parseTimestamp(a.submittedAt));
  const userWithdrawals = withdrawals
    .filter((w) => w.userId === targetUser.id)
    .sort((a, b) => parseTimestamp(b.requestedAt) - parseTimestamp(a.requestedAt));

  const byType = new Map<string, number>();
  userTxns.forEach((t) => {
    byType.set(t.type, (byType.get(t.type) ?? 0) + t.amount);
  });
  const typeRows = Array.from(byType.entries()).sort((a, b) => b[1] - a[1]);
  const ledgerNet = userTxns.reduce((s, t) => s + t.amount, 0);

  const roleLabel =
    targetUser.role === "admin"
      ? "Super Admin"
      : targetUser.role === "agent-admin"
        ? "Agent Admin"
        : "User";

  const statCards = [
    {
      label: "Available Balance",
      value: `KSh ${(targetUser.availableBalance || 0).toLocaleString()}`,
      icon: Wallet,
      accent: "text-[#16A34A]",
    },
    {
      label: "Pending Earnings",
      value: `KSh ${(targetUser.pendingEarnings || 0).toLocaleString()}`,
      icon: Clock,
      accent: "text-amber-600",
    },
    {
      label: "Total Earned",
      value: `KSh ${(targetUser.totalEarnings || 0).toLocaleString()}`,
      icon: CheckCircle2,
      accent: "text-slate-800",
    },
    {
      label: "Completed Tasks",
      value: String(targetUser.completedTasks ?? 0),
      icon: Briefcase,
      accent: "text-slate-800",
    },
    {
      label: "Task Earnings",
      value: `KSh ${(targetUser.taskEarnings || 0).toLocaleString()}`,
      icon: ClipboardCheck,
      accent: "text-slate-800",
    },
    {
      label: "Referral Earnings",
      value: `KSh ${(targetUser.referralEarnings || 0).toLocaleString()}`,
      icon: Users,
      accent: "text-slate-800",
    },
  ];

  const handleRemoveSubmission = async (s: Submission) => {
    const balanceNote =
      s.status === "Approved"
        ? ` This will reverse the KSh ${s.reward.toLocaleString()} reward from their available balance, total/task earnings and completed task count, and add a reversal entry to their ledger.`
        : s.status === "Pending Review"
          ? ` This will deduct KSh ${s.reward.toLocaleString()} from their pending earnings.`
          : "";
    if (
      !window.confirm(
        `Remove submission #${s.id} for "${s.taskTitle}"?${balanceNote}`
      )
    ) {
      return;
    }
    setRemovingSubId(s.id);
    try {
      await deleteSubmission(s.id);
    } finally {
      setRemovingSubId(null);
    }
  };

  const pendingSubCount = userSubs.filter(
    (s) => s.status === "Pending Review"
  ).length;
  const pendingSubRewardTotal = userSubs
    .filter((s) => s.status === "Pending Review")
    .reduce((sum, s) => sum + s.reward, 0);

  const handleClearPendingSubmissions = async () => {
    if (
      !window.confirm(
        `Remove ALL ${pendingSubCount} pending submission${
          pendingSubCount === 1 ? "" : "s"
        } for ${targetUser.name}? This will deduct KSh ${pendingSubRewardTotal.toLocaleString()} from their pending earnings and cannot be undone.`
      )
    ) {
      return;
    }
    setClearingPending(true);
    try {
      await deletePendingSubmissionsForUser(targetUser.id);
    } finally {
      setClearingPending(false);
    }
  };

  const statusMatches = (s: (typeof userSubs)[number]) =>
    bulkDeleteStatus === "pending"
      ? s.status === "Pending Review"
      : bulkDeleteStatus === "approved"
      ? s.status === "Approved"
      : s.status === "Rejected" || s.status === "Revision Required";

  const bulkDeleteSubs = userSubs.filter(statusMatches);
  const bulkDeleteRewardTotal = bulkDeleteSubs.reduce(
    (sum, s) => sum + s.reward,
    0
  );

  const handleDeleteByStatus = async () => {
    const label =
      bulkDeleteStatus === "pending"
        ? "pending review"
        : bulkDeleteStatus === "approved"
        ? "approved"
        : "rejected/revision";
    const balanceNote =
      bulkDeleteStatus === "pending"
        ? `deduct KSh ${bulkDeleteRewardTotal.toLocaleString()} from pending earnings`
        : bulkDeleteStatus === "approved"
        ? `reverse KSh ${bulkDeleteRewardTotal.toLocaleString()} from available/total earnings`
        : "remove the submissions (no balance change)";
    if (
      !window.confirm(
        `Delete ALL ${bulkDeleteSubs.length} ${label} submission${
          bulkDeleteSubs.length === 1 ? "" : "s"
        } for ${targetUser.name}? This will ${balanceNote} and cannot be undone.`
      )
    ) {
      return;
    }
    setClearingByStatus(true);
    try {
      await deleteSubmissions(bulkDeleteSubs.map((s) => s.id));
    } finally {
      setClearingByStatus(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col">
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
        <Link
          href="/admin?tab=users"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Manage Users</span>
        </Link>
        <StatusBadge status={targetUser.status} size="md" />
      </header>

      <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
        {/* Profile card */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-center gap-4">
              {targetUser.photoURL ? (
                <img
                  src={targetUser.photoURL}
                  alt={targetUser.name}
                  className="w-14 h-14 rounded-full object-cover border border-slate-200"
                />
              ) : (
                <div className="w-14 h-14 rounded-full bg-[#14532D] text-white text-lg font-bold flex items-center justify-center">
                  {targetUser.avatarInitials}
                </div>
              )}
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-lg sm:text-xl font-bold text-slate-900">
                    {targetUser.name}
                  </h1>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                      targetUser.role === "admin"
                        ? "bg-[#14532D] text-white"
                        : targetUser.role === "agent-admin"
                          ? "bg-emerald-100 text-[#14532D] border border-emerald-300"
                          : "bg-slate-100 text-slate-700"
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {roleLabel}
                  </span>
                </div>
                <div className="mt-1.5 space-y-1 text-xs text-slate-500">
                  <p className="flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-slate-400" />
                    {targetUser.email}
                    {targetUser.emailVerified && (
                      <span className="text-[#16A34A] font-semibold">
                        (verified)
                      </span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-slate-400" />
                    {targetUser.phone || "—"}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Wallet className="w-3.5 h-3.5 text-slate-400" />
                    M-Pesa: {targetUser.mpesaNumber || "—"}
                    {targetUser.mpesaConfirmed && (
                      <span className="text-[#16A34A] font-semibold">
                        (confirmed
                        {targetUser.mpesaConfirmedAt
                          ? ` ${targetUser.mpesaConfirmedAt}`
                          : ""}
                        )
                      </span>
                    )}
                  </p>
                  <p className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    Joined {targetUser.joinedDate}
                    {targetUser.referralCode && (
                      <span className="text-slate-400">
                        • Referral code: {targetUser.referralCode}
                      </span>
                    )}
                  </p>
                  {(targetUser.assignedAgentName ||
                    targetUser.rateTier ||
                    targetUser.sessionRate) && (
                    <p className="flex items-center gap-1.5">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      {targetUser.assignedAgentName &&
                        `Agent: ${targetUser.assignedAgentName}`}
                      {targetUser.rateTier &&
                        ` • Rate tier: ${targetUser.rateTier}`}
                      {targetUser.sessionRate != null &&
                        ` • KSh ${targetUser.sessionRate}/session`}
                      {targetUser.onlineRateUsd != null &&
                        targetUser.onlineRateUsd > 0 &&
                        ` • $${targetUser.onlineRateUsd}/hr online`}
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/admin?tab=submissions`}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md"
              >
                <ClipboardCheck className="w-3.5 h-3.5" />
                <span>Their Submissions ({userSubs.length})</span>
              </Link>
            </div>
          </div>
        </div>

        {/* Balance & earnings stats */}
        <div className="flex items-center justify-between gap-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 flex-1">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.label}
                className="bg-white border border-slate-200 rounded-lg p-4"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  <Icon className={`w-3.5 h-3.5 ${card.accent}`} />
                  {card.label}
                </div>
                <p className="mt-1.5 text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                  {card.value}
                </p>
              </div>
            );
          })}
          </div>
          <button
            type="button"
            onClick={() => {
              setBalanceEdit({
                availableBalance: String(targetUser.availableBalance ?? 0),
                pendingEarnings: String(targetUser.pendingEarnings ?? 0),
                totalEarnings: String(targetUser.totalEarnings ?? 0),
                taskEarnings: String(targetUser.taskEarnings ?? 0),
                referralEarnings: String(targetUser.referralEarnings ?? 0),
                completedTasks: String(targetUser.completedTasks ?? 0),
              });
              setBalanceEditOpen(true);
            }}
            className="shrink-0 self-start px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 rounded-md cursor-pointer"
          >
            Edit Balances
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Earnings by source */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-sm font-bold text-slate-900">
                Earnings by Source
              </h2>
              <span
                className={`text-xs font-bold tabular-nums ${
                  ledgerNet >= 0 ? "text-[#16A34A]" : "text-red-600"
                }`}
              >
                Ledger net: {ledgerNet >= 0 ? "+" : "-"}KSh{" "}
                {Math.abs(ledgerNet).toLocaleString()}
              </span>
            </div>
            {typeRows.length === 0 ? (
              <p className="text-xs text-slate-400">
                No ledger entries recorded for this user yet.
              </p>
            ) : (
              <div className="space-y-2">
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
                        total >= 0 ? "text-[#16A34A]" : "text-red-600"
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

          {/* Submissions */}
          <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3">
              <h2 className="text-sm font-bold text-slate-900">
                Task Submissions ({userSubs.length})
              </h2>
              {userSubs.length > 0 && (
                <div className="flex items-center gap-1.5">
                  <select
                    value={bulkDeleteStatus}
                    onChange={(e) =>
                      setBulkDeleteStatus(
                        e.target.value as "pending" | "approved" | "rejected"
                      )
                    }
                    className="px-2 py-1.5 text-[11px] font-semibold bg-white border border-red-200 text-red-700 rounded-md"
                  >
                    <option value="pending">Pending</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                  </select>
                  <button
                    type="button"
                    onClick={handleDeleteByStatus}
                    disabled={clearingByStatus || bulkDeleteSubs.length === 0}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {clearingByStatus ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5" />
                    )}
                    <span>
                      Delete {bulkDeleteSubs.length} • KSh{" "}
                      {bulkDeleteRewardTotal.toLocaleString()}
                    </span>
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Task</th>
                    <th className="py-3 px-4">Submitted</th>
                    <th className="py-3 px-4">Reward</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {userSubs.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 px-4 text-center text-slate-400"
                      >
                        This user has no task submissions yet.
                      </td>
                    </tr>
                  ) : (
                    userSubs.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/80">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-slate-900">
                            {s.taskTitle}
                          </p>
                          <span className="text-[11px] text-slate-400">
                            #{s.id} • {s.category}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                          {s.submittedAt}
                        </td>
                        <td className="py-3 px-4 font-bold text-[#14532D] whitespace-nowrap">
                          KSh {s.reward}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <StatusBadge status={s.status} />
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/admin/submissions/${s.id}`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-[#16A34A] hover:bg-[#15803d] text-white"
                            >
                              Review
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleRemoveSubmission(s)}
                              disabled={removingSubId === s.id}
                              title="Remove submission and reverse balance"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                              {removingSubId === s.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              <span>Remove</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Withdrawals */}
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#16A34A]" />
            <h2 className="text-sm font-bold text-slate-900">
              Withdrawal Requests ({userWithdrawals.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Requested</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">M-Pesa</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {userWithdrawals.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 px-4 text-center text-slate-400"
                    >
                      No withdrawal requests from this user.
                    </td>
                  </tr>
                ) : (
                  userWithdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-slate-50/80">
                      <td className="py-3 px-4 font-mono font-medium text-slate-800">
                        {w.reference}
                      </td>
                      <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                        {w.requestedAt}
                      </td>
                      <td className="py-3 px-4 font-bold text-slate-900 whitespace-nowrap">
                        KSh {w.amount.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {w.mpesaNumber}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <StatusBadge status={w.status} />
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          href={`/admin/withdrawals/${w.id}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-md bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
                        >
                          Open
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Transaction ledger */}
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Transaction Ledger ({userTxns.length})
          </h2>
          <TransactionTable transactions={userTxns} limit={50} />
        </div>
      </main>

      {/* Edit balances modal */}
      {balanceEditOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          onClick={() => !balanceSaving && setBalanceEditOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-xl shadow-xl max-w-md w-full overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100">
              <h3 className="text-sm font-bold text-slate-900">
                Edit Balances — {targetUser.name}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {targetUser.email} · changes write straight to Firestore
              </p>
            </div>
            <div className="px-5 py-4 grid grid-cols-2 gap-3">
              {(
                [
                  ["availableBalance", "Available Balance (KSh)"],
                  ["pendingEarnings", "Pending Earnings (KSh)"],
                  ["totalEarnings", "Total Earnings (KSh)"],
                  ["taskEarnings", "Task Earnings (KSh)"],
                  ["referralEarnings", "Referral Earnings (KSh)"],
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
                    value={balanceEdit[key] ?? ""}
                    onChange={(e) =>
                      setBalanceEdit((p) => ({
                        ...p,
                        [key]: e.target.value,
                      }))
                    }
                    className="mt-0.5 w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-md"
                  />
                </label>
              ))}
            </div>
            <div className="px-5 py-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBalanceEditOpen(false)}
                disabled={balanceSaving}
                className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={balanceSaving}
                onClick={async () => {
                  setBalanceSaving(true);
                  try {
                    await updateUserEarnings(targetUser.id, {
                      availableBalance:
                        Number(balanceEdit.availableBalance) || 0,
                      pendingEarnings:
                        Number(balanceEdit.pendingEarnings) || 0,
                      totalEarnings: Number(balanceEdit.totalEarnings) || 0,
                      taskEarnings: Number(balanceEdit.taskEarnings) || 0,
                      referralEarnings:
                        Number(balanceEdit.referralEarnings) || 0,
                      completedTasks: Number(balanceEdit.completedTasks) || 0,
                    });
                    setBalanceEditOpen(false);
                  } finally {
                    setBalanceSaving(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803d] rounded-md cursor-pointer disabled:opacity-60"
              >
                {balanceSaving ? "Saving..." : "Save Balances"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminUserDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg p-8 max-w-sm w-full text-center space-y-3 shadow-xs">
            <Loader2 className="w-7 h-7 text-[#16A34A] animate-spin mx-auto" />
            <p className="text-sm font-semibold text-slate-800">
              Loading User Profile...
            </p>
          </div>
        </div>
      }
    >
      <AdminUserDetailContent />
    </Suspense>
  );
}
