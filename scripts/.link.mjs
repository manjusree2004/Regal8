import { readFileSync, writeFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
const env = Object.fromEntries(readFileSync(new URL("../.env.local", import.meta.url), "utf8").split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#")).map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]));
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const email = process.argv[2];
const r = await sb.auth.admin.generateLink({ type: "magiclink", email });
if (r.error) { console.log("error", r.error.message); process.exit(1); }
writeFileSync(process.argv[3], `http://localhost:3001/auth/open?token_hash=${r.data.properties.hashed_token}&type=magiclink`);
const p = await sb.from("profiles").select("role, active, full_name").eq("id", r.data.user.id).single();
console.log("link written for", email, JSON.stringify(p.data));
