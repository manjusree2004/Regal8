import { updateSignIn } from "@/app/actions/auth";
import { saveSettings } from "@/app/actions/settings";
import { createClient } from "@/lib/supabase/server";
import { loadStudioSession } from "@/lib/studio";

export const dynamic = "force-dynamic";

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const { notice, error: formError } = await searchParams;
  const session = await loadStudioSession();
  const supabase = session.signedIn ? await createClient() : null;
  const loaded = supabase
    ? await supabase.from("company_settings").select("studio_name, currency, vat_rate, standard_hours, ot_multiplier, allow_self_approval, material_categories").eq("id", 1).maybeSingle()
    : { data: null, error: null };
  const fallback = loaded.error && supabase
    ? await supabase.from("company_settings").select("studio_name, currency, vat_rate, standard_hours, ot_multiplier").eq("id", 1).maybeSingle()
    : null;
  const data = (loaded.data ?? fallback?.data ?? null) as {
    studio_name: string;
    currency: string;
    vat_rate: number;
    standard_hours: number;
    ot_multiplier: number;
    allow_self_approval?: boolean;
    material_categories?: string[];
  } | null;
  const accountEmail = supabase ? (await supabase.auth.getUser()).data.user?.email ?? "" : "";
  const error = loaded.data ? null : fallback?.error ?? loaded.error;
  const categories = Array.isArray(data?.material_categories) ? data.material_categories.join("\n") : "";

  return (
    <section className="max-w-2xl">
      <h1 className="text-[32px] font-semibold tracking-[-0.03em]">Settings</h1>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
        Working hours, overtime, material categories, and whether someone may decide their own payment request.
      </p>
      {notice && notice !== "saved" ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">{notice}</p> : null}
      {notice === "saved" ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">Settings saved.</p> : null}
      {session.signedIn ? (
        <form action={updateSignIn} className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <h2 className="text-lg font-semibold">Your sign-in</h2>
          <p className="text-sm leading-6 text-[#6f6b64]">Change the email or password for this account. A new email is confirmed from the message sent to that inbox.</p>
          <Field label="Email" name="email" defaultValue={accountEmail} disabled={false} autoComplete="email" />
          <Field label="New password" name="password" defaultValue="" disabled={false} type="password" autoComplete="new-password" />
          <button className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Update sign-in</button>
        </form>
      ) : null}
      {formError ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{formError}</p> : null}
      {error ? <p className="mt-4 text-sm text-[#8a4032]">{error.message}</p> : null}
      {!session.signedIn ? <p className="mt-4 text-sm text-[#6f6b64]">Sign in to load studio settings.</p> : null}
      {data ? (
        <form action={saveSettings} className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5">
          <Field label="Studio name" name="studioName" defaultValue={data.studio_name} disabled={session.role !== "admin"} />
          <Field label="Currency" name="currency" defaultValue={data.currency} disabled={session.role !== "admin"} />
          <Field label="VAT rate (0.05 is 5%)" name="vatRate" defaultValue={String(data.vat_rate)} disabled={session.role !== "admin"} />
          <Field label="Standard working day (hours)" name="standardHours" defaultValue={String(data.standard_hours)} disabled={session.role !== "admin"} />
          <Field label="Overtime multiplier" name="otMultiplier" defaultValue={String(data.ot_multiplier)} disabled={session.role !== "admin"} />
          <label className="block text-sm text-[#6f6b64]">
            Material categories, one per line
            <textarea name="categories" defaultValue={categories} rows={6} disabled={session.role !== "admin"} className="mt-2 w-full rounded-xl border border-[#e6e1d8] px-3 py-2 text-[#1c1c1a] disabled:bg-[#f7f4ee]" />
          </label>
          <label className="flex items-center gap-2 text-sm text-[#6f6b64]">
            <input name="selfApproval" type="checkbox" value="on" defaultChecked={Boolean(data.allow_self_approval)} disabled={session.role !== "admin"} />
            Allow a person to decide their own payment request
          </label>
          {session.role === "admin" ? <button className="h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white">Save settings</button> : <p className="text-sm text-[#8a857c]">Only an admin can change these.</p>}
        </form>
      ) : null}
    </section>
  );
}

function Field({ label, name, defaultValue, disabled, type = "text", autoComplete }: { label: string; name: string; defaultValue: string; disabled: boolean; type?: string; autoComplete?: string }) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <input name={name} type={type} defaultValue={defaultValue} disabled={disabled} autoComplete={autoComplete} className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-[#1c1c1a] disabled:bg-[#f7f4ee]" />
    </label>
  );
}
