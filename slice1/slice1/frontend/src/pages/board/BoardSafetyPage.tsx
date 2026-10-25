import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { boardApi } from '../../api';
import { formError } from '../../api/client';
import { Badge, EmptyState, ErrorBox, Loading } from '../../components/ui';
import { ISSUE_STATUS, ProofFiles } from '../../components/IssueParts';
import { dateText, dateTimeText } from '../../utils/format';
import type { SafetyReport, SafetyStatus } from '../../types/api';

const TABS: { value: SafetyStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'reopened', label: 'Reopened' },
  { value: 'in_review', label: 'In review' },
  { value: 'proof_submitted', label: 'Proof added' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

export function BoardSafetyPage() {
  const [tab, setTab] = useState<SafetyStatus>('open');
  const [items, setItems] = useState<SafetyReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const r = await boardApi.reports(tab);
      setItems(r.reports);
    } catch (e) {
      setError(formError(e));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = async (id: string, status: 'in_review' | 'resolved' | 'dismissed') => {
    setBusyId(id);
    try {
      await boardApi.updateReport(id, status);
      setItems((prev) => prev.filter((r) => r.id !== id));
    } catch (e) {
      setError(formError(e));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="col gap-24">
      <div>
        <h1><ShieldCheck size={24} style={{ verticalAlign: '-3px', marginRight: 6 }} /> Safety reports &amp; escalations</h1>
        <p className="muted">
          Reports sent directly to the board, plus school issues that are overdue (7 days), were reopened by the
          reporter, or already have proof. Reporters are anonymous.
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
      {!loading && !error && items.length === 0 && (
        <EmptyState title="No reports" hint={`No ${tab.replace(/_/g, ' ')} reports.`} />
      )}

      {!loading && !error && items.length > 0 && (
        <div className="col gap-8">
          {items.map((r) => {
            const s = ISSUE_STATUS[r.status];
            const closed = r.status === 'resolved' || r.status === 'dismissed';
            return (
              <div key={r.id} className="card card-pad-sm">
                <div className="row between tight">
                  <div>
                    <b>{r.school}</b>
                    <div className="muted" style={{ fontSize: 13 }}>{r.category.replace(/_/g, ' ')}</div>
                  </div>
                  <div className="row tight">
                    {r.routedTo === 'board' && <Badge variant="warn">Direct to board</Badge>}
                    {r.routedTo === 'school' && r.overdue && <Badge variant="bad">School not responding</Badge>}
                    {r.status === 'reopened' && <Badge variant="bad">Reopened by reporter</Badge>}
                    <Badge variant={s.variant}>{s.label}</Badge>
                  </div>
                </div>
                <p style={{ margin: '8px 0 4px' }}>{r.description}</p>
                <p className="muted" style={{ fontSize: 12, margin: '0 0 12px' }}>
                  {dateTimeText(r.createdAt)}
                  {r.routedTo === 'school' && r.dueAt && ` · School deadline ${dateText(r.dueAt)}`}
                </p>

                {r.proof && (
                  <div className="card card-pad-sm" style={{ margin: '0 0 12px' }}>
                    <div className="muted" style={{ fontSize: 12 }}>School proof ({dateTimeText(r.proof.submittedAt)})</div>
                    <p style={{ margin: '4px 0 8px' }}>{r.proof.note}</p>
                    <ProofFiles files={r.proof.files} />
                  </div>
                )}

                {!closed && (
                  <div className="row tight">
                    {r.status === 'open' && (
                      <button className="btn btn-sm" onClick={() => update(r.id, 'in_review')} disabled={busyId === r.id}>
                        Start review
                      </button>
                    )}
                    <button className="btn btn-sm btn-pri" onClick={() => update(r.id, 'resolved')} disabled={busyId === r.id}>
                      Resolve
                    </button>
                    <button className="btn btn-sm btn-danger" onClick={() => update(r.id, 'dismissed')} disabled={busyId === r.id}>
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
