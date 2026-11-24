import * as reportRepo from '../repositories/report.repository.js';
import * as scoreDropRepo from '../repositories/score-drop.repository.js';
import { buildSchoolReport } from './scoring.service.js';
import { getBoardIdForAdmin } from './scope.service.js';

export const MIN_RESPONSES = 5;
export const OVERALL_DROP_POINTS = 5;
export const CATEGORY_DROP_POINTS = 10;

export const SCORE_DROP_MIN_RESPONSES = MIN_RESPONSES;
export const SCORE_DROP_OVERALL_THRESHOLD = OVERALL_DROP_POINTS;
export const SCORE_DROP_CATEGORY_THRESHOLD = CATEGORY_DROP_POINTS;

function diff(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null) return null;
  return Math.round((current - previous) * 10) / 10;
}

export type ScoreDropItem = {
  schoolId: string;
  schoolName: string;
  currentTerm: string;
  previousTerm: string;
  cycleId: string;
  overall: {
    current: number | null;
    previous: number | null;
    change: number | null;
  };
  categories: {
    key: string;
    label: string;
    current: number | null;
    previous: number | null;
    change: number | null;
  }[];
  responsesCurrent: number;
  responsesPrevious: number;
  openQuestionId: string | null;
};

export async function getScoreDrops(adminId: string): Promise<ScoreDropItem[]> {
  const boardId = await getBoardIdForAdmin(adminId);
  const terms = await scoreDropRepo.findLatestClosedTerms();
  if (terms.length < 2) return [];

  const currentTerm = terms[0];
  const previousTerm = terms[1];
  if (!currentTerm || !previousTerm) return [];

  const schoolIds = await reportRepo.listSchoolIds({ boardId, city: null });
  const drops: ScoreDropItem[] = [];

  for (const schoolId of schoolIds) {
    const [currentReport, previousReport] = await Promise.all([
      buildSchoolReport(schoolId, currentTerm),
      buildSchoolReport(schoolId, previousTerm),
    ]);

    const responsesCurrent = currentReport.responses.total;
    const responsesPrevious = previousReport.responses.total;

    if (
      responsesCurrent < MIN_RESPONSES ||
      responsesPrevious < MIN_RESPONSES
    ) {
      continue;
    }

    const currentOverall = currentReport.overallScore;
    const previousOverall = previousReport.overallScore;
    const overallChange = diff(currentOverall, previousOverall);
    const overallFell =
      currentOverall !== null &&
      previousOverall !== null &&
      previousOverall - currentOverall >= OVERALL_DROP_POINTS;

    const fallenCategories: ScoreDropItem['categories'] = [];
    let anyCategoryFellByThreshold = false;

    for (const c of currentReport.categories) {
      const prev = previousReport.categories.find((p) => p.key === c.key);
      const prevScore = prev?.score ?? null;
      const currScore = c.score;

      if (prevScore !== null && currScore !== null && currScore < prevScore) {
        fallenCategories.push({
          key: c.key,
          label: c.label,
          current: currScore,
          previous: prevScore,
          change: diff(currScore, prevScore),
        });
        if (prevScore - currScore >= CATEGORY_DROP_POINTS) {
          anyCategoryFellByThreshold = true;
        }
      }
    }

    if (overallFell || anyCategoryFellByThreshold) {
      const openQuestionId = await scoreDropRepo.findOpenQuestionId(schoolId, currentTerm.id);
      drops.push({
        schoolId,
        schoolName: currentReport.school.name,
        currentTerm: currentTerm.name,
        previousTerm: previousTerm.name,
        cycleId: currentTerm.id,
        overall: {
          current: currentOverall,
          previous: previousOverall,
          change: overallChange,
        },
        categories: fallenCategories,
        responsesCurrent,
        responsesPrevious,
        openQuestionId,
      });
    }
  }

  return drops;
}
