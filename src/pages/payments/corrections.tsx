import { useSearchParams } from "react-router-dom";
import { NoAccess } from "@/components/no-access";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCorrectionRights } from "@/hooks/use-payment-changes";
import { CorrectionList } from "./correction-list";

const TABS = [
  { status: "pending", label: "Waiting", empty: "No corrections are waiting." },
  { status: "approved", label: "Approved", empty: "No corrections were approved yet." },
  { status: "rejected", label: "Rejected", empty: "No corrections were rejected." },
  { status: "outdated", label: "Outdated", empty: "No corrections are outdated." },
] as const;

/** The approvers' inbox. The open tab is in the address (?status=), so it can be shared. */
export default function PaymentCorrectionsPage() {
  const { approve } = useCorrectionRights();
  const [params, setParams] = useSearchParams();
  const tab = TABS.find((t) => t.status === params.get("status")) ?? TABS[0];

  if (!approve) return <NoAccess />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Payment corrections</h1>
        <p className="font-general-sans text-muted-foreground mt-1 leading-5">
          Approve or reject the corrections others ask for.
        </p>
      </div>
      <Tabs value={tab.status} onValueChange={(status) => setParams({ status }, { replace: true })}>
        <TabsList>
          {TABS.map((t) => (
            <TabsTrigger key={t.status} value={t.status}>
              {t.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      {/* A new tab starts on its first page. */}
      <CorrectionList key={tab.status} filter={{ status: tab.status }} emptyText={tab.empty} />
    </div>
  );
}
