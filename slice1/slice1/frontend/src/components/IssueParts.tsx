import { useState } from 'react';
import { FileText, Film, Image as ImageIcon } from 'lucide-react';
import { fetchProofBlob, formError } from '../api/client';
import { ErrorBox } from './ui';
import { dateTimeText } from '../utils/format';
import type { Variant } from '../utils/format';
import type { ProofFile, SafetyStatus, TimelineEvent } from '../types/api';

// How each status is shown to people.
export const ISSUE_STATUS: Record<SafetyStatus, { label: string; variant: Variant }> = {
  open: { label: 'Waiting for school', variant: 'bad' },
  in_review: { label: 'In progress', variant: 'warn' },
  proof_submitted: { label: 'Proof added: waiting for student', variant: 'warn' },
  reopened: { label: 'Reopened', variant: 'bad' },
  resolved: { label: 'Resolved', variant: 'ok' },
  dismissed: { label: 'Dismissed', variant: 'warn' },
};

const EVENT_LABEL: Record<string, string> = {
  reported: 'Reported',
  acknowledged: 'School started working on it',
  proof_submitted: 'School added proof of the fix',
  confirmed_fixed: 'Reporter confirmed it is fixed',
  reopened: 'Reporter says it is not fixed',
  board_review: 'Board started a review',
  board_resolved: 'Board marked it resolved',
  board_dismissed: 'Board dismissed it',
};

function FileIcon({ mimeType }: { mimeType: string }) {
  if (mimeType.startsWith('image/')) return <ImageIcon size={14} />;
  if (mimeType.startsWith('video/')) return <Film size={14} />;
  return <FileText size={14} />;
}

// Proof files are private, so they are fetched with the login token and shown in a new tab.
export function ProofFiles({ files }: { files: ProofFile[] }) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const open = async (file: ProofFile) => {
    const tab = window.open('', '_blank'); // opened first so the browser does not block it
    setBusyId(file.id);
    setError(null);
    try {
      const blob = await fetchProofBlob(file.id);
      const url = URL.createObjectURL(blob);
      if (tab) tab.location.href = url;
      else window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
    } catch (e) {
      tab?.close();
      setError(formError(e));
    } finally {
      setBusyId(null);
    }
  };

  if (files.length === 0) return null;
  return (
    <div>
      <div className="row tight" style={{ flexWrap: 'wrap', gap: 8 }}>
        {files.map((f) => (
          <button key={f.id} type="button" className="btn btn-sm" onClick={() => open(f)} disabled={busyId === f.id}>
            <FileIcon mimeType={f.mimeType} /> {busyId === f.id ? 'Opening…' : f.name}
          </button>
        ))}
      </div>
      {error && <ErrorBox message={error} />}
    </div>
  );
}

export function IssueTimeline({ events }: { events: TimelineEvent[] }) {
  return (
    <div className="col gap-8" style={{ marginTop: 8 }}>
      {events.map((e, i) => (
        <div key={`${e.type}-${i}`} style={{ fontSize: 13 }}>
          <b>{EVENT_LABEL[e.type] ?? e.type}</b>
          <span className="muted"> · {dateTimeText(e.createdAt)}</span>
          {e.note && <div className="muted" style={{ marginTop: 2 }}>{e.note}</div>}
        </div>
      ))}
    </div>
  );
}
