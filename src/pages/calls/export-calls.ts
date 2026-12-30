import { callsService } from "@/services/calls.service";
import type { ApiCall, CallsFilters } from "@/types/calls-api";

function csvCell(value: string | number | null | undefined) {
  let text = String(value ?? "");
  // Keep spreadsheet applications from interpreting text as a formula.
  if (typeof value === "string" && /^[\s]*[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function callCells(call: ApiCall) {
  return [call.id, call.call_timestamp, call.lead_name, call.lead_reference_number,
    call.phone_number, call.direction, call.duration_seconds, call.caller,
    call.created_by_name, call.outcome, call.notes, call.next_followup_at,
    call.next_action, call.recording_url];
}

/** Fetch every page using the current filters before downloading a CSV. */
export async function exportCalls(filters: CallsFilters) {
  const headings = ["Call ID", "Date and time", "Lead", "Lead reference", "Phone",
    "Direction", "Duration (seconds)", "Caller", "Logged by", "Outcome", "Notes",
    "Next follow-up", "Next action", "Recording URL"];
  const lines = [headings.map(csvCell).join(",")];
  let page = 1;
  let more = true;
  while (more) {
    const result = await callsService.list({ ...filters, page, page_size: 100 });
    lines.push(...result.results.map((call) => callCells(call).map(csvCell).join(",")));
    more = Boolean(result.next);
    page += 1;
  }
  const blob = new Blob(["\uFEFF", lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `calls-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return lines.length - 1;
}
