import * as feedbackRepository from '../repositories/feedback.repository.js';
import * as profileRepository from '../repositories/profile.repository.js';
import { AppError } from '../utils/AppError.js';
import { buildSchoolReport } from './scoring.service.js';

// What anyone can see about a school: scores, public claims with their
// verification status, and evidence files. No suggestions, no private data.
// Schools that are not approved yet do not have a public profile.
export async function getPublicProfile(schoolId: string) {
  if (!(await profileRepository.isApproved(schoolId))) {
    throw new AppError(404, 'School not found');
  }

  const cycle = await feedbackRepository.findActiveCycle();
  if (!cycle) throw new AppError(404, 'There is no active feedback term right now');

  const [report, facilities, evidence, evidenceFiles] = await Promise.all([
    buildSchoolReport(schoolId, cycle),
    profileRepository.listPublicFacilities(schoolId),
    profileRepository.listPublicEvidence(schoolId),
    profileRepository.listPublicEvidenceFiles(schoolId),
  ]);

  const claimByCategory = new Map(report.claims.map((c) => [c.category, c] as const));

  return {
    school: report.school,
    term: report.term,
    overallScore: report.overallScore,
    confidence: report.responses.confidence,
    responses: report.responses.total,
    categories: report.categories,
    claimAccuracy: report.claimAccuracy,
    facilities: facilities.map((f) => {
      const claim = f.category === null ? undefined : claimByCategory.get(f.category);
      return {
        id: f.id,
        category: f.category,
        name: f.custom_name ?? f.category,
        isCustom: f.custom_name !== null,
        status: f.status,
        description: f.description,
        verification: claim?.status ?? null,
        supportPercent: claim?.supportPercent ?? null,
        evidence: evidence
          .filter((e) => e.facility_id === f.id)
          .map((e) => ({ type: e.file_type, url: e.url, name: e.original_name })),
        evidenceFiles: evidenceFiles
          .filter((e) => e.claim_id === f.id)
          .map((e) => ({
            id: e.id,
            name: e.original_name,
            mimeType: e.mime_type,
            sizeBytes: e.size_bytes,
          })),
      };
    }),
  };
}
