// Synthetic fixtures use dimensions representable in whole millimetres.
type Dimension = [value: number, unit: "m" | "cm" | "mm"];

function millimetres([value, unit]: Dimension) {
  const scaled = value * { m: 1000, cm: 10, mm: 1 }[unit];
  const mm = Math.round(scaled);
  if (
    !Number.isSafeInteger(mm) ||
    mm <= 0 ||
    Math.abs(scaled - mm) > Number.EPSILON * scaled
  ) {
    throw new Error("Expected a positive whole number of millimetres.");
  }
  return mm;
}

export function compare(available: Dimension, required: Dimension) {
  const available_mm = millimetres(available);
  const required_mm = millimetres(required);
  return {
    available_mm,
    required_mm,
    clearance_mm: available_mm - required_mm,
  };
}
