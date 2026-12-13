"use client";

import Link from "@/components/intent-link";

export const primaryButton = "h-11 rounded-full bg-[#1c1c1a] px-5 text-sm text-white transition-opacity disabled:opacity-60";
export const quietButton = "h-11 rounded-full border border-[#e6e1d8] bg-white px-4 text-sm transition-colors hover:border-[#c4a574]";
const control = "mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-[#1c1c1a] disabled:bg-[#f7f4ee]";

export function SettingsCrumb({ items }: { items: { href?: string; label: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-x-1.5 text-sm text-[#6f6b64]">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
          {index > 0 ? <span aria-hidden="true">/</span> : null}
          {item.href ? (
            <Link href={item.href} className="inline-flex items-center gap-1 transition-colors hover:text-[#1c1c1a]">
              {index === 0 ? (
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="text-[#a68456]" aria-hidden="true">
                  <path d="M15 6 9 12l6 6" />
                </svg>
              ) : null}
              {item.label}
            </Link>
          ) : (
            <span className="text-[#1c1c1a]">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

export function SettingsHeading({ title, note }: { title: string; note?: string }) {
  return (
    <div>
      <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">{title}</h1>
      {note ? <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6f6b64]">{note}</p> : null}
    </div>
  );
}

export function SettingsDenied({ message }: { message: string }) {
  return <p className="text-sm text-[#6f6b64]">{message}</p>;
}

export function SettingsBanner({ notice, error }: { notice?: string | null; error?: string }) {
  return (
    <>
      {notice ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#2f7d57]">{notice}</p> : null}
      {error ? <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm text-[#8a4032]">{error}</p> : null}
    </>
  );
}

export function FoundationSetup({ message }: { message?: string }) {
  const detail = message && !/schema cache|could not find|does not exist/i.test(message) ? message : null;
  return (
    <p className="mt-4 rounded-2xl border border-[#e6e1d8] bg-white px-4 py-3 text-sm leading-6 text-[#6f6b64]">
      Open the Supabase SQL editor, paste <span className="font-medium text-[#1c1c1a]">supabase/migrations/0017_foundation_settings.sql</span>, and run it. Existing accounts stay as they are.
      {detail ? <span className="mt-1 block text-[#8a4032]">{detail}</span> : null}
    </p>
  );
}

export function AccountStatus({ active }: { active: boolean }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${active ? "bg-[#e7f6ee] text-[#2f7d57]" : "bg-[#f3f0ea] text-[#6f6b64]"}`}>
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function SettingsField({
  label,
  name,
  defaultValue = "",
  type = "text",
  required = false,
  disabled = false,
  autoComplete,
  hint,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  type?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  hint?: string;
}) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <input name={name} type={type} defaultValue={defaultValue} required={required} disabled={disabled} autoComplete={autoComplete} className={control} />
      {hint ? <span className="mt-1 block text-xs leading-5 text-[#8a857c]">{hint}</span> : null}
    </label>
  );
}

export function SettingsChoice({
  label,
  name,
  defaultValue = "",
  required = false,
  disabled = false,
  children,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  required?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block text-sm text-[#6f6b64]">
      {label}
      <select name={name} defaultValue={defaultValue} required={required} disabled={disabled} className={control}>
        {children}
      </select>
    </label>
  );
}

export function SettingsCheck({ name, label, defaultChecked, disabled = false }: { name: string; label: string; defaultChecked?: boolean; disabled?: boolean }) {
  return (
    <label className="flex items-start gap-2 text-sm leading-5 text-[#6f6b64]">
      <input name={name} type="checkbox" value="on" defaultChecked={defaultChecked} disabled={disabled} className="mt-0.5 h-4 w-4 shrink-0 accent-[#1c1c1a] disabled:opacity-50" />
      {label}
    </label>
  );
}
