"use server";

import { kindLabel, loadMaterialCentre, unitLabel } from "@/lib/materials";
import { money, qty } from "@/lib/format";

export type ProjectMaterialMove = {
  id: string;
  projectId: string;
  materialId: string;
  name: string;
  kind: string;
  quantity: string;
  date: string;
  amount: string | null;
};

export async function loadProjectMaterialHistory(): Promise<{
  error: string | null;
  showMoney: boolean;
  projects: { id: string; name: string }[];
  rows: ProjectMaterialMove[];
}> {
  const data = await loadMaterialCentre({ includeLedger: true });
  if (!data.access.view) {
    return { error: "This account cannot open project materials.", showMoney: false, projects: [], rows: [] };
  }
  const names = new Map(data.projects.map((project) => [project.id, project.name]));
  const rows = data.ledger.flatMap((row) => {
    if (!row.project_id) return [];
    if (!names.has(row.project_id)) names.set(row.project_id, row.project_name || "Project");
    return [{
      id: row.id,
      projectId: row.project_id,
      materialId: row.material_item_id,
      name: row.material_name,
      kind: kindLabel(row.kind),
      quantity: `${qty(row.quantity)} ${unitLabel(row.unit)}`,
      date: row.txn_date,
      amount: data.access.money ? (row.amount === null ? "—" : money(row.amount)) : null,
    }];
  });
  const projects = [...names.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { error: data.error, showMoney: data.access.money, projects, rows };
}
