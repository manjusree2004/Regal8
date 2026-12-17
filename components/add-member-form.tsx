"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addMember } from "@/app/actions/members";
import { InviteLink } from "@/components/invite-link";
import { useFormError } from "@/lib/use-form-error";

export function AddMemberForm() {
  const router = useRouter();
  const [error, setError, formRef] = useFormError();
  const [pending, setPending] = useState(false);
  const [link, setLink] = useState<{ url: string; name: string; emailed: boolean } | null>(null);

  return (
    <form ref={formRef}
      className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        setError(null);
        setLink(null);
        const name = String(formData.get("name") ?? "").trim();
        try {
          const result = await addMember(formData);
          // No email could be sent: keep the admin here with the link to share.
          if (result && "link" in result && result.link) setLink({ url: result.link, name, emailed: "emailed" in result && Boolean(result.emailed) });
          if (!result || result.error) {
            setError(result?.error ?? "The invitation was not sent.");
            return;
          }
          if ("link" in result && result.link) {
            router.refresh();
            return;
          }
          router.push("/people?notice=invited");
          router.refresh();
        } catch (caught) {
          const message = caught instanceof Error ? caught.message : "";
          setError(message && !message.includes("digest") ? message : "The request did not finish. Stay on this page and press Send invitation again.");
        } finally {
          setPending(false);
        }
      }}
    >
      <label className="block text-sm text-[#6f6b64]">
        Full name
        <input name="name" required className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Email
        <input name="email" type="email" required autoComplete="off" placeholder="name@gmail.com" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] px-3 text-base text-[#1c1c1a]" />
      </label>
      <label className="block text-sm text-[#6f6b64]">
        Role
        <select name="role" defaultValue="employee" className="mt-2 h-12 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-base text-[#1c1c1a]">
          <option value="admin">Owner / Admin</option>
          <option value="supervisor">Supervisor</option>
          <option value="employee">Employee</option>
          <option value="client_rep">Client representative</option>
        </select>
      </label>
      {error ? <p className="rounded-2xl bg-[#f8ece8] px-4 py-3 text-sm text-[#8a4032]">{error}</p> : null}
      {link ? (
        <div className="space-y-2">
          {!error ? <p className="rounded-2xl bg-[#eef4ea] px-4 py-3 text-sm text-[#36502c]">{link.emailed ? `Invitation emailed to ${link.name}.` : `Invitation created for ${link.name}.`}</p> : null}
          <InviteLink link={link.url} name={link.name} emailed={link.emailed} />
        </div>
      ) : null}
      <button disabled={pending} className="h-14 w-full rounded-full bg-[#1c1c1a] px-4 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Sending invitation..." : "Send invitation"}
      </button>
      <p className="text-sm leading-6 text-[#6f6b64]">
        Type the name and the email. Send invitation emails that address. On an iPhone they open the link in Safari, set a password, and can then add REGAL 8 to the home screen. No password is entered here.
      </p>
    </form>
  );
}
