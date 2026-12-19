// The numerical scale belongs to the application. A model can challenge
// one supported component, never create evidence or award extra points.
export const judgeRules = {
  M1: { channel: "design", required: true },
  M2: { channel: "validation", required: true },
  M3: { channel: "layout", required: false },
  M4: { channel: "writing", required: true },
  M5: { channel: "alignment", required: false },
  M6: { channel: "ownership", required: true },
} as const;
export function requiredReview(id: string) {
  return (
    Object.hasOwn(judgeRules, id) &&
    judgeRules[id as keyof typeof judgeRules].required
  );
}
