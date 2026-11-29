import * as feedbackRepository from '../repositories/feedback.repository.js';
import * as reportRepository from '../repositories/report.repository.js';
import * as termRepository from '../repositories/term.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildSchoolReport } from './scoring.service.js';
import { getBoardIdForAdmin, getSchoolIdForAdmin } from './scope.service.js';

type Cycle = { id: string; name: string };

async function getActiveCycle(): Promise<Cycle> {
  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');
  return cycle;
}

function diff(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return Math.round((current - previous) * 10) / 10;
}

// The report for this term, plus how it compares with the same school in the previous term.
async function buildWithComparison(schoolId: string, cycle: Cycle, previousCycle: Cycle | null) {
  const report = await buildSchoolReport(schoolId, cycle);
  if (!previousCycle) return { ...report, comparison: null };

  const previous = await buildSchoolReport(schoolId, previousCycle);
  return {
    ...report,
    comparison: {
      previousTerm: previous.term,
      previousOverallScore: previous.overallScore,
      overallChange: diff(report.overallScore, previous.overallScore),
      categories: report.categories.map((c) => {
        const before = previous.categories.find((p) => p.key === c.key);
        return {
          key: c.key,
          label: c.label,
          score: c.score,
          previousScore: before?.score ?? null,
          change: diff(c.score, before?.score ?? null),
        };
      }),
    },
  };
}

type ReportWithComparison = Awaited<ReturnType<typeof buildWithComparison>>;

function summarize(report: ReportWithComparison) {
  return {
    id: report.school.id,
    name: report.school.name,
    city: report.school.city,
    board: report.school.board,
    overallScore: report.overallScore,
    claimAccuracy: report.claimAccuracy,
    confidence: report.responses.confidence,
    responses: report.responses.total,
    change: report.comparison?.overallChange ?? null,
  };
}

type Summary = ReturnType<typeof summarize>;
type RankSort = 'score' | 'improved';

// Highest first. Schools without a value go to the bottom and get no rank.
function ranked(list: Summary[], sort: RankSort) {
  const value = (s: Summary) => (sort === 'improved' ? s.change : s.overallScore);
  return [...list]
    .sort((a, b) => (value(b) ?? -1000) - (value(a) ?? -1000))
    .map((s, i) => ({ rank: value(s) === null ? null : i + 1, ...s }));
}

async function buildAll(ids: string[], cycle: Cycle) {
  const previousCycle = await termRepository.findPreviousCycle(cycle.id);
  return Promise.all(ids.map((id) => buildWithComparison(id, cycle, previousCycle)));
}

// A school admin sees only their own school, and only totals and percentages.
export async function getSchoolReport(adminId: string) {
  const schoolId = await getSchoolIdForAdmin(adminId);
  const cycle = await getActiveCycle();
  const previousCycle = await termRepository.findPreviousCycle(cycle.id);
  return buildWithComparison(schoolId, cycle, previousCycle);
}

export async function getBoardOverview(adminId: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const cycle = await getActiveCycle();
  const ids = await reportRepository.listSchoolIds({ boardId, board: null, city: null });
  const reports = await buildAll(ids, cycle);
  return { term: cycle.name, schools: ranked(reports.map(summarize), 'score') };
}

export async function getBoardSchoolReport(adminId: string, schoolId: string) {
  const boardId = await getBoardIdForAdmin(adminId);
  const belongs = await reportRepository.schoolBelongsToBoard(schoolId, boardId);
  if (!belongs) throw new AppError(404, 'School not found under your board');
  const cycle = await getActiveCycle();
  const previousCycle = await termRepository.findPreviousCycle(cycle.id);
  return buildWithComparison(schoolId, cycle, previousCycle);
}

type RankingFilters = {
  city: string | null;
  boardId: string | null;
  board?: 'CBSE' | 'ICSE' | 'GOVERNMENT' | null;
  sort: RankSort;
};

// Public leaderboard: only schools that have enough responses to have a score.
// With sort=improved it becomes the "Most Improved Schools" list.
export async function getRankings(filters: RankingFilters) {
  const cycle = await getActiveCycle();
  const ids = await reportRepository.listSchoolIds({
    boardId: filters.boardId,
    board: filters.board ?? null,
    city: filters.city,
  });
  const reports = await buildAll(ids, cycle);
  const summaries = reports.map(summarize).filter((s) => s.overallScore !== null);
  const shown = filters.sort === 'improved' ? summaries.filter((s) => s.change !== null) : summaries;
  return { term: cycle.name, sort: filters.sort, schools: ranked(shown, filters.sort) };
}