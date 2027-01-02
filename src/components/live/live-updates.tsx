import { useQueryClient, type Query } from "@tanstack/react-query";
import { BellRing } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { useWorkspace } from "@/context/workspace";
import { onRemoteChange, noteRemoteChange } from "@/lib/live/recent";
import { live } from "@/lib/live/socket";
import { LIVE_TAB } from "@/lib/live/tab";

/** The lists to fetch again when something of a kind changes (backend apps.live.signals). */
const LISTS: Record<string, string[]> = {
  lead: ["leads", "my-new-leads", "followups", "enquiries", "reports"],
  call: ["calls", "call-minutes", "leads", "reports"],
  followup: ["followups", "leads", "reports"],
  enquiry: ["enquiries", "leads", "reports"],
  money: ["enrollments", "payments", "payment-corrections", "invoices", "leads", "students", "student", "course-batches", "batches", "reports"],
  teams: ["teams", "student"],
  email: ["emails"],
  student: ["students", "student", "leads", "course-batches", "reports"],
  course: ["courses", "course-batches", "batches", "course-categories", "reports"],
  config: [
    "lead-sources",
    "lead-statuses",
    "lead-priorities",
    "lead-tags",
    "lead-actions",
    "learning-modes",
    "institutions",
    "campaigns",
    "payment-accounts",
    "email-templates",
  ],
  user: ["users", "task-people"],
  // Bucket list: the same in every workspace.
  task: ["tasks", "task", "task-buckets"],
  task_config: ["task-buckets", "task-labels", "tasks"],
};

/** Kinds that show on a lead's own page. */
const ON_LEAD = new Set(["lead", "call", "followup", "enquiry", "money", "teams", "email", "student"]);

/** Never fetched again after a reconnect: they don't change while the app is open. */
const STATIC = new Set(["workspaces", "permissions", "invite", "public-fees", "email-variables", "email-preview"]);

/** Changes arriving close together are fetched once. */
const GATHER_MS = 300;

const LIVE_ROW_TINT = "rgb(29 160 119 / 0.16)";

/** A row showing a lead someone else just changed glows once (rows mark themselves with data-live-lead). */
function glowRows(leadId: number) {
  const find = () => document.querySelectorAll<HTMLElement>(`[data-live-lead="${leadId}"]`);
  const glow = (rows: NodeListOf<HTMLElement>) =>
    rows.forEach((row) => {
      const rest = getComputedStyle(row).backgroundColor;
      row.animate?.([{ backgroundColor: LIVE_ROW_TINT }, { backgroundColor: rest }], {
        duration: 1800,
        easing: "cubic-bezier(0.23, 1, 0.32, 1)",
      });
    });
  // After the list has fetched the change (a new row only exists then).
  window.setTimeout(() => {
    const rows = find();
    if (rows.length) glow(rows);
    else window.setTimeout(() => glow(find()), 900);
  }, 350);
}

/**
 * Keeps every open page up to date: connects to the live service for the
 * open workspace, fetches again what others changed, and shows a toast for a
 * new notification (a lead given to you). Nothing is fetched while the tab is
 * hidden; it catches up when seen again.
 */
export function LiveUpdates() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { workspace } = useWorkspace();
  const userId = user?.id;
  const slug = workspace?.slug;

  useEffect(() => {
    if (userId == null || !slug) return;
    live.start(slug);
    return () => live.stop();
  }, [userId, slug]);

  useEffect(() => onRemoteChange(glowRows), []);

  useEffect(() => {
    const lists = new Set<string>();
    const leads = new Set<number>();
    let everyLead = false;
    let everything = false;
    let timer: number | undefined;

    const onLead = (q: Query) =>
      q.queryKey[0] === "lead" &&
      (everyLead || q.queryKey[1] === "enrollment-page" || q.queryKey.some((k) => leads.has(Number(k))));

    const flush = () => {
      timer = undefined;
      if (document.hidden) return;
      if (everything) {
        void qc.invalidateQueries({ predicate: (q) => !STATIC.has(String(q.queryKey[0])) });
      } else {
        for (const root of lists) void qc.invalidateQueries({ queryKey: [root] });
        if (everyLead || leads.size) void qc.invalidateQueries({ predicate: onLead });
      }
      lists.clear();
      leads.clear();
      everyLead = everything = false;
    };
    const later = () => {
      if (timer === undefined) timer = window.setTimeout(flush, GATHER_MS);
    };
    const onVisible = () => {
      if (!document.hidden && (everything || everyLead || lists.size || leads.size)) later();
    };
    document.addEventListener("visibilitychange", onVisible);

    const offMessage = live.onMessage((m) => {
      if (m.t === "changes") {
        // This tab's own save: it already fetched what it changed.
        if (m.tab && m.tab === LIVE_TAB) return;
        for (const kind of m.kinds ?? m.items.map((i) => i.kind)) {
          for (const root of LISTS[kind] ?? []) lists.add(root);
          if (m.kinds && ON_LEAD.has(kind)) everyLead = true;
        }
        for (const item of m.items) {
          if (item.lead != null) {
            leads.add(item.lead);
            // Your own change from another tab still glows, without "Updated by" you.
            noteRemoteChange(item.lead, m.by && m.by.id !== userId ? m.by.name : null);
          } else if (ON_LEAD.has(item.kind)) {
            everyLead = true;
          }
        }
        later();
      } else if (m.t === "notify") {
        void qc.invalidateQueries({ queryKey: ["notifications"] });
        // A missed follow-up has its own alert, with a sound (notification bell).
        if (m.kind === "followup_missed") return;
        const link = m.link;
        toast(m.title, {
          description: m.message,
          icon: <BellRing className="live-bell text-primary-600 size-5" />,
          duration: 8_000,
          action: link ? { label: "Open", onClick: () => navigate(link) } : undefined,
        });
      }
    });
    // Connected again after a drop: changes may have been missed, so fetch what's on screen.
    const offOpen = live.onOpen((again) => {
      if (!again) return;
      everything = true;
      later();
    });

    return () => {
      offMessage();
      offOpen();
      document.removeEventListener("visibilitychange", onVisible);
      window.clearTimeout(timer);
    };
  }, [qc, navigate, userId]);

  return null;
}
