import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { navGroupsFor } from "@/components/layout/nav";
import { useAuth } from "@/context/auth";
import { useRole } from "@/context/role";
import { useWorkspace } from "@/context/workspace";
import { comboOf, isMac, isTyping, isVisible, pickerOpen, scope, topDialog } from "@/lib/shortcuts";
import { CommandPalette } from "./command-palette";
import {
  pageActions,
  pageKeys,
  pressShortcut,
  searchBox,
  tableRows,
  visibleTabs,
  type PageAction,
  type PageKeys,
} from "./page-actions";
import { ShortcutsHelp } from "./shortcuts-help";

function focusSearch(): boolean {
  const input = searchBox();
  if (!input) return false;
  input.focus();
  input.select();
  return true;
}

/** Number keys pick a tab in the first tab bar of the dialog or page. */
function selectTab(n: number): boolean {
  const tab = visibleTabs()[n - 1];
  if (!tab || tab.getAttribute("aria-disabled") === "true" || (tab as HTMLButtonElement).disabled) return false;
  if (tab.hasAttribute("data-radix-collection-item")) {
    // Radix tabs change on mouse down or focus, not on click.
    tab.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 0 }));
    tab.focus();
  } else {
    tab.click();
  }
  return true;
}

/** ⌘Enter / ⌘S: save the form being filled, or press the main button of the open dialog. */
function submitForm(target: EventTarget | null): boolean {
  const dialog = topDialog();
  if (dialog?.getAttribute("role") === "alertdialog") return false; // confirmations need a deliberate click
  const fromTarget = (target as HTMLElement | null)?.closest?.("form") ?? null;
  const mainForms = dialog ? [] : Array.from(document.querySelectorAll<HTMLFormElement>("main form")).filter(isVisible);
  const form =
    (fromTarget && (!dialog || dialog.contains(fromTarget)) ? fromTarget : null) ??
    dialog?.querySelector("form") ??
    (mainForms.length === 1 ? mainForms[0] : null);
  if (form) {
    const submit = form.querySelector<HTMLButtonElement>("button[type='submit']");
    if (!submit?.disabled) form.requestSubmit();
    return true;
  }
  if (dialog) {
    const buttons = Array.from(
      dialog.querySelectorAll<HTMLButtonElement>("[data-slot='dialog-footer'] button, [data-slot='sheet-footer'] button"),
    ).filter((b) => isVisible(b) && !b.disabled);
    const main = buttons.at(-1);
    if (main) {
      main.click();
      return true;
    }
  }
  return false;
}

/**
 * Keyboard shortcuts for the whole app: ⌘K search (leads and pages), ? for the
 * keys of this page, J / K / Enter in lists, 1–9 for tabs, ⌘S to save, and
 * every button that carries aria-keyshortcuts.
 */
export function KeyboardShortcuts() {
  const { pathname } = useLocation();
  const { user } = useAuth();
  const { canAll } = useRole();
  const { isB2B } = useWorkspace();
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [actions, setActions] = useState<PageAction[]>([]);
  const [keys, setKeys] = useState<PageKeys | null>(null);
  const row = useRef<HTMLTableRowElement | null>(null);

  const pages = useMemo(
    () =>
      navGroupsFor(isB2B)
        .flatMap((g) => g.items)
        .filter((item) => (!item.staffOnly || !!user?.is_staff) && (!item.cap || canAll(item.cap))),
    [user, canAll, isB2B],
  );

  const pickRow = useCallback((next: HTMLTableRowElement | null) => {
    row.current?.removeAttribute("data-kbd-active");
    row.current = next;
    if (next) {
      next.setAttribute("data-kbd-active", "");
      next.scrollIntoView({ block: "nearest" });
    }
  }, []);

  // A new page starts with no row picked.
  useEffect(() => pickRow(null), [pathname, pickRow]);

  const liveRow = useCallback(() => (row.current?.isConnected ? row.current : null), []);

  useEffect(() => {
    function moveRow(step: number) {
      const rows = tableRows();
      if (rows.length === 0) return false;
      const at = liveRow() ? rows.indexOf(row.current as HTMLTableRowElement) : -1;
      const next = at === -1 ? (step > 0 ? 0 : rows.length - 1) : Math.min(rows.length - 1, Math.max(0, at + step));
      pickRow(rows[next]);
      return true;
    }

    function openRow(target: HTMLElement | null) {
      const r = liveRow();
      if (!r || !scope().contains(r)) return false;
      if (target?.closest("button, a, input, select, textarea, [role='tab'], [role='button']")) return false;
      if (r.classList.contains("cursor-pointer")) r.click();
      else r.querySelector<HTMLElement>("a[href]")?.click();
      return true;
    }

    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      const mod = isMac ? e.metaKey : e.ctrlKey;
      const key = e.key;

      if (mod && !e.altKey && !e.shiftKey && key.toLowerCase() === "k") {
        e.preventDefault();
        setActions(pageActions(liveRow()));
        setPalette((o) => !o);
        return;
      }
      if (mod && !e.altKey && (key === "Enter" || key.toLowerCase() === "s")) {
        if (submitForm(e.target)) e.preventDefault();
        return;
      }
      if (key === "Escape") {
        if (!topDialog()) pickRow(null);
        return;
      }
      if (isTyping(e.target) || pickerOpen()) return;

      // Combos with Ctrl / ⌘ / Alt only come from buttons that ask for them.
      if (e.ctrlKey || e.metaKey || e.altKey) {
        if (pressShortcut(comboOf(e), liveRow())) e.preventDefault();
        return;
      }

      if (key === "?") {
        e.preventDefault();
        setKeys(pageKeys(liveRow()));
        setHelp(true);
        return;
      }
      if (key === "/") {
        if (focusSearch()) e.preventDefault();
        return;
      }
      if (key === "j" || key === "k") {
        if (moveRow(key === "j" ? 1 : -1)) e.preventDefault();
        return;
      }
      if ((key === "Enter" || key === "o") && openRow(e.target as HTMLElement)) {
        e.preventDefault();
        return;
      }
      if (key === "Enter") return;
      if (/^[1-9]$/.test(key)) {
        if (selectTab(Number(key))) e.preventDefault();
        return;
      }
      if (pressShortcut(comboOf(e), liveRow())) e.preventDefault();
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pickRow, liveRow]);

  return (
    <>
      <CommandPalette open={palette} onClose={() => setPalette(false)} pages={pages} actions={actions} />
      <ShortcutsHelp open={help} onClose={() => setHelp(false)} keys={keys} />
    </>
  );
}
