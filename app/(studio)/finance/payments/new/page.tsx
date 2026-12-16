import Link from "@/components/intent-link";
import { PaymentRequestForm } from "@/components/payment-request-form";
import { loadPayments } from "@/lib/payments";
import { loadStudioList } from "@/lib/studio-options";

export const dynamic = "force-dynamic";

export default async function NewPaymentPage() {
  const [data, categories] = await Promise.all([loadPayments({}), loadStudioList("payment_category")]);
  if (!data.session.signedIn || data.session.role === "client_rep") {
    return <p className="text-sm text-[#6f6b64]">Sign in with an internal account to request a payment.</p>;
  }

  return (
    <section className="max-w-xl">
      <Link href="/finance/payments" className="text-sm text-[#6f6b64] underline-offset-4 hover:underline">All requests</Link>
      <h1 className="mt-3 text-[32px] font-semibold tracking-[-0.03em]">Request payment</h1>
      <p className="mt-2 text-sm leading-6 text-[#6f6b64]">
        The person you choose is notified in the app. They pay outside REGAL 8, then upload a screenshot as evidence.
      </p>
      {data.error ? <p className="mt-4 text-sm text-[#8a4032]">{data.error}</p> : null}
      <PaymentRequestForm projects={data.projects} people={data.people} selfApproval={data.selfApproval} categories={categories.names} />
    </section>
  );
}
