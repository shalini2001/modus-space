type Dimension = [value: number, unit: "m" | "cm" | "mm"];

export function millimetres([value, unit]: Dimension) {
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

export function answerMillimetres(value: string) {
  const match = /^(\d+(?:\.\d+)?)\s*(mm|cm|m)$/.exec(
    value.trim().toLowerCase(),
  );
  if (!match) throw new Error("Missing measurement or unit");
  return millimetres([Number(match[1]), match[2] as Dimension[1]]);
}
