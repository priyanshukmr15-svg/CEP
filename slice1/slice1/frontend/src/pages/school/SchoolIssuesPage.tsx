import { useEffect, useState } from 'react';
import { CheckCircle2, ShieldCheck, Upload } from 'lucide-react';
import { schoolApi } from '../../api';
import { formError } from '../../api/client';
import { Badge, EmptyState, ErrorBox, Field, Loading } from '../../components/ui';
import { IssueTimeline, ISSUE_STATUS, ProofFiles } from '../../components/IssueParts';
import { dateText, dateTimeText } from '../../utils/format';
import type { SafetyReport, SafetyReportDetail, SafetyStatus } from '../../types/api';

const TABS: { value: SafetyStatus; label: string }[] = [
  { value: 'open', label: 'Needs action' },
  { value: 'in_review', label: 'In progress' },
  { value: 'reopened', label: 'Reopened' },
  { value: 'proof_submitted', label: 'Waiting for student' },
  { value: 'resolved', label: 'Closed' },
];

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'video/mp4', 'video/webm'];

function limitMb(type: string): number {
  if (type.startsWith('image/')) return 5;
  if (type === 'application/pdf') return 10;
  return 30;
}

function checkFiles(files: File[]): string | null {
  if (files.length === 0) return 'Attach at least one proof file (photo, PDF or video)';
  if (files.length > 3) return 'You can attach up to 3 files';
  for (const f of files) {
    if (!ALLOWED_TYPES.includes(f.type)) return `"${f.name}" is not a photo (JPEG/PNG/WEBP), PDF or video (MP4/WEBM)`;
    if (f.size > limitMb(f.type) * 1024 * 1024) return `"${f.name}" is larger than ${limitMb(f.type)} MB`;
  }
  return null;
}

function IssueCard({ report, onChanged }: { report: SafetyReport; onChanged: () => void }) {
  const [showResolve, setShowResolve] = useState(false);
  const [note, setNote] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<SafetyReportDetail | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const s = ISSUE_STATUS[report.status];
  const canAct = report.status === 'open' || report.status === 'in_review' || report.status === 'reopened';

  const acknowledge = async () => {
    setBusy(true);
    setError(null);
    try {
      await schoolApi.acknowledgeIssue(report.id);
      onChanged();
    } catch (e) {
      setError(formError(e));
    } finally {
      setBusy(false);
    }
  };

  const resolve = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = checkFiles(files);
    if (note.trim().length < 10) return setError('Describe what was done (at least 10 characters)');
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await schoolApi.resolveIssue(report.id, note.trim(), files);
      onChanged();
    } catch (err) {
      setError(formError(err));
    } finally {
      setBusy(false);
    }
  };

  const toggleHistory = async () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next && !detail) {
      try {
        setDetail((await schoolApi.issueDetail(report.id)).report);
      } catch (err) {
        setError(formError(err));
      }
    }
  };

  return (
    <div className="card card-pad-sm">
      <div className="row between tight">
        <div>
          <b>{report.category.replace(/_/g, ' ')}</b>
          <div className="muted" style={{ fontSize: 12 }}>Reported {dateTimeText(report.createdAt)}</div>
        </div>
        <div className="row tight">
          {report.overdue && <Badge variant="bad">Overdue</Badge>}
          <Badge variant={s.variant}>{s.label}</Badge>
        </div>
      </div>

      <p style={{ margin: '8px 0 4px' }}>{report.description}</p>
      {canAct && report.dueAt && (
        <p className="muted" style={{ fontSize: 12, margin: '0 0 8px' }}>Respond by {dateText(report.dueAt)}</p>
      )}

      {report.proof && (
        <div className="card card-pad-sm" style={{ margin: '8px 0' }}>
          <div className="muted" style={{ fontSize: 12 }}>Proof you added ({dateTimeText(report.proof.submittedAt)})</div>
          <p style={{ margin: '4px 0 8px' }}>{report.proof.note}</p>
          <ProofFiles files={report.proof.files} />
        </div>
      )}

      {error && <ErrorBox message={error} />}

      {canAct && !showResolve && (
        <div className="row tight">
          {report.status !== 'in_review' && (
            <button className="btn btn-sm" onClick={acknowledge} disabled={busy}>Start working on it</button>
          )}
          <button className="btn btn-sm btn-pri" onClick={() => setShowResolve(true)} disabled={busy}>
            <CheckCircle2 size={14} /> Resolve with proof
          </button>
        </div>
      )}

      {canAct && showResolve && (
        <form onSubmit={resolve} className="col gap-8">
          <Field label="What was done?" hint="At least 10 characters. The student will read this.">
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={500} required />
          </Field>
          <Field label="Proof (required)" hint="Up to 3 files: photo (5 MB), PDF (10 MB) or video (30 MB).">
            <input
              type="file"
              multiple
              accept={ALLOWED_TYPES.join(',')}
              onChange={(e) => setFiles(Array.from(e.target.files ?? []))}
            />
          </Field>
          <div className="row tight">
            <button className="btn btn-sm btn-pri" disabled={busy}>
              <Upload size={14} /> {busy ? 'Uploading…' : 'Submit proof'}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => setShowResolve(false)} disabled={busy}>Cancel</button>
          </div>
        </form>
      )}

      <div style={{ marginTop: 8 }}>
        <button type="button" className="btn btn-sm" onClick={toggleHistory}>
          {showHistory ? 'Hide history' : 'Show history'}
        </button>
        {showHistory && detail && <IssueTimeline events={detail.timeline} />}
      </div>
    </div>
  );
}

export function SchoolIssuesPage() {
  const [tab, setTab] = useState<SafetyStatus>('open');
  const [items, setItems] = useState<SafetyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setItems((await schoolApi.issues(tab)).reports);
    } catch (e) {
      setError(formError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="col gap-24">
      <div>
        <h1><ShieldCheck size={24} style={{ verticalAlign: '-3px', marginRight: 6 }} /> Issues &amp; proof</h1>
        <p className="muted">
          Problems reported by your students and parents. You have 7 days to respond. Close an issue by adding proof
          that it is fixed. Reporters stay anonymous.
        </p>
      </div>

      <div className="tabs">
        {TABS.map((t) => (
          <button key={t.value} className={tab === t.value ? 'on' : ''} onClick={() => setTab(t.value)}>
            {t.label}
          </button>
        ))}
      </div>

      {loading && <Loading />}
      {error && <ErrorBox message={error} />}
      {!loading && !error && items.length === 0 && <EmptyState title="Nothing here" hint="No issues in this list." />}
      {!loading && !error && items.length > 0 && (
        <div className="col gap-8">
          {items.map((r) => <IssueCard key={r.id} report={r} onChanged={load} />)}
        </div>
      )}
    </div>
  );
}
