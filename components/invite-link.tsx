"use client";

import { useState } from "react";

// The set-password link for an invited person, shown to the admin when this server cannot email
// it (no outgoing mail set up). The admin copies it or sends it on WhatsApp. The link signs the
// person in to set their own password, so it is shown only to admins and only for pending
// invitations.
export function InviteLink({ link, name, emailed = false }: { link: string; name?: string; emailed?: boolean }) {
  const [copied, setCopied] = useState(false);
  const message = `${name ? `Hello ${name}, ` : ""}you have been invited to REGAL 8. Open this link, set a password, and then you can use the app: ${link}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-2 rounded-2xl border border-[#e6e1d8] bg-[#faf8f4] p-3 text-sm">
      <p className="text-[#6f6b64]">
        {emailed
          ? "The invitation was emailed. If it does not arrive in a few minutes (check spam), send this same link on WhatsApp."
          : "No email was sent, so send this link yourself. It opens a page where they choose their password."}
      </p>
      <input
        readOnly
        value={link}
        onFocus={(event) => event.currentTarget.select()}
        aria-label="Invitation link"
        className="h-10 w-full rounded-xl border border-[#e6e1d8] bg-white px-3 text-xs text-[#1c1c1a]"
      />
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={copy} className="h-10 rounded-full bg-[#1c1c1a] px-4 text-sm text-white">
          {copied ? "Copied" : "Copy link"}
        </button>
        <a
          href={`https://wa.me/?text=${encodeURIComponent(message)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex h-10 items-center rounded-full border border-[#e6e1d8] bg-white px-4 text-sm"
        >
          Send on WhatsApp
        </a>
      </div>
      <p className="text-xs text-[#8a857c]">If it says the link has expired, press Resend on the People page for a fresh one.</p>
    </div>
  );
}
