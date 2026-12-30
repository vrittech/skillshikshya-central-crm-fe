const nepalDateTime = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Kathmandu", day: "numeric", month: "short", year: "numeric",
  hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true,
});

export function formatCallDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : nepalDateTime.format(date);
}
