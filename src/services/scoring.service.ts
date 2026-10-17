import { SCORING } from '../config/scoring.js';
import * as reportRepository from '../repositories/report.repository.js';
import { AppError } from '../utils/AppError.js';

const SCORE_CATEGORIES = [
  'basic_facilities',
  'sports',
  'learning_resources',
  'safety',
  'inclusion',
] as const;

const CATEGORY_LABELS: Record<(typeof SCORE_CATEGORIES)[number], string> = {
  basic_facilities: 'Basic Facilities',
  sports: 'Sports and Well-being',
  learning_resources: 'Learning Resources',
  safety: 'Safety and Dignity',
  inclusion: 'Inclusion',
};

export type ClaimStatus = 'verified' | 'partially_verified' | 'needs_review' | 'not_enough_data';
export type Confidence = 'high' | 'medium' | 'low' | 'no_score';

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function pretty(category: string): string {
  return category.replace(/_/g, ' ');
}

function confidenceFor(total: number): Confidence {
  if (total >= SCORING.confidence.high) return 'high';
  if (total >= SCORING.confidence.medium) return 'medium';
  if (total >= SCORING.minResponsesForScore) return 'low';
  return 'no_score';
}

function claimStatusFor(supportPercent: number): Exclude<ClaimStatus, 'not_enough_data'> {
  if (supportPercent >= SCORING.verifiedAtOrAbove) return 'verified';
  if (supportPercent >= SCORING.partialAtOrAbove) return 'partially_verified';
  return 'needs_review';
}

// Builds the full report for one school in one feedback term.
// It only ever uses totals and percentages, never an individual person's answers.
export async function buildSchoolReport(schoolId: string, cycle: { id: string; name: string }) {
  const school = await reportRepository.findSchoolInfo(schoolId);
  if (!school) throw new AppError(404, 'School not found');

  const [counts, scoreRates, facilityRates, claims] = await Promise.all([
    reportRepository.countResponses(schoolId, cycle.id),
    reportRepository.positiveRates(schoolId, cycle.id, 'score_category'),
    reportRepository.positiveRates(schoolId, cycle.id, 'facility_category'),
    reportRepository.listClaims(schoolId),
  ]);

  const enoughResponses = counts.total >= SCORING.minResponsesForScore;

  // 1. Category scores
  const scoreRateByKey = new Map(scoreRates.map((r) => [r.category, r] as const));
  const categories = SCORE_CATEGORIES.map((key) => {
    const rate = scoreRateByKey.get(key);
    return {
      key,
      label: CATEGORY_LABELS[key],
      score: enoughResponses && rate ? round1(rate.positive * 100) : null,
    };
  });

  // 2. Claim verification: compare what the school says with what people answered
  const facilityRateByKey = new Map(facilityRates.map((r) => [r.category, r] as const));
  const claimResults = claims
    .filter((c) => c.status === 'available')
    .map((c) => {
      const rate = facilityRateByKey.get(c.category);
      const supportPercent =
        enoughResponses && rate && rate.n >= SCORING.minAnswersForClaim
          ? round1(rate.positive * 100)
          : null;
      const status: ClaimStatus =
        supportPercent === null ? 'not_enough_data' : claimStatusFor(supportPercent);
      return {
        category: c.category,
        claim: c.description,
        status,
        supportPercent,
        answers: rate?.n ?? 0,
      };
    });

  // 3. Claim accuracy: verified = 100, partially verified = 50, needs review = 0
  const judged = claimResults.filter((c) => c.status !== 'not_enough_data');
  const claimAccuracy =
    judged.length === 0
      ? null
      : round1(
          judged.reduce(
            (sum, c) => sum + (c.status === 'verified' ? 100 : c.status === 'partially_verified' ? 50 : 0),
            0,
          ) / judged.length,
        );

  // 4. Overall score with the README weights (rescaled if a part has no data)
  const parts: { score: number; weight: number }[] = [];
  for (const c of categories) {
    if (c.score !== null) parts.push({ score: c.score, weight: SCORING.weights[c.key] });
  }
  if (claimAccuracy !== null) {
    parts.push({ score: claimAccuracy, weight: SCORING.weights.claim_accuracy });
  }
  const totalWeight = parts.reduce((sum, p) => sum + p.weight, 0);
  const overallScore =
    enoughResponses && totalWeight > 0
      ? round1(parts.reduce((sum, p) => sum + p.score * p.weight, 0) / totalWeight)
      : null;

  // 5. Simple, rule-based suggestions
  const suggestions: string[] = [];
  if (!enoughResponses) {
    suggestions.push(
      `Not enough verified responses yet (${counts.total} of ${SCORING.minResponsesForScore} needed). Encourage students and parents to submit feedback.`,
    );
  }
  for (const c of categories) {
    if (c.score !== null && c.score < 60) {
      suggestions.push(`Improve ${c.label}: only ${c.score}% of responses were positive.`);
    }
  }
  for (const claim of claimResults) {
    if (claim.status === 'needs_review') {
      suggestions.push(
        `Your claim for ${pretty(claim.category)} is not supported by feedback (${claim.supportPercent}% positive). Check the facility or update the claim.`,
      );
    } else if (claim.status === 'partially_verified') {
      suggestions.push(
        `Your claim for ${pretty(claim.category)} is only partly supported (${claim.supportPercent}% positive).`,
      );
    }
  }

  return {
    school: { id: school.id, name: school.name, city: school.city, board: school.board_name },
    term: cycle.name,
    responses: {
      total: counts.total,
      fromStudents: counts.students,
      fromParents: counts.parents,
      confidence: confidenceFor(counts.total),
    },
    overallScore,
    categories,
    claimAccuracy,
    claims: claimResults,
    suggestions,
  };
}

export type SchoolReport = Awaited<ReturnType<typeof buildSchoolReport>>;