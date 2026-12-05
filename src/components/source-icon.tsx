import {
  CalendarDays,
  FileSpreadsheet,
  Globe,
  Mail,
  Megaphone,
  MessagesSquare,
  Phone,
  Store,
  Tag,
  Users,
  Video,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Glyph = (props: { className?: string }) => React.ReactNode;

const Facebook: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <circle cx="12" cy="12" r="11" fill="#1877F2" />
    <path
      fill="#fff"
      d="M13.4 19v-5.6h1.9l.3-2.3h-2.2V9.7c0-.6.2-1.1 1.1-1.1h1.2v-2a15 15 0 0 0-1.7-.1c-1.7 0-2.9 1-2.9 2.9v1.7H9.2v2.3h1.9V19h2.3z"
    />
  </svg>
);

const Instagram: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="#E4405F" />
    <rect x="5.5" y="5.5" width="13" height="13" rx="4" fill="none" stroke="#fff" strokeWidth="1.8" />
    <circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" strokeWidth="1.8" />
    <circle cx="16.1" cy="7.9" r="1" fill="#fff" />
  </svg>
);

const TikTok: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="6" fill="#111" />
    <path
      fill="#fff"
      d="M14.6 5h-2.3v9.3a1.9 1.9 0 1 1-1.9-1.9c.2 0 .4 0 .6.1v-2.4a4.3 4.3 0 1 0 3.6 4.2V9.6a5.5 5.5 0 0 0 3.2 1V8.3A3.2 3.2 0 0 1 14.6 5z"
    />
  </svg>
);

const WhatsApp: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#25D366" d="M12 1a11 11 0 0 0-9.5 16.5L1 23l5.6-1.5A11 11 0 1 0 12 1z" />
    <path
      fill="#fff"
      d="M17.3 14.6c-.3-.1-1.7-.8-1.9-.9-.3-.1-.5-.1-.7.1l-.9 1.1c-.2.2-.3.2-.6.1a7.6 7.6 0 0 1-3.8-3.3c-.3-.5.3-.5.8-1.6.1-.2 0-.4 0-.5l-.9-2.1c-.2-.5-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4s1 2.8 1.2 3c.1.2 2 3.1 4.9 4.3 1.8.8 2.5.8 3.4.7.6-.1 1.7-.7 2-1.4.2-.7.2-1.3.2-1.4-.1-.1-.3-.2-.6-.4z"
    />
  </svg>
);

const YouTube: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="1" y="4" width="22" height="16" rx="5" fill="#FF0000" />
    <path fill="#fff" d="M10 8.5v7l6-3.5z" />
  </svg>
);

const LinkedIn: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <rect x="1" y="1" width="22" height="22" rx="4" fill="#0A66C2" />
    <path fill="#fff" d="M6 9.5h2.6V18H6zM7.3 5.3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM10.3 9.5h2.5v1.2c.4-.7 1.2-1.4 2.6-1.4 2.7 0 3.2 1.8 3.2 4.1V18H16v-4.1c0-1 0-2.2-1.4-2.2s-1.6 1-1.6 2.1V18h-2.6z" />
  </svg>
);

const Google: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#4285F4" d="M22.6 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8z" />
    <path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23z" />
    <path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.1a11 11 0 0 0 0 9.8z" />
    <path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7.1l3.7 2.8C6.7 7.3 9.1 5.4 12 5.4z" />
  </svg>
);

const Messenger: Glyph = ({ className }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path fill="#0084FF" d="M12 1C5.9 1 1 5.6 1 11.3c0 3 1.3 5.6 3.5 7.5V23l3.9-2.1c1.1.3 2.3.5 3.6.5 6.1 0 11-4.6 11-10.3S18.1 1 12 1z" />
    <path fill="#fff" d="m5.6 14.4 3.3-5.2 3.1 2.3 3.1-2.3-3.3 5.2-3.1-2.3z" />
  </svg>
);

/** Lucide icons take the muted text colour. */
const plain =
  (Icon: React.ComponentType<{ className?: string }>): Glyph =>
  ({ className }) => <Icon className={cn("text-muted-foreground", className)} />;

const Other = plain(Tag);

/** First match wins: the brand names, then the usual ways people arrive. */
const RULES: [RegExp, Glyph][] = [
  [/messenger/i, Messenger],
  [/face ?book|\bfb\b|meta/i, Facebook],
  [/insta|\big\b/i, Instagram],
  [/tik ?tok/i, TikTok],
  [/whats ?app|\bwa\b/i, WhatsApp],
  [/you ?tube|\byt\b/i, YouTube],
  [/linked ?in/i, LinkedIn],
  [/google|gmb|\bseo\b/i, Google],
  [/counsel/i, plain(Video)],
  [/orbit|chat|inbox/i, plain(MessagesSquare)],
  [/web|site|online|form|landing/i, plain(Globe)],
  [/walk|office|visit|branch/i, plain(Store)],
  [/refer|friend|alumni|student/i, plain(Users)],
  [/call|phone|tele/i, plain(Phone)],
  [/mail/i, plain(Mail)],
  [/event|seminar|workshop|webinar|fair|expo/i, plain(CalendarDays)],
  [/import|sheet|excel|csv/i, plain(FileSpreadsheet)],
  [/\bads?\b|campaign|boost|promo/i, plain(Megaphone)],
];

/** A small icon for where a lead came from; its name shows on hover. */
export function SourceIcon({
  name,
  campaign,
  className,
}: {
  name?: string | null;
  campaign?: string | null;
  className?: string;
}) {
  if (!name) return null;
  const Icon = RULES.find(([re]) => re.test(name))?.[1] ?? Other;
  const label = [name, campaign].filter(Boolean).join(" · ");
  return (
    <span title={label} aria-label={label} role="img" className="inline-flex shrink-0">
      <Icon className={cn("size-3.5", className)} />
    </span>
  );
}
