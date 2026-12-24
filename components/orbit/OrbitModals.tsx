'use client';

import { AlertCircle, Loader2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { errorMessage } from '@/lib/client';
import { pluralize } from '@/lib/format';
import type { GroupSong } from '@/lib/orbit/layout';
import { blockPerson, clearReports, listReports, removeSong, reportSong, restoreSong, type OrbitReports, type ReportReason } from '@/lib/publicOrbit';
import { Modal } from '../Modal';

const REASONS: Record<ReportReason, string> = { mine: 'This is my music, or someone else’s', spam: 'It’s spam or not music', other: 'Something else' };

export function ReportSongModal({ song, onClose, onSent }: { song: GroupSong; onClose: () => void; onSent: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal title={`Report “${song.title}”`} size="sm" onClose={onClose}>
      <form
        className="group-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!reason || busy) return;
          setBusy(true);
          setError('');
          try {
            await reportSong(song.id, reason, note);
            onSent();
          } catch (err) {
            setError(errorMessage(err));
            setBusy(false);
          }
        }}
      >
        <fieldset className="orbit-reasons">
          <legend>What’s wrong with it?</legend>
          {(Object.keys(REASONS) as ReportReason[]).map((r) => (
            <label key={r}><input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} /> {REASONS[r]}</label>
          ))}
        </fieldset>
        <label className="field">
          <span className="field-label">Anything to add? (optional)</span>
          <textarea rows={3} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          <span className="field-hint">Only the person running orbit reads this. If it’s your music, say how to reach you.</span>
        </label>
        {error && <div className="form-error" role="alert"><AlertCircle size={15} /> {error}</div>}
        <button type="submit" className="btn btn-primary" disabled={busy || !reason}>{busy && <Loader2 size={16} className="spin" />} Send Report</button>
      </form>
    </Modal>
  );
}

/** For the person running orbit: what was reported, and what they have taken down or blocked. */
export function ReportsModal({ onClose, onChanged, onOpen }: { onClose: () => void; onChanged: () => void; onOpen: (id: string) => void }) {
  const [all, setAll] = useState<OrbitReports | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(() => listReports().then(setAll).catch((err) => setError(errorMessage(err))), []);
  useEffect(() => { void load(); }, [load]);
  const act = async (task: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await task();
      await load();
      onChanged();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title="Reports" size="md" onClose={onClose}>
      <div className="group-form">
        {error && <div className="form-error" role="alert"><AlertCircle size={15} /> {error}</div>}
        {!all && !error && <p><Loader2 size={15} className="spin" /> Loading</p>}
        {all && !all.reports.length && <p>Nothing is reported.</p>}
        {all?.reports.map((r) => (
          <section key={r.id} className="orbit-report">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={r.art} alt="" />
            <div>
              <h3>{r.title}</h3>
              <p>Added by {r.name} <small>@{r.handle}</small>. {pluralize(r.why.length, 'report')}.</p>
              <ul>{r.why.slice(0, 5).map((w, i) => <li key={i}>{REASONS[w.reason]}{w.note && <>: “{w.note}”</>}</li>)}</ul>
              <div className="group-row">
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => onOpen(r.id)}>Listen</button>
                <button type="button" className="btn btn-sm" disabled={busy} onClick={() => void act(() => clearReports(r.id))}>It’s Fine</button>
                <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => void act(() => removeSong(r.id))}>Take It Down</button>
                <button type="button" className="btn btn-sm btn-danger" disabled={busy} onClick={() => void act(() => blockPerson(r.personId, true))} aria-label={`Block ${r.name} and hide all their songs`} title="Hides all their songs and stops them from adding more">Block {r.name}</button>
              </div>
            </div>
          </section>
        ))}
        {!!all?.removed.length && (
          <section>
            <h3>Taken down</h3>
            <ul className="group-people">{all.removed.map((s) => (
              <li key={s.id}><span>{s.title} <small>@{s.handle}</small></span><button type="button" className="btn btn-sm" disabled={busy} onClick={() => void act(() => restoreSong(s.id))} aria-label={`Put ${s.title} back`}>Put Back</button></li>
            ))}</ul>
          </section>
        )}
        {!!all?.blocked.length && (
          <section>
            <h3>Blocked people</h3>
            <ul className="group-people">{all.blocked.map((p) => (
              <li key={p.id}><span>{p.name} <small>@{p.handle}</small></span><button type="button" className="btn btn-sm" disabled={busy} onClick={() => void act(() => blockPerson(p.id, false))} aria-label={`Unblock ${p.name}`}>Unblock</button></li>
            ))}</ul>
          </section>
        )}
      </div>
    </Modal>
  );
}
