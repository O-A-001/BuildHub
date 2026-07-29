"use client";

// Танзимот -> дастаҳои фурӯш (`/crm/settings/teams`).
//
// Тамоми мантиқ дар `CrmSalesTeamManager` аст: даста луғат нест ва қоидаҳои
// худро дорад (ду M2M, роҳбар, набудани сатри глобалӣ).

import { CrmSalesTeamManager } from "../../../../features/crm/settings";

export default function CrmSalesTeamsPage() {
  return <CrmSalesTeamManager />;
}
