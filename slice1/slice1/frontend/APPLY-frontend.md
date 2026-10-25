# Slice 1: frontend (copy these into your frontend project)

NEW files (copy as they are):
- src/components/IssueParts.tsx
- src/pages/school/SchoolIssuesPage.tsx

REPLACE these files completely:
- src/pages/member/MemberSafetyPage.tsx
- src/pages/board/BoardSafetyPage.tsx

SMALL EDITS (6). Do them in this order. Then run:  npm run build   (should pass)

----------------------------------------------------------------------
1) src/types/api.ts   REPLACE the block from `export type SafetyStatus` to the end of `export type SafetyReport = {...};` with:
----------------------------------------------------------------------
export type SafetyStatus =
  | 'open' | 'in_review' | 'proof_submitted' | 'reopened' | 'resolved' | 'dismissed';
export type SafetyCategory = 'safety' | 'bullying' | 'facility' | 'other';

export type ProofFile = { id: string; name: string; mimeType: string };
export type ProofInfo = { note: string; submittedAt: string; files: ProofFile[] };
export type TimelineEvent = {
  type: string;
  actorRole: 'student' | 'parent' | 'school_admin' | 'board_admin';
  note: string | null;
  createdAt: string;
};

export type SafetyReport = {
  id: string;
  school: string;
  category: string;
  description: string;
  status: SafetyStatus;
  createdAt: string;
  overdue: boolean;
  routedTo?: 'school' | 'board';
  dueAt?: string;
  proof?: ProofInfo | null;
};
export type SafetyReportDetail = SafetyReport & { timeline: TimelineEvent[] };

----------------------------------------------------------------------
2) src/api/client.ts
----------------------------------------------------------------------
a) change the import line at the top to:
      import { mockFetch, mockProofBlob } from './mock';
b) add this function at the END of the file:

// Proof files are private: fetch them with the login token, then show them from a blob.
export async function fetchProofBlob(attachmentId: string): Promise<Blob> {
  if (USE_MOCK) return mockProofBlob(attachmentId);
  const token = getToken();
  const res = await fetch(`${BASE}/safety-reports/attachments/${attachmentId}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new ApiError(res.status, 'Could not open this file');
  return res.blob();
}

----------------------------------------------------------------------
3) src/api/index.ts
----------------------------------------------------------------------
a) in the big `import type { ... } from '../types/api'` list add:  SafetyReportDetail
b) in `memberApi`, REPLACE the `sendReport` function with this one and ADD the two new ones under it:

  sendReport:        (category: SafetyCategory, description: string, childId?: string) =>
    post<{ report: { id: string; status: string; routedTo: 'school' | 'board' } }>(
      '/safety-reports', { category, description, childId }),
  reportDetail:      (id: string) => get<{ report: SafetyReportDetail }>(`/safety-reports/mine/${id}`),
  confirmReport:     (id: string, fixed: boolean, note?: string) =>
    post<{ id: string; status: string }>(`/safety-reports/mine/${id}/confirm`, { fixed, note }),

c) in `schoolApi` ADD these four functions (for example under `approvedComments`):

  issues:          (status: SafetyStatus) => get<{ reports: SafetyReport[] }>(`/safety-reports/school?status=${status}`),
  issueDetail:     (id: string) => get<{ report: SafetyReportDetail }>(`/safety-reports/school/${id}`),
  acknowledgeIssue:(id: string, note?: string) =>
    post<{ id: string; status: string }>(`/safety-reports/school/${id}/acknowledge`, { note }),
  resolveIssue:    (id: string, note: string, files: File[]) => {
    const body = new FormData();
    body.append('note', note);
    files.forEach((f) => body.append('proof', f));
    return api<{ id: string; status: string }>(`/safety-reports/school/${id}/resolve`, { method: 'POST', body });
  },

----------------------------------------------------------------------
4) src/App.tsx
----------------------------------------------------------------------
a) add the import:
      import { SchoolIssuesPage } from './pages/school/SchoolIssuesPage';
b) add this route next to the other /school routes:
      <Route path="/school/issues" element={<DashboardLayout nav="school"><SchoolIssuesPage /></DashboardLayout>} />

----------------------------------------------------------------------
5) src/components/DashboardLayout.tsx   in NAVS.school add one line:
----------------------------------------------------------------------
    { to: '/school/issues', label: 'Issues & proof', Icon: ShieldCheck },
(optional) in NAVS.member change the label 'Safety reports' to 'Report an issue'.

----------------------------------------------------------------------
6) src/api/mock.ts   (only needed for VITE_USE_MOCK=true demos)
----------------------------------------------------------------------
Open mock-additions.txt (same folder) and follow the 3 steps in it.
