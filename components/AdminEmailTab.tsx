"use client";

import React, { useMemo, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Mail,
  Search,
  Send,
  Users,
  X,
} from "lucide-react";
import {
  queueMailBatchToFirestore,
  WINGPOLL_EMAIL_FROM_ADDRESS,
} from "@/lib/firebase";
import type { UserProfile } from "@/lib/types";

type RecipientMode = "all" | "active" | "selected";

interface AdminEmailTabProps {
  users: UserProfile[];
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function interpolate(template: string, user: UserProfile): string {
  const name = user.name?.trim() || "there";
  return template
    .replace(/\{\{name\}\}/g, name)
    .replace(/\{\{email\}\}/g, user.email || "");
}

function renderEmailHtml(body: string): string {
  const paragraphs = body
    .split(/\n{2,}/)
    .map(
      (paragraph) =>
        `<p style="margin:0 0 12px">${escapeHtml(paragraph).replace(
          /\n/g,
          "<br>"
        )}</p>`
    )
    .join("");

  return (
    `<div style="font-family:Arial,sans-serif;font-size:14px;` +
    `color:#0f172a;max-width:560px">${paragraphs}</div>`
  );
}

function roleLabel(user: UserProfile): string {
  if (user.role === "admin") return "Super Admin";
  if (user.role === "agent-admin") return "Agent Admin";
  return "User";
}

function statusClass(status: UserProfile["status"]): string {
  if (status === "Active") {
    return "bg-[#F0FDF4] border-emerald-200 text-[#14532D]";
  }
  if (status === "Pending Approval") {
    return "bg-amber-50 border-amber-200 text-amber-800";
  }
  if (status === "Suspended" || status === "Rejected") {
    return "bg-red-50 border-red-200 text-red-700";
  }
  return "bg-slate-100 border-slate-200 text-slate-600";
}

export function AdminEmailTab({ users }: AdminEmailTabProps) {
  const [mode, setMode] = useState<RecipientMode>("all");
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const emailUsers = useMemo(
    () => users.filter((u) => (u.email || "").trim().length > 0),
    [users]
  );

  const activeCount = useMemo(
    () => emailUsers.filter((u) => u.status === "Active").length,
    [emailUsers]
  );

  const filteredUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return emailUsers;
    return emailUsers.filter(
      (u) =>
        (u.name || "").toLowerCase().includes(query) ||
        (u.email || "").toLowerCase().includes(query)
    );
  }, [emailUsers, search]);

  const recipients = useMemo(() => {
    if (mode === "selected") {
      return emailUsers.filter((u) => selectedIds.has(u.id));
    }
    if (mode === "active") {
      return emailUsers.filter((u) => u.status === "Active");
    }
    return emailUsers;
  }, [mode, emailUsers, selectedIds]);

  const toggleUser = (userId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(userId)) {
        next.delete(userId);
      } else {
        next.add(userId);
      }
      return next;
    });
  };

  const selectFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredUsers.forEach((u) => next.add(u.id));
      return next;
    });
  };

  const clearSelected = () => setSelectedIds(new Set());

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    setResult(null);

    if (!subject.trim() || !body.trim()) {
      setResult({
        type: "error",
        message: "Please enter both a subject and a message body.",
      });
      return;
    }
    if (recipients.length === 0) {
      setResult({
        type: "error",
        message: "No recipients selected. Choose all users or select people first.",
      });
      return;
    }

    setSending(true);
    try {
      const mails = recipients.map((u) => {
        const personalizedBody = interpolate(body, u);
        const personalizedSubject = interpolate(subject, u);
        return {
          to: u.email.trim(),
          subject: personalizedSubject,
          html: renderEmailHtml(personalizedBody),
          text: `${personalizedBody}\n\n— WingPoll (${WINGPOLL_EMAIL_FROM_ADDRESS})`,
        };
      });

      await queueMailBatchToFirestore(mails);
      setResult({
        type: "success",
        message: `Queued ${mails.length} email${
          mails.length === 1 ? "" : "s"
        } from ${WINGPOLL_EMAIL_FROM_ADDRESS}.`,
      });
      setSubject("");
      setBody("");
      setSelectedIds(new Set());
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : "";
      const isPermissionError = rawMessage.includes(
        "Missing or insufficient permissions"
      );
      setResult({
        type: "error",
        message: isPermissionError
          ? "Firestore denied access to the mail collection. Allow admin users to create documents in `mail` in Firestore security rules."
          : rawMessage ||
            "Failed to queue emails. Check Firestore rules and the Trigger Email extension.",
      });
    } finally {
      setSending(false);
    }
  };

  const modeOptions: { id: RecipientMode; label: string }[] = [
    { id: "all", label: "All users" },
    { id: "active", label: "Active only" },
    { id: "selected", label: "Selected" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold text-slate-900">Email Users</h2>
        <p className="text-xs text-slate-500">
          Send a message from {WINGPOLL_EMAIL_FROM_ADDRESS} to every user or a
          hand-picked group. Emails are queued through the configured WingPoll
          mail service.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Recipients</h3>
              <p className="text-xs text-slate-500">
                {emailUsers.length} user{emailUsers.length === 1 ? "" : "s"} with
                an email address
              </p>
            </div>
            <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5">
              {modeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setMode(option.id)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded cursor-pointer transition-colors ${
                    mode === option.id
                      ? "bg-white text-[#14532D] shadow-sm border border-emerald-200"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="p-4 border-b border-slate-100">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A]"
              />
            </div>
            {mode === "selected" && (
              <div className="flex items-center justify-between mt-3">
                <span className="text-[11px] font-semibold text-slate-500">
                  {recipients.length} selected
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={selectFiltered}
                    className="text-[11px] font-semibold text-[#16A34A] hover:underline cursor-pointer"
                  >
                    Select all shown
                  </button>
                  <button
                    type="button"
                    onClick={clearSelected}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
          </div>

          {mode === "selected" ? (
            <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
              {filteredUsers.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400">
                  No users match your search.
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const checked = selectedIds.has(u.id);
                  return (
                    <label
                      key={u.id}
                      className={`flex items-start gap-3 px-4 py-3 cursor-pointer transition-colors ${
                        checked ? "bg-[#F0FDF4]" : "hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleUser(u.id)}
                        className="mt-1 w-4 h-4 accent-[#16A34A] cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-xs font-semibold text-slate-900 truncate">
                            {u.name}
                          </p>
                          <span className="inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700">
                            {roleLabel(u)}
                          </span>
                          <span
                            className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-semibold ${statusClass(
                              u.status
                            )}`}
                          >
                            {u.status}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {u.email}
                        </p>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          ) : (
            <div className="p-6">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-[#F0FDF4] border border-emerald-200 flex items-center justify-center text-[#16A34A]">
                  <Users className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-900">
                    {mode === "active"
                      ? `${activeCount} active account${activeCount === 1 ? "" : "s"}`
                      : `${emailUsers.length} recipient${emailUsers.length === 1 ? "" : "s"}`}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    {mode === "active"
                      ? "Only users whose account status is Active will receive this email."
                      : "Every registered user with an email address on file will receive this email."}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={handleSend}
          className="bg-white border border-slate-200 rounded-lg p-5 space-y-4 h-fit"
        >
          <div>
            <h3 className="text-sm font-bold text-slate-900">Compose</h3>
            <p className="text-xs text-slate-500">
              Use {"{{name}}"} or {"{{email}}"} to personalize each message.
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              From
            </label>
            <input
              type="text"
              value={WINGPOLL_EMAIL_FROM_ADDRESS}
              readOnly
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Subject *
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. Important WingPoll update"
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Message *
            </label>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={"Hi {{name}},\n\nWrite your message here..."}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-md focus:outline-none focus:bg-white focus:border-[#16A34A] font-mono"
            />
          </div>

          {result && (
            <div
              className={`p-3 rounded-md border text-xs font-semibold flex items-start gap-2 ${
                result.type === "success"
                  ? "bg-[#F0FDF4] border-emerald-200 text-[#14532D]"
                  : "bg-red-50 border-red-200 text-red-700"
              }`}
            >
              {result.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              ) : (
                <X className="w-4 h-4 mt-0.5 shrink-0" />
              )}
              <span>{result.message}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={sending || recipients.length === 0}
            className="w-full py-2.5 px-4 bg-[#16A34A] hover:bg-[#15803d] text-white text-xs font-semibold rounded-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
          >
            {sending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Queueing {recipients.length} email{recipients.length === 1 ? "" : "s"}...</span>
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                <span>
                  Send to {recipients.length} recipient{recipients.length === 1 ? "" : "s"}
                </span>
              </>
            )}
          </button>

          <div className="flex items-center gap-2 text-[11px] text-slate-400">
            <Mail className="w-3.5 h-3.5" />
            <span>Delivery is handled by the Trigger Email extension.</span>
          </div>
        </form>
      </div>
    </div>
  );
}
