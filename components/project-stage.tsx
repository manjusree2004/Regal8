"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { deleteProject, moveProjectStage } from "@/app/actions/records";
import { StatusPill } from "@/components/status-mark";
import { statusTone } from "@/lib/status-tone";

const label: Record<string, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  archived: "Archived",
};

const steps = ["planning", "active", "completed"] as const;

const nextStep: Record<string, { status: string; label: string } | undefined> = {
  planning: { status: "active", label: "Move to Active" },
  active: { status: "completed", label: "Move to Completed" },
  on_hold: { status: "active", label: "Resume" },
};

type Ask =
  | { kind: "stage"; status: string; title: string; detail: string }
  | { kind: "delete" };

function stageAsk(from: string, to: string): { title: string; detail: string } {
  if (to === "on_hold") {
    return { title: "Put this project on hold?", detail: `It will leave ${label[from] ?? from} and wait until you resume it.` };
  }
  if (from === "on_hold" && to === "active") {
    return { title: "Resume this project?", detail: "It will move back to Active." };
  }
  if (to === "active") {
    return { title: "Move this project to Active?", detail: "It will leave Planning and become Active." };
  }
  if (to === "completed") {
    return { title: "Move this project to Completed?", detail: "It will leave Active and be marked completed." };
  }
  return { title: "Change this stage?", detail: "Confirm this stage change before it is saved." };
}

export function ProjectStage({
  projectId,
  name,
  code,
  status,
  canChange,
}: {
  projectId: string;
  name: string;
  code: string;
  status: string;
  canChange: boolean;
}) {
  const router = useRouter();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const next = nextStep[status];
  const canHold = status === "planning" || status === "active";
  const reached = status === "completed" ? 2 : status === "active" || status === "on_hold" ? 1 : 0;

  function requestStage(to: string) {
    if (!canChange || pending || to === status) return;
    if (!(to === next?.status || (canHold && to === "on_hold") || (status === "on_hold" && to === "active"))) {
      setError("That stage change is not the next step for this project.");
      return;
    }
    setError(null);
    setAsk({ kind: "stage", status: to, ...stageAsk(status, to) });
  }

  async function confirmAsk() {
    if (!ask) return;
    setPending(true);
    setError(null);
    let result: { error: string | null } | undefined;
    try {
      result = ask.kind === "delete"
        ? await deleteProject(projectForm("delete"))
        : await moveProjectStage(projectId, ask.status);
    } catch (caught) {
      const digest = typeof caught === "object" && caught && "digest" in caught ? String(caught.digest) : "";
      if (digest.startsWith("NEXT_REDIRECT")) throw caught;
      setPending(false);
      setError("That stage was not saved.");
      setAsk(null);
      return;
    }
    setPending(false);
    if (result?.error) {
      setError(result.error);
      setAsk(null);
      return;
    }
    setAsk(null);
    router.refresh();
  }

  function projectForm(kind: "delete" | "stage") {
    const formData = new FormData();
    formData.set("projectId", projectId);
    if (kind === "delete") formData.set("confirm", "delete");
    return formData;
  }

  return (
    <>
    <section className="rounded-2xl bg-[#1c1c1a] px-4 py-3 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[11px] tracking-[0.16em] text-[#9c978e]">STAGE</p>
        <StatusPill status={status} />
      </div>
      <ol className="mt-3 grid grid-cols-3 gap-2">
        {steps.map((step, index) => {
          const current = status === step;
          const done = index < reached && status !== "on_hold";
          return (
            <li key={step}>
              <button
                type="button"
                disabled={!canChange || pending || current}
                onClick={() => requestStage(step)}
                className={`w-full rounded-xl px-2 py-2 text-center text-xs disabled:cursor-default ${
                  current ? statusTone(step).solid : done ? "bg-[#3a3a36] text-white" : "bg-[#2a2926] text-[#9c978e]"
                }`}
              >
                {label[step]}
              </button>
            </li>
          );
        })}
      </ol>
      {!next && !canHold ? (
        <p className="mt-3 text-xs text-[#d9d4cc]">This project is {label[status]?.toLowerCase() ?? status}. There is no further stage.</p>
      ) : null}
      {error ? <p className="mt-2 text-xs text-[#f0c2b8]">{error}</p> : null}
    </section>
    {canChange ? (
      <section className="mt-3 rounded-2xl border border-[#e6e1d8] bg-white px-3 py-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[#6f6b64]">Change stage</p>
          <div className="flex flex-wrap items-center gap-2">
            {next ? (
              <button
                type="button"
                className="h-8 rounded-full bg-[#c4a574] px-3 text-xs font-medium text-[#1c1c1a]"
                onClick={() => requestStage(next.status)}
              >
                {next.label}
              </button>
            ) : null}
            {canHold ? (
              <button
                type="button"
                className="h-8 rounded-full border border-[#d9d3c8] bg-[#f7f4ef] px-3 text-xs text-[#1c1c1a]"
                onClick={() => requestStage("on_hold")}
              >
                Put on hold
              </button>
            ) : null}
            <button
              type="button"
              className="h-8 rounded-full bg-[#b42318] px-3 text-xs text-white"
              onClick={() => setAsk({ kind: "delete" })}
            >
              Delete
            </button>
          </div>
        </div>
      </section>
    ) : null}
    {ask ? (
      <div className="fixed inset-0 z-50 grid place-items-center bg-[#1c1c1a]/40 p-4" role="dialog" aria-modal="true">
        <div className={`w-full max-w-[340px] rounded-2xl border !bg-white p-3 text-[#1c1c1a] shadow-lg ${ask.kind === "delete" ? "border-[#f0c9c4]" : "border-[#e6e1d8]"}`}>
          <p className="text-[11px] tracking-[0.14em] text-[#8a857c]">{ask.kind === "delete" ? "DELETE" : "STAGE"}</p>
          <h2 className="mt-1 text-sm font-medium">{ask.kind === "delete" ? `Delete ${name}?` : ask.title}</h2>
          <p className="mt-1 text-xs leading-5 text-[#6f6b64]">
            {ask.kind === "delete" ? `Only an empty project can be deleted. A project with tasks, attendance, expenses or other records is kept: set it to Completed or Archived instead.` : ask.detail}
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <button type="button" className="h-8 rounded-full border border-[#e6e1d8] px-3 text-xs text-[#1c1c1a]" onClick={() => setAsk(null)} disabled={pending}>
              Cancel
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => void confirmAsk()}
              className={`h-8 rounded-full px-3 text-xs disabled:opacity-60 ${ask.kind === "delete" ? "bg-[#b42318] text-white" : "bg-[#c4a574] text-[#1c1c1a]"}`}
            >
              {pending ? "Saving…" : ask.kind === "delete" ? "Delete" : "Confirm"}
            </button>
          </div>
        </div>
      </div>
    ) : null}
    </>
  );
}
