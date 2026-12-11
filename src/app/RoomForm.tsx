"use client";

import { useState, useRef, type FormEvent } from "react";
import { maxFileBytes, uploadFields } from "@/lib/uploads";
import sample from "@/lib/fixtures/request.json";
import { parseAssessment, type Assessment } from "@/lib/schema";
import type { Answer } from "@/lib/checklist";
import Result from "@/components/Result";
import Plan from "@/components/Plan";
import s from "./page.module.css";

function Upload({ name, label }: { name: string; label: string }) {
  const field = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState(false);
  return (
    <div className={s.upload}>
      <label>
        {label} <small>Optional</small>
        <input
          ref={field}
          name={name}
          type="file"
          accept="image/jpeg,image/png"
          aria-describedby="upload-help"
          onChange={(event) => setSelected(Boolean(event.target.files?.length))}
        />
      </label>
      {selected && (
        <button
          type="button"
          aria-label={`Remove ${label.toLowerCase()}`}
          onClick={() => {
            if (field.current) field.current.value = "";
            setSelected(false);
            field.current?.focus();
          }}
        >
          Remove
        </button>
      )}
    </div>
  );
}

export default function RoomForm({ live }: { live: boolean }) {
  const [result, setResult] = useState<{
    value: Assessment;
    sample: boolean;
    original: FormData;
    answers: Answer[];
    turn: number;
    previousStatus?: Assessment["verdict"]["status"];
  }>();
  const [pending, setPending] = useState<"initial" | "update" | null>(null);
  const [updateError, setUpdateError] = useState("");
  const [error, setError] = useState("");
  const panel = useRef<HTMLElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const draft = new FormData(event.currentTarget);
    for (const name of Object.keys(uploadFields)) {
      const file = draft.get(name);
      if (!(file instanceof File)) continue;
      if (!file.name && !file.size) draft.delete(name);
      if (file.size > maxFileBytes) {
        setError("Choose images up to 5 MiB each.");
        return;
      }
    }
    await evaluate(draft, []);
  }

  async function evaluate(
    draft: FormData,
    answers: Answer[],
    previous?: typeof result,
  ) {
    const body = new FormData();
    if (previous) {
      if (
        !answers.length ||
        answers.every((a) =>
          previous.answers.some((b) => b.id === a.id && b.value === a.value),
        )
      ) {
        setUpdateError("Add or correct at least one answer.");
        return;
      }
      const originalInputs: Record<string, string> = {};
      for (const [name, value] of draft) {
        if (typeof value === "string") originalInputs[name] = value;
        else body.append(name, value);
      }
      body.set(
        "evaluation",
        JSON.stringify({
          originalInputs,
          previousAssessment: previous.value,
          userAnswers: answers,
          turn: previous.turn + 1,
        }),
      );
    }
    setPending(previous ? "update" : "initial");
    setUpdateError("");
    setError("");
    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        body: previous ? body : draft,
      });
      const data = await response.json().catch(() => null);
      if (!response.ok)
        throw new Error(data?.error || "Assessment unavailable.");
      let value: Assessment;
      try {
        value = parseAssessment(data);
      } catch {
        throw new Error("Could not verify the assessment.");
      }
      const sample = response.headers.get("X-Assessment-Source") === "fixture";
      if (previous && sample !== previous.sample)
        throw new Error("Assessment mode changed.");
      setResult({
        value,
        sample,
        original: draft,
        answers,
        turn: (previous?.turn ?? 0) + 1,
        previousStatus: previous?.value.verdict.status,
      });
      requestAnimationFrame(() => panel.current?.focus());
    } catch (cause) {
      const message =
        cause instanceof Error ? cause.message : "Assessment unavailable.";
      if (previous) setUpdateError(message);
      else setError(message);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className={s.shell}>
      <header className={s.header}>
        <div>
          <svg
            width="34"
            height="34"
            viewBox="0 0 34 34"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            aria-hidden
          >
            <path d="M3 25V9l14-7 14 7v16l-14 7-14-7Zm0-16 14 7 14-7M17 16v16M10 28V13m14 15V13" />
          </svg>
          Modus Space{" "}
          <span className={s.badge}>
            {live ? "AI assessment" : "Demo mode"}
          </span>
        </div>
      </header>
      <main className={s.main}>
        <h1>Room fit check</h1>
        <p className={s.intro}>
          {live
            ? "Your text and attached images will be sent to OpenAI. Include measurements in m, cm or mm and leave out personal details."
            : "Demo mode uses a sample sectional or the cabinet example in the README. Answer the checklist to update the fit check."}
        </p>
        <div className={s.grid}>
          <form
            className={s.card}
            onSubmit={submit}
            method="post"
            action="/api/evaluate"
            encType="multipart/form-data"
          >
            <h2>Room details</h2>
            <label>
              What would you like to check?
              <textarea
                name="goal"
                rows={2}
                defaultValue={sample.goal}
                required
                maxLength={2000}
              />
            </label>
            <label>
              Room dimensions <small>Optional</small>
              <input
                name="dimensions"
                defaultValue={sample.dimensions}
                placeholder="Include units, e.g. 4 m × 3 m"
                maxLength={2000}
              />
            </label>
            <label>
              Product specs or notes <small>Optional</small>
              <textarea
                name="notes"
                rows={3}
                defaultValue={sample.notes}
                maxLength={2000}
              />
            </label>
            <p id="upload-help" className={s.help}>
              JPEG or PNG, up to 5 MiB and 20 megapixels each. Remove
              identifying details. Enter measurements above to confirm scale.
            </p>
            {Object.entries(uploadFields).map(([name, label]) => (
              <Upload key={name} name={name} label={label} />
            ))}
            {error && (
              <p role="alert">
                {error} Your entries are still here. Please retry.
              </p>
            )}
            <button disabled={!!pending}>
              {pending === "initial"
                ? "Checking…"
                : error
                  ? "Retry"
                  : live
                    ? "Check fit"
                    : "View sample assessment"}{" "}
              <span>→</span>
            </button>
          </form>
          <section
            className={s.card}
            ref={panel}
            tabIndex={-1}
            aria-label="Room fit assessment"
          >
            {result ? (
              <Result
                {...result}
                pending={pending}
                error={updateError}
                onUpdate={(answers) =>
                  evaluate(result.original, answers, result)
                }
              />
            ) : (
              <Plan />
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
