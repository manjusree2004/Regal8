import { permitOverall, permitStages, permitTitle } from "@/lib/permit-process";

// One table on tablets and computers; on phones each step stacks so nothing scrolls sideways.
const columns = "md:grid-cols-[2.5rem_minmax(0,1fr)_13rem_7rem_14rem]";

export function PermitProcess() {
  return (
    <article className="rounded-[22px] border border-[#e6e1d8] bg-white p-5">
      <h2 className="text-lg font-semibold">{permitTitle}</h2>
      <p className="mt-1 text-sm text-[#6f6b64]">To track these steps for one project, open the project and press Permits.</p>
      <dl className="mt-4 grid grid-cols-2 gap-3 md:max-w-lg">
        {permitOverall.map((item) => (
          <div key={item.label} className="rounded-2xl bg-[#fbf9f6] px-4 py-3">
            <dt className="text-xs text-[#8a857c]">{item.label}</dt>
            <dd className="mt-1 text-lg font-semibold">{item.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-5 space-y-4">
        {permitStages.map((stage) => (
          <section key={stage.name} className="overflow-hidden rounded-2xl border border-[#e6e1d8]">
            <h3 className="bg-[#f3e6cf] px-4 py-3 text-sm font-semibold text-[#6b4a22]">{stage.name}</h3>
            <div aria-hidden="true" className={`hidden gap-4 border-b border-[#f0ece6] bg-[#fbf9f6] px-4 py-2 text-xs text-[#8a857c] md:grid ${columns}`}>
              <span>No</span><span>Procedure</span><span>Authority</span><span>Timeline</span><span>Fees</span>
            </div>
            <ol>
              {stage.steps.map((step) => (
                <li key={step.no} className={`grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-[#f0ece6] px-4 py-3 text-sm first:border-t-0 md:items-center md:gap-4 ${columns}`}>
                  <span className="text-[#8a857c]">{step.no}</span>
                  <span className="font-medium">{step.procedure}</span>
                  <span className="col-start-2 text-[#6f6b64] md:col-start-auto">{step.authority}</span>
                  <span className="col-start-2 md:col-start-auto"><span className="text-[#8a857c] md:hidden">Timeline: </span>{step.timeline}</span>
                  <span className={`col-start-2 md:col-start-auto ${step.fees.length === 0 ? "hidden md:block" : ""}`}>
                    {step.fees.length === 0
                      ? <span className="text-[#8a857c]">—</span>
                      : step.fees.map((fee) => <span key={fee} className="block"><span className="text-[#8a857c] md:hidden">Fee: </span>{fee}</span>)}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </article>
  );
}
