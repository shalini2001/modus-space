import type { Answer, Question } from "@/lib/checklist";
import type { Assessment } from "@/lib/schema";
import s from "../app/page.module.css";

const labels = {
  feasible: "Feasible",
  not_feasible: "Not feasible",
  needs_information: "More information needed",
};

function Field({ item, initial = "" }: { item: Question; initial?: string }) {
  const props = {
    name: "answer:" + item.id,
    defaultValue: initial,
    required: !!initial,
  };
  return (
    <label>
      {item.question}
      {item.answer_type === "measurement" ? (
        <input {...props} placeholder="e.g. 125 cm" maxLength={100} />
      ) : item.id === "sofa.chaise" ? (
        <select {...props}>
          <option value="">Choose a side</option>
          <option>Left</option>
          <option>Right</option>
        </select>
      ) : (
        <textarea
          {...props}
          rows={2}
          maxLength={2000}
          placeholder="Add details"
        />
      )}
    </label>
  );
}

export default function Result({
  value,
  sample,
  answers,
  turn,
  previousStatus,
  pending,
  error,
  onUpdate,
}: {
  value: Assessment;
  sample: boolean;
  answers: Answer[];
  turn: number;
  previousStatus?: Assessment["verdict"]["status"];
  pending: "initial" | "update" | null;
  error: string;
  onUpdate: (answers: Answer[]) => void;
}) {
  const {
    verdict,
    spatial_analysis,
    risks_and_constraints,
    missing_information,
    recommendations,
  } = value;
  const resolved = answers.filter(
    (a) => !missing_information.some((q) => q.id === a.id),
  );
  return (
    <div className={s.result}>
      <small>
        Turn {turn} · {sample ? "Sample assessment" : "AI assessment"}
      </small>
      <h2>{labels[verdict.status]}</h2>
      <p className={previousStatus ? s.change : undefined}>
        {previousStatus && (
          <strong>
            What changed
            {previousStatus !== verdict.status &&
              " · Previously " + labels[previousStatus]}
            <br />
          </strong>
        )}
        {verdict.summary}
      </p>
      {verdict.requires_pro_inspection && (
        <strong>Arrange a professional inspection before proceeding.</strong>
      )}
      <h3>Spatial analysis</h3>
      {!spatial_analysis.length && <p>No confirmed comparison yet.</p>}
      {spatial_analysis.map((row, i) => (
        <div key={i}>
          <b>
            {row.axis} ·{" "}
            {row.clearance_mm === 0
              ? "Exact fit, no margin"
              : row.clearance_mm + " mm clearance"}
          </b>
          <div>
            {row.available_mm} mm available · {row.required_mm} mm required
          </div>
          <small>Sources — {row.source_ids.join(", ")}</small>
        </div>
      ))}
      <h3>Risks and constraints</h3>
      <ul>
        {risks_and_constraints.map((risk, i) => (
          <li key={i}>{risk}</li>
        ))}
      </ul>
      <h3>Missing information</h3>
      <form
        key={turn}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          const form = new FormData(event.currentTarget);
          const next = [...resolved, ...missing_information]
            .map((item) => ({
              ...item,
              value: String(form.get("answer:" + item.id) ?? "").trim(),
            }))
            .filter((a) => a.value);
          onUpdate(next);
        }}
      >
        <fieldset disabled={!!pending}>
          {missing_information.length ? (
            <p className={s.help}>
              Answer any item. Include m, cm or mm for measurements.
            </p>
          ) : (
            <p>No open questions.</p>
          )}
          {missing_information.map((item) => (
            <Field
              key={item.id}
              item={item}
              initial={answers.find((a) => a.id === item.id)?.value}
            />
          ))}
          {!!resolved.length && (
            <details>
              <summary>Review or correct answers ({resolved.length})</summary>
              {resolved.map((item) => (
                <Field key={item.id} item={item} initial={item.value} />
              ))}
            </details>
          )}
          {error && (
            <p role="alert">
              {error} Turn {turn} and your entries are unchanged. Please retry.
            </p>
          )}
          {(!!missing_information.length || !!resolved.length) && (
            <button disabled={!!pending}>
              {pending === "update" ? "Re-evaluating…" : "Re-evaluate"}
            </button>
          )}
        </fieldset>
      </form>
      <h3>Recommendations</h3>
      <ul>
        {recommendations.map((tip, i) => (
          <li key={i}>{tip}</li>
        ))}
      </ul>
      <small>This assessment does not provide professional approval.</small>
    </div>
  );
}
