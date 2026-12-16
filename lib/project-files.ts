import type { createClient } from "@/lib/supabase/server";

type Client = NonNullable<Awaited<ReturnType<typeof createClient>>>;
const allowed = ["data:application/pdf", "data:image/jpeg", "data:image/png", "data:image/webp", "data:image/gif"];

// Saves one file on a project with its first version. The database decides who may (documents_write).
export async function storeProjectFile(supabase: Client, input: { projectId: string; category: string; title: string; fileName: string; file: string }): Promise<{ id: string; error: null } | { id: null; error: string }> {
  if (!allowed.some((prefix) => input.file.startsWith(prefix)) || input.file.length > 3_800_000) return { id: null, error: "This one is heavier than the studio can hold." };
  const { data: auth } = await supabase.auth.getUser();
  const userId = auth.user?.id ?? null;
  const { data: document, error } = await supabase
    .from("documents")
    .insert({ project_id: input.projectId, category: input.category, title: input.title, current_path: input.file, created_by: userId })
    .select("id")
    .single();
  if (error) return { id: null, error: error.message };
  const version = await supabase.from("document_versions").insert({ document_id: document.id, version_number: 1, file_path: input.file, file_name: input.fileName, uploaded_by: userId });
  if (version.error) {
    await supabase.from("documents").delete().eq("id", document.id);
    return { id: null, error: version.error.message };
  }
  return { id: document.id, error: null };
}
