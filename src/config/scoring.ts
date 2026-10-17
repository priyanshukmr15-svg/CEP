// Every number that controls scoring lives here, so it is easy to explain and to change.
export const SCORING = {
  // The README asks for 30+ verified responses before a score is shown.
  // Lowered to 5 so a small demo still produces scores. Raise it for real use.
  minResponsesForScore: 5,

  // A claim needs at least this many answers before we judge it.
  minAnswersForClaim: 3,

  // Share of positive answers needed to verify a school's claim (in percent).
  verifiedAtOrAbove: 60,
  partialAtOrAbove: 30,

  // Confidence label by number of verified responses.
  confidence: { high: 100, medium: 30 },

  // Overall score weights, from the README.
  weights: {
    basic_facilities: 0.25,
    sports: 0.2,
    learning_resources: 0.15,
    safety: 0.2,
    inclusion: 0.1,
    claim_accuracy: 0.1,
  },
} as const;