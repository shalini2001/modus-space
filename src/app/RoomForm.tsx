"use client";

import { useState, useRef, type FormEvent } from "react";
import sample from "@/lib/fixtures/request.json";
import { parseAssessment, type Assessment } from "@/lib/schema";
import Result from "@/components/Result";
import Plan from "@/components/Plan";
import s from "./page.module.css";

export default function RoomForm({ live }: { live: boolean }) {
  const [result, setResult] = useState<{
    value: Assessment;
    sample: boolean;
  }>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const panel = useRef<HTMLElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const draft = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/evaluate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Assessment unavailable.");
      setResult({
        value: parseAssessment(data),
        sample: response.headers.get("X-Assessment-Source") === "fixture",
      });
      requestAnimationFrame(() => panel.current?.focus());
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Assessment unavailable.",
      );
    } finally {
      setPending(false);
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
            ? "Your text will be sent to OpenAI. Include measurements in m, cm or mm and leave out personal details."
            : "Demo mode uses the same sample assessment for every submission."}
        </p>
        <div className={s.grid}>
          <form className={s.card} onSubmit={submit}>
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
            <div className={s.upload}>
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                stroke="currentColor"
                fill="none"
                strokeWidth="1.6"
                aria-hidden
              >
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="9" cy="9" r="2" />
                <path d="m4 19 5-5 3 3 5-6 4 5" />
              </svg>
              Room photo or floor plan <small>Coming soon</small>
            </div>
            {error && (
              <p role="alert">
                {error} Your entries are still here. Please retry.
              </p>
            )}
            <button disabled={pending}>
              {pending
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
            {result ? <Result {...result} /> : <Plan />}
          </section>
        </div>
      </main>
    </div>
  );
}
