import { useState } from 'react';
import { CheckCircle2, Send, ShieldAlert, ShieldCheck, XCircle } from 'lucide-react';
import { memberApi } from '../../api';
import { formError } from '../../api/client';
import { useAuth } from '../../context/authContext';
import { Badge, ErrorBox, Field, Loading, SuccessBox } from '../../components/ui';
import { IssueTimeline, ISSUE_STATUS, ProofFiles } from '../../components/IssueParts';
import { useFetch } from '../../hooks/useFetch';
import { dateText, dateTimeText } from '../../utils/format';
import type { Child, SafetyCategory, SafetyReport, SafetyReportDetail } from '../../types/api';

const CATEGORIES: { value: SafetyCategory; label: string }[] = [
  { value: 'facility', label: 'Facility problem (broken tap, light, toilet...)' },
  { value: 'other', label: 'Other problem' },
  { value: 'safety', label: 'General safety (goes to the board)' },
  { value: 'bullying', label: 'Bullying (goes to the board)' },
];

function ReportCard({ report, onChanged }: { report: SafetyReport; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notFixed, setNotFixed] = useState(false);
  const [note, setNote] = useState('');
  const [detail, setDetail] = useState<SafetyReportDetail | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  const s = ISSUE_STATUS[report.status];
  const waiting = report.status === 'open' || report.status === 'in_review' || report.status === 'reopened';
  const showProof = report.proof && (report.status === 'proof_submitted' || report.status === 'resolved');

  const confirm = async (fixed: boolean) => {
    if (!fixed && note.trim().length < 5) {
      setError('Tell us what is still wrong (at least 5 characters)');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await memberApi.confirmReport(report.id, fixed, fixed ? undefined : note.trim());
      onChanged();
    } catch (e) {
      setError(formError(e));
    } finally {
      setBusy(false);
    }
  };

  const toggleHistory = async () => {
    const next = !showHistory;
    setShowHistory(next);
    if (next && !detail) {
      try {
        setDetail((await memberApi.reportDetail(report.id)).report);
      } catch (e) {
        setError(formError(e));
      }
    }
  };

  return (
    <div className="card card-pad-sm">
      <div className="row between tight">
        <b>{report.school}</b>
        <div className="row tight">
          {report.overdue && <Badge variant="bad">School is late</Badge>}
          <Badge variant={s.variant}>{s.label}</Badge>
        </div>
      </div>
      <p style={{ margin: '6px 0 0', fontSize: 14 }}>{report.description}</p>
      <p className="muted" style={{ fontSize: 12, margin: '4px 0 0' }}>
        {dateTimeText(report.createdAt)}
        {report.routedTo === 'board' && ' · Sent directly to the board'}
        {report.routedTo === 'school' && waiting && report.dueAt && ` · School must respond by ${dateText(report.dueAt)}`}
      </p>
      {report.overdue && (
        <p className="muted" style={{ fontSize: 13, margin: '6px 0 0' }}>
          The school has missed its deadline. The board has been alerted and is following this up.
        </p>
      )}

      {showProof && report.proof && (
        <div className="card card-pad-sm" style={{ margin: '10px 0' }}>
          <div className="muted" style={{ fontSize: 12 }}>
            Proof from the school ({dateTimeText(report.proof.submittedAt)})
          </div>
          <p style={{ margin: '4px 0 8px' }}>{report.proof.note}</p>
          <ProofFiles files={report.proof.files} />
        </div>
      )}

      {report.status === 'proof_submitted' && (
        <div className="col gap-8" style={{ marginTop: 8 }}>
          <b style={{ fontSize: 14 }}>Is it really fixed?</b>
          {notFixed && (
            <Field label="What is still wrong?" hint="At least 5 characters. The school and the board will see this.">
              <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={300} />
            </Field>
          )}
          {error && <ErrorBox message={error} />}
          <div className="row tight">
            {!notFixed && (
              <button className="btn btn-sm btn-pri" onClick={() => confirm(true)} disabled={busy}>
                <CheckCircle2 size={14} /> Yes, it is fixed
              </button>
            )}
            {!notFixed ? (
              <button className="btn btn-sm btn-danger" onClick={() => setNotFixed(true)} disabled={busy}>
                <XCircle size={14} /> No, still not fixed
              </button>
            ) : (
              <>
                <button className="btn btn-sm btn-danger" onClick={() => confirm(false)} disabled={busy}>
                  {busy ? 'Sending…' : 'Send: not fixed'}
                </button>
                <button className="btn btn-sm" onClick={() => setNotFixed(false)} disabled={busy}>Back</button>
              </>
            )}
          </div>
        </div>
      )}

      {report.status !== 'proof_submitted' && error && <ErrorBox message={error} />}

      <div style={{ marginTop: 8 }}>
        <button type="button" className="btn btn-sm" onClick={toggleHistory}>
          {showHistory ? 'Hide history' : 'Show history'}
        </button>
        {showHistory && detail && <IssueTimeline events={detail.timeline} />}
      </div>
    </div>
  );
}

export function MemberSafetyPage() {
  const { user } = useAuth();
  const isParent = user?.role === 'parent';
  const { data: childrenData } = useFetch<{ children: Child[] }>(() => memberApi.children(), 'children-safety');

  const { data, error, loading, reload } = useFetch<{ reports: SafetyReport[] }>(
    () => memberApi.myReports(),
    'my-reports',
  );

  const [category, setCategory] = useState<SafetyCategory>('facility');
  const [description, setDescription] = useState('');
  const [childId, setChildId] = useState('');
  const [busy, setBusy] = useState(false);
  const [formError_, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<'school' | 'board' | null>(null);

  const goesToBoard = category === 'safety' || category === 'bullying';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    setSentTo(null);
    try {
      const result = await memberApi.sendReport(category, description, isParent ? childId : undefined);
      setSentTo(result.report.routedTo);
      setDescription('');
      reload();
    } catch (err) {
      setFormError(formError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="col gap-24">
      <div>
        <h1><ShieldCheck size={24} style={{ verticalAlign: '-3px', marginRight: 6 }} /> Report an issue</h1>
        <p className="muted">
          Facility problems go to your school first. The school has 7 days to fix it and must show proof. If it does
          not, the board steps in. Safety and bullying reports go straight to the board. Nobody can see your name.
        </p>
      </div>

      <form onSubmit={submit} className="card">
        <h2 style={{ marginBottom: 12 }}>New report</h2>
        <div className="formgrid">
          <Field label="Category">
            <select value={category} onChange={(e) => setCategory(e.target.value as SafetyCategory)}>
              {CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
          {isParent && childrenData && childrenData.children.length > 0 && (
            <Field label="Related child">
              <select value={childId} onChange={(e) => setChildId(e.target.value)} required>
                <option value="">Select a child</option>
                {childrenData.children.map((c) => <option key={c.id} value={c.id}>{c.fullName}</option>)}
              </select>
            </Field>
          )}
        </div>
        <Field
          label="What is the problem?"
          hint={
            goesToBoard
              ? 'At least 10 characters. Only the board will read this.'
              : 'At least 10 characters. Your school will read this, so do not include your name or details that identify you.'
          }
        >
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} required minLength={10} rows={4} />
        </Field>
        {formError_ && <ErrorBox message={formError_} />}
        {sentTo && (
          <SuccessBox
            message={
              sentTo === 'school'
                ? 'Report sent to your school. They have 7 days to respond and must show proof.'
                : 'Report sent directly to the board.'
            }
          />
        )}
        <div className="row end">
          <button className="btn btn-pri" disabled={busy}><Send size={15} /> {busy ? 'Sending…' : 'Send report'}</button>
        </div>
      </form>

      <div>
        <h2 className="section-title"><ShieldAlert size={20} /> My reports</h2>
        {loading && <Loading />}
        {error && <ErrorBox message={error} />}
        {!loading && !error && (!data || data.reports.length === 0) && (
          <div className="card"><p className="muted">You have not sent any reports yet.</p></div>
        )}
        {!loading && !error && data && data.reports.length > 0 && (
          <div className="col gap-8">
            {data.reports.map((r) => <ReportCard key={r.id} report={r} onChanged={reload} />)}
          </div>
        )}
      </div>
    </div>
  );
}
