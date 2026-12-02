export function getSupabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  // Either name works: older projects call it the anon key, newer Supabase (and its Vercel
  // integration) call it the publishable key.
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !anonKey || url.includes("YOUR-PROJECT") || anonKey.includes("your-anon")) {
    return null;
  }

  return { url, anonKey };
}
