import { fetchLeadsAction } from "@/features/crm/actions";
import { NaiaCommandCenter } from "@/features/naia/naia-command-center";

export default function NaiaPage() {
  return <NaiaCommandCenter loadLeads={fetchLeadsAction} />;
}
