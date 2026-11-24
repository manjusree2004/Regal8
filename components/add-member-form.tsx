"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addMember } from "@/app/actions/members";

export function AddMemberForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      className="mt-5 space-y-4 rounded-[22px] border border-[#e6e1d8] bg-white p-5"
      action={async (formData) => {
        setPending(true);
        setError(null);
        try {
          const result = await addMember(formData);
          if (!result || result.error) {
            setError(result?.error ?? "The invitation was not sent.");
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
      <button disabled={pending} className="h-14 w-full rounded-full bg-[#1c1c1a] px-4 text-sm font-medium text-white disabled:opacity-60">
        {pending ? "Sending invitation..." : "Send invitation"}
      </button>
      <p className="text-sm leading-6 text-[#6f6b64]">
        Type the name and the email. Send invitation emails that address. The link opens in Chrome, Safari, Brave, or any other browser. On a phone, join the same Wi-Fi as this computer, then open the newest email. They set a new password, confirm it, and then use the application. No password is entered here.
      </p>
    </form>
  );
}
