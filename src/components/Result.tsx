import type { Assessment } from "@/lib/schema";
import s from "../app/page.module.css";

const labels = {
  feasible: "Feasible",
  not_feasible: "Not feasible",
  needs_information: "More information needed",
};

export default function Result({
  value,
  sample,
}: {
  value: Assessment;
  sample: boolean;
}) {
  const {
    verdict,
    spatial_analysis,
    risks_and_constraints,
    missing_information,
    recommendations,
  } = value;
  return (
    <div className={s.result}>
      <small>
        {sample ? "Sample assessment · Living room" : "AI assessment"}
      </small>
      <h2>{labels[verdict.status]}</h2>
      <p>{verdict.summary}</p>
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
      <ol>
        {missing_information.map((item) => (
          <li key={item.id}>{item.question}</li>
        ))}
      </ol>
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
