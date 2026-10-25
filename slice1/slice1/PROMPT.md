# Prompt for Antigravity (paste this, with the `slice1` folder placed in your workspace)

You are applying a ready-made change called "slice 1" to my project. All code is already written
and sits in the folder `slice1/` (backend/ and frontend/). Do NOT rewrite, rename or "improve" it.
There are two projects: the BACKEND (Express + TypeScript, has `express` in package.json) and the
FRONTEND (React + Vite, has `vite` in package.json). Find them yourself.

STEP A: BACKEND. Copy these files from `slice1/backend/src/...` to the same path under the backend `src/`
(create folders if missing; overwrite existing files marked REPLACE):
  NEW      utils/issueFiles.ts
  NEW      middlewares/uploadIssueProof.ts
  NEW      validators/issue.validators.ts
  REPLACE  repositories/safety.repository.ts
  REPLACE  services/safety.service.ts
  REPLACE  controllers/safety.controller.ts
  REPLACE  routes/safety.routes.ts
Then do the small edits described in `slice1/backend/APPLY-backend.md`:
  1. Append the object from `slice1/backend/migration-entry.txt` to the END of the `migrations` array in src/migrate.ts.
  2. In src/validators/extras.validators.ts, change the enum of `safetyStatusQuerySchema` as described.
  3. Add `private-uploads/` to .gitignore.
Run `npx tsc --noEmit` in the backend. Fix only real type errors, with the smallest possible change.
Do NOT run `npm run migrate`.

STEP B: FRONTEND. Copy these files from `slice1/frontend/src/...` to the same path under the frontend `src/`:
  NEW      components/IssueParts.tsx
  NEW      pages/school/SchoolIssuesPage.tsx
  REPLACE  pages/member/MemberSafetyPage.tsx
  REPLACE  pages/board/BoardSafetyPage.tsx
Then do edits 1 to 5 in `slice1/frontend/APPLY-frontend.md` (types/api.ts, api/client.ts, api/index.ts,
App.tsx, DashboardLayout.tsx) and edit 6 using `slice1/frontend/mock-additions.txt` (src/api/mock.ts).
Run `npm run build` in the frontend. Fix only real errors, with the smallest possible change.

RULES: touch nothing else. Do not change the copied files except to fix a real compile error.
Do not explain or summarise. At the end, list the files you created or edited, and any error you could not fix.
