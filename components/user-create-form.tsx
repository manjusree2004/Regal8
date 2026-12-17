"use client";

import { useState } from "react";
import Link from "@/components/intent-link";
import { createManagedUser } from "@/app/actions/foundation";
import { InviteLink } from "@/components/invite-link";
import { SettingsChoice, SettingsField, primaryButton } from "@/components/settings-chrome";
import { useFormError } from "@/lib/use-form-error";

type Choice = { id: string; name: string };

export function UserCreateForm({
  roles,
  departments,
  designations,
}: {
  roles: { value: string; label: string }[];
  departments: Choice[];
  designations: Choice[];
}) {
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState<{ url: string; name: string; emailed: boolean; userId: string | null } | null>(null);

  return (
    <form ref={formRef}
      className="mt-4 grid w-full gap-4 rounded-2xl border border-[#e6e1d8] bg-white p-4 sm:grid-cols-2"
      action={async (formData) => {
        setPending(true);
        setError(null);
        const name = String(formData.get("name") ?? "").trim();
        try {
          const result = await createManagedUser(formData);
          if (result.link) setDone({ url: result.link, name, emailed: result.emailed, userId: result.userId });
          if (result.error) setError(result.error);
          else if (!result.link) setError("The invitation was not created.");
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : "";
          setError(message && !message.includes("digest") ? message : "The request did not finish. Stay on this page and try again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <SettingsField label="Full name" name="name" required autoComplete="off" />
      <SettingsField label="Email" name="email" type="email" required autoComplete="off" />
      <SettingsField label="Employee ID" name="employeeCode" autoComplete="off" hint="Optional. Leave blank until an ID is assigned." />
      <SettingsChoice label="Designation" name="designationId">
        <option value="">None yet</option>
        {designations.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SettingsChoice>
      <SettingsChoice label="Department" name="departmentId">
        <option value="">None yet</option>
        {departments.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SettingsChoice>
      <SettingsField label="Contact number" name="phone" type="tel" autoComplete="off" />
      <SettingsChoice label="Existing account role" name="role" required>
        <option value="">Choose</option>
        {roles.map((role) => <option key={role.value} value={role.value}>{role.label}</option>)}
      </SettingsChoice>
      <p className="text-sm leading-6 text-[#6f6b64] sm:col-span-2">
        The account stays inactive until this person opens the invitation and sets a password. No password is entered here. Project access stays on People.
      </p>
      {error ? <p className="rounded-2xl bg-[#f8ece8] px-4 py-3 text-sm text-[#8a4032] sm:col-span-2">{error}</p> : null}
      {done ? (
        <div className="space-y-3 sm:col-span-2">
          {!error ? <p className="rounded-2xl bg-[#eef4ea] px-4 py-3 text-sm text-[#36502c]">{done.emailed ? `Invitation emailed to ${done.name}.` : `Invitation created for ${done.name}.`}</p> : null}
          <InviteLink link={done.url} name={done.name} emailed={done.emailed} />
          {done.userId ? <Link href={`/settings/users/${done.userId}`} className="inline-block text-sm underline-offset-4 hover:underline">Open profile</Link> : null}
        </div>
      ) : null}
      <div className="sm:col-span-2"><button disabled={pending} className={primaryButton}>{pending ? "Sending invitation..." : "Send invitation"}</button></div>
    </form>
  );
}
