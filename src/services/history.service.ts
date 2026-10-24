import * as historyRepository from '../repositories/history.repository.js';
import * as feedbackRepository from '../repositories/feedback.repository.js';
import { pool } from '../config/db.js';
import type { HistoryRow } from '../repositories/history.repository.js';
import { AppError } from '../utils/AppError.js';
import type { UserRole } from '../repositories/user.repository.js';
import { SCORING } from '../config/scoring.js';

type User = { id: string; role: UserRole };

const SCORE_CATEGORIES = [
  { key: 'basic_facilities', label: 'Basic Facilities' },
  { key: 'sports',           label: 'Sports and Well-being' },
  { key: 'learning_resources', label: 'Learning Resources' },
  { key: 'safety',           label: 'Safety and Dignity' },
  { key: 'inclusion',        label: 'Inclusion' },
] as const;

function toItem(r: HistoryRow) {
  return {
    id: r.id,
    term: r.term_name,
    academicYear: r.academic_year,
    school: r.school_name,
    child: r.child_name,
    submittedAt: r.submitted_at,
  };
}

export async function listHistory(userId: string) {
  const rows = await historyRepository.listForUser(userId);
  return rows.map(toItem);
}

export async function getSubmission(userId: string, submissionId: string) {
  const header = await historyRepository.findOwn(userId, submissionId);
  if (!header) throw new AppError(404, 'Submission not found');

  const answers = await historyRepository.listAnswers(submissionId);
  return {
    ...toItem(header),
    answers: answers.map((a) => ({
      questionId:              a.question_id,
      category:                a.category,
      question:                a.question_text,
      answer: a.is_not_applicable
        ? null
        : a.answer_type === 'yes_no'
          ? a.answer_bool
          : a.answer_type === 'rating'
            ? a.answer_number
            : a.answer_text,
      notApplicable:           a.is_not_applicable,
      commentStatus:           a.answer_type === 'text' ? a.moderation_status : null,
      commentRejectionReason:  a.answer_type === 'text' ? (a.comment_rejection_reason ?? null) : null,
      photoCount:              a.photo_count,
      followUpOf:              a.parent_question_id ?? null,
    })),
  };
}

// Feature 4: compare the user's two most recent terms.
export async function compareTerms(user: User, childId: string | undefined) {
  // Parents must own the child.
  if (user.role === 'parent' && childId) {
    const r = await pool.query(
      'SELECT 1 FROM children WHERE id = $1 AND parent_id = $2',
      [childId, user.id],
    );
    if ((r.rowCount ?? 0) === 0) throw new AppError(403, 'Child not found or does not belong to you');
  }
  if (user.role === 'student' && childId) {
    throw new AppError(400, 'Students must not send a childId');
  }

  const subs = await historyRepository.findLastTwoSubmissions(
    user.id,
    childId ?? null,
  );

  if (subs.length === 0) {
    return {
      currentTerm: null,
      previousTerm: null,
      overall: null,
      categories: SCORE_CATEGORIES.map((c) => ({
        key: c.key, label: c.label,
        current: null, previous: null, change: null,
      })),
    };
  }

  const [current, previous] = subs;
  if (!current) throw new AppError(500, 'Unexpected empty subs');

  function round1(n: number) { return Math.round(n * 10) / 10; }

  // Compute per-category score for one submission from the user's own answers (NOT the school aggregate).
  async function scoreSubmission(subId: string): Promise<Map<string, number | null>> {
    const answers = await historyRepository.listScoringAnswers(subId);
    const byCategory = new Map<string, { sum: number; n: number }>();
    for (const a of answers) {
      if (!a.score_category) continue;
      const positive =
        a.answer_type === 'yes_no'
          ? (a.answer_bool ? 1.0 : 0.0)
          : ((a.answer_number ?? 1) - 1) / 4.0;
      const existing = byCategory.get(a.score_category);
      if (existing) {
        existing.sum += positive;
        existing.n   += 1;
      } else {
        byCategory.set(a.score_category, { sum: positive, n: 1 });
      }
    }
    const result = new Map<string, number | null>();
    for (const cat of SCORE_CATEGORIES) {
      const d = byCategory.get(cat.key);
      result.set(cat.key, d && d.n > 0 ? round1((d.sum / d.n) * 100) : null);
    }
    return result;
  }

  const currentScores  = await scoreSubmission(current.submission_id);
  const previousScores = previous ? await scoreSubmission(previous.submission_id) : null;

  function diff(a: number | null, b: number | null): number | null {
    return a !== null && b !== null ? round1(a - b) : null;
  }

  const categories = SCORE_CATEGORIES.map((c) => {
    const cur = currentScores.get(c.key) ?? null;
    const prev = previousScores?.get(c.key) ?? null;
    return { key: c.key, label: c.label, current: cur, previous: prev, change: diff(cur, prev) };
  });

  // Overall: weighted average matching scoring.service.ts logic.
  function weightedOverall(scores: Map<string, number | null>): number | null {
    const parts: { score: number; weight: number }[] = [];
    for (const [key, score] of scores) {
      const w = SCORING.weights[key as keyof typeof SCORING.weights];
      if (score !== null && w !== undefined) parts.push({ score, weight: w });
    }
    if (parts.length === 0) return null;
    const totalW = parts.reduce((s, p) => s + p.weight, 0);
    return round1(parts.reduce((s, p) => s + p.score * p.weight, 0) / totalW);
  }

  const curOverall  = weightedOverall(currentScores);
  const prevOverall = previousScores ? weightedOverall(previousScores) : null;

  return {
    currentTerm:  current.cycle_name,
    previousTerm: previous?.cycle_name ?? null,
    overall: {
      current:  curOverall,
      previous: prevOverall,
      change:   diff(curOverall, prevOverall),
    },
    categories,
  };
}
