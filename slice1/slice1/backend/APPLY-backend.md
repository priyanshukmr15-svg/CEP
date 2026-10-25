# Slice 1: backend (copy these files into your backend project)

NEW files (just copy):
- src/utils/issueFiles.ts
- src/middlewares/uploadIssueProof.ts
- src/validators/issue.validators.ts

REPLACE these files completely:
- src/repositories/safety.repository.ts
- src/services/safety.service.ts
- src/controllers/safety.controller.ts
- src/routes/safety.routes.ts

TWO small edits:
1. src/migrate.ts: paste the object from migration-entry.txt at the end of the `migrations` array.
   Then run:  npm run migrate
2. src/validators/extras.validators.ts: in `safetyStatusQuerySchema` change the enum to
      z.enum(['open', 'in_review', 'proof_submitted', 'reopened', 'resolved', 'dismissed']).default('open')
   (leave `updateSafetyReportSchema` as it is)

Also: add this line to .gitignore  ->  private-uploads/

Then: npx tsc --noEmit   (should print nothing)

Quick API test (replace TOKEN and IDs):
  student  POST /api/safety-reports  {"category":"facility","description":"The tap in washroom 2 is broken"}
  school   GET  /api/safety-reports/school?status=open
  school   POST /api/safety-reports/school/:id/acknowledge
  school   POST /api/safety-reports/school/:id/resolve   (form-data: note, proof=<file>)
  student  POST /api/safety-reports/mine/:id/confirm     {"fixed":true}
