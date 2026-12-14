import { fetchAll } from "@/lib/fetch-all";
import { createClient } from "@/lib/supabase/server";
import { getSupabaseEnv } from "@/lib/supabase/env";
import { studioToday } from "@/lib/today";

export type DashboardProject = {
  id: string;
  name: string;
  location: string | null;
  status: "planning" | "active" | "on_hold" | "completed" | "archived";
  progress: number | null;
};

export type ScheduleItem = {
  id: string;
  time: string;
  title: string;
};

export type DashboardData = {
  configured: boolean;
  signedIn: boolean;
  name: string | null;
  roleLabel: string | null;
  initials: string;
  activeProjects: number;
  openTasks: number;
  teamMembers: number;
  attendancePercent: number | null;
  projects: DashboardProject[];
  schedule: ScheduleItem[];
};

const roleLabels: Record<string, string> = {
  admin: "Admin",
  client_rep: "Client Representative",
  supervisor: "Supervisor",
  employee: "Employee",
};

function initialsFrom(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = parts.slice(0, 2).map((part) => part[0]?.toUpperCase() ?? "");
  return letters.join("") || "R8";
}

const empty: DashboardData = {
  configured: false,
  signedIn: false,
  name: null,
  roleLabel: null,
  initials: "R8",
  activeProjects: 0,
  openTasks: 0,
  teamMembers: 0,
  attendancePercent: null,
  projects: [],
  schedule: [],
};

export async function loadDashboard(): Promise<DashboardData> {
  if (!getSupabaseEnv()) return empty;

  const supabase = await createClient();
  if (!supabase) return empty;

  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) {
    return { ...empty, configured: true };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role, active")
    .eq("id", auth.user.id)
    .maybeSingle();

  if (!profile || profile.active === false) {
    return { ...empty, configured: true };
  }

  const today = studioToday();
  const monthStart = `${today.slice(0, 7)}-01`;

  const [projectsResult, tasksResult, peopleResult, attendanceResult, scheduleResult] =
    await Promise.all([
      supabase.from("projects").select("id, name, location, status"),
      // Every row (plain reads stop at 1000, which skewed progress and attendance on big sites).
      fetchAll(() => supabase.from("tasks").select("id, project_id, status, completion_percent, deadline, title", { count: "exact" }).order("id")),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("active", true),
      fetchAll(() => supabase
        .from("attendance")
        .select("id, status", { count: "exact" })
        .gte("work_date", monthStart)
        .lte("work_date", today)
        .order("id")),
      supabase
        .from("tasks")
        .select("id, title, deadline")
        .eq("deadline", today)
        .neq("status", "completed"),
    ]);

  const projects = projectsResult.data ?? [];
  const tasks = tasksResult.data ?? [];
  const progressByProject = new Map<string, number[]>();

  for (const task of tasks) {
    const bucket = progressByProject.get(task.project_id) ?? [];
    bucket.push(task.completion_percent ?? 0);
    progressByProject.set(task.project_id, bucket);
  }

  const attendance = attendanceResult.data ?? [];
  const attendancePercent =
    attendance.length === 0
      ? null
      : Math.round(
          (attendance.filter((row) => row.status === "present" || row.status === "half_day").length /
            attendance.length) *
            100,
        );

  const name = profile.full_name?.trim() || "there";

  return {
    configured: true,
    signedIn: true,
    name,
    roleLabel: roleLabels[profile.role] ?? "Member",
    initials: initialsFrom(name),
    activeProjects: projects.filter((project) => project.status === "active").length,
    openTasks: tasks.filter((task) => task.status === "pending" || task.status === "in_progress" || task.status === "delayed").length,
    teamMembers: peopleResult.count ?? 0,
    attendancePercent,
    projects: projects.map((project) => {
      const scores = progressByProject.get(project.id) ?? [];
      const progress =
        scores.length === 0
          ? null
          : Math.round(scores.reduce((sum, value) => sum + value, 0) / scores.length);
      return {
        id: project.id,
        name: project.name,
        location: project.location,
        status: project.status,
        progress,
      };
    }),
    schedule: (scheduleResult.data ?? []).map((task) => ({
      id: task.id,
      time: "Due",
      title: task.title,
    })),
  };
}
