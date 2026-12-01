type RowClient = {
  from: (table: string) => any;
};

export function assignmentForRole(role: string) {
  if (role === "client_rep") return "client_rep";
  if (role === "employee") return "employee";
  return "supervisor";
}

export function projectAccess(assignment: string) {
  if (assignment === "supervisor") {
    return {
      can_view: true,
      can_edit: true,
      can_approve: true,
      can_view_wages: false,
      can_view_costs: false,
      can_update_tasks: true,
      can_view_own_attendance: true,
      can_upload: true,
    };
  }
  if (assignment === "employee") {
    return {
      can_view: true,
      can_edit: false,
      can_approve: false,
      can_view_wages: false,
      can_view_costs: false,
      can_update_tasks: true,
      can_view_own_attendance: true,
      can_upload: true,
    };
  }
  return {
    can_view: true,
    can_edit: false,
    can_approve: false,
    can_view_wages: false,
    can_view_costs: false,
    can_update_tasks: false,
    can_view_own_attendance: false,
    can_upload: false,
  };
}

export async function assignUserToEveryProject(client: RowClient, userId: string, role: string) {
  const { data: projects, error } = await client.from("projects").select("id");
  if (error) return { error: error.message };
  const assignment = assignmentForRole(role);
  const rows = (projects ?? []).map((project: { id: string }) => ({
    project_id: project.id,
    user_id: userId,
    assignment,
    ...projectAccess(assignment),
  }));
  if (rows.length === 0) return { error: null as string | null };
  const saved = await client.from("project_members").upsert(rows, { onConflict: "project_id,user_id" });
  return { error: saved.error?.message ?? null };
}

export async function assignProjectToActiveMembers(client: RowClient, projectId: string) {
  const { data: people, error } = await client.from("profiles").select("id, role").eq("active", true);
  if (error) return { error: error.message };
  const rows = (people ?? []).map((person: { id: string; role?: string }) => {
    const assignment = assignmentForRole(person.role ?? "employee");
    return {
      project_id: projectId,
      user_id: person.id,
      assignment,
      ...projectAccess(assignment),
    };
  });
  if (rows.length === 0) return { error: null as string | null };
  const saved = await client.from("project_members").upsert(rows, { onConflict: "project_id,user_id" });
  return { error: saved.error?.message ?? null };
}
