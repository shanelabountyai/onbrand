import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { ActionForm } from '@/core/ui/action-form';
import { BrandForm } from '../brand-form';
import { CODE_WORDS, STATUS_WORDS, reasonFor } from '@/app/brand/reasons';
import * as store from '@/app/brand/store';
import type { Evidence, Facts, RuleResult } from '@/lib/brand/types';
import { approveSubmission, overrideSubmission, requestChanges, resubmitSubmission, submitSubmission, withdrawSubmission } from '../actions';
import { Overlay } from '../overlay';
import { PngField } from '../preview';
import { BrandNav, DESK_WORDS, StateWord, Status, when } from '../ui';

export const metadata = { title: 'Brand submission' };

const ACTOR_WORDS: Record<string, string> = { ...DESK_WORDS, system: 'System' };

function EvidenceLine({ e }: { e: Evidence }) {
  if (e.kind === 'text') return <li>“{e.matched}” in {e.unit} (characters {e.start} to {e.end}){e.ref.startsWith('TONE') ? '' : `, rule ${e.ref}`}</li>;
  if (e.kind === 'color') return <li>Colour rgb({e.rgb.join(', ')}), {e.px} px, nearest palette colour {e.ref}, region x {e.bbox.x} y {e.bbox.y} w {e.bbox.w} h {e.bbox.h} (raster)</li>;
  return <li>{e.ref}: x {e.bbox.x} y {e.bbox.y} w {e.bbox.w} h {e.bbox.h}</li>;
}

function Result({ r, n }: { r: RuleResult; n: number }) {
  return (
    <li>
      <strong>{n}. {r.rule_id}</strong> <Status status={r.status} /> {reasonFor(r)}
      {r.advisory && (
        <p className="muted">
          Advisory only: it can warn but never fail an asset.{' '}
          {r.source === 'fake-model' && 'Source: a fixed fixture table standing in for a model (FakeModel). Not a model judgment of this asset.'}
          {r.source === 'template-fallback' && 'Source: the template fallback.'}
          {r.note && <> Note: {r.note}</>}
        </p>
      )}
      {r.evidence.length > 0 && r.status !== 'pass' && <ul>{r.evidence.map((e, i) => <EvidenceLine key={i} e={e} />)}</ul>}
    </li>
  );
}

function payloadReason(p: unknown): string | null {
  const r = (p as { reason?: unknown } | null)?.reason;
  return typeof r === 'string' ? r : null;
}

export default async function SubmissionPage({ params }: { params: Promise<{ org: string; id: string }> }) {
  const ctx = await requireOrg((await params).org);
  const back = await store.readSubmission({ orgId: ctx.orgId, userId: ctx.userId, role: ctx.role }, (await params).id);
  const { submission: sub, replay, events, report, current, allowed, desk, reasonMinChars } = back;
  const bind = <A extends unknown[], R>(fn: (slug: string, ...a: A) => R) => fn.bind(null, ctx.slug);
  const facts = current.facts as Facts;
  const outcome = report?.outcome;
  const versionOf = new Map(back.reports.map((r) => [r.seq, r]));
  const manifest = JSON.stringify(Object.fromEntries(Object.entries(facts).filter(([k]) => k !== 'asset_id' && k !== 'today')), null, 2);
  const hidden = <input type="hidden" name="submissionId" value={sub.id} />;

  return (
    <main>
      <h1>{current.assetName}</h1>
      <BrandNav slug={ctx.slug} desk={desk} manageMembers={can(ctx.role, 'members.manage')} />
      <p>
        <StateWord state={replay.state} /> Version {replay.version} · {facts.channel} · campaign {facts.campaign.id} · created {when(sub.createdAt)}
        {sub.requesterId === ctx.userId ? ' · yours' : ''}
      </p>

      <h2>Verdict</h2>
      {!report && <p>Not checked yet. The checks run when the submission is submitted.</p>}
      {outcome && !outcome.ok && <p role="alert">These facts no longer fit their rule set: {outcome.issues.join('; ')}</p>}
      {report && outcome?.ok && (
        <>
          <p>
            <Status status={outcome.verdict.status} /> {outcome.verdict.counts.pass} pass, {outcome.verdict.counts.warn} warning, {outcome.verdict.counts.fail} fail,{' '}
            {outcome.verdict.counts.na} not applicable.{' '}
            {outcome.verdict.queue ? `Routed to the ${outcome.verdict.queue} queue.` : 'Cleared without review.'}
            {outcome.verdict.legal_failed && ' A legal rule failed: only a legal reviewer can override.'}
          </p>
          <p className="muted">
            Checked under rule set {report.ruleSetVersion}.{' '}
            {report.recomputedSha256 === report.storedSha256 ? 'Recomputed on this read; matches the stored report hash.' : 'Recomputed on this read; DOES NOT match the stored report hash.'}
          </p>
          <Overlay facts={facts} results={outcome.results} sha256={current.assetSha256} name={current.assetName} />
          <h2>Results</h2>
          <ul className="results">{outcome.results.map((r, i) => <Result key={r.rule_id} r={r} n={i + 1} />)}</ul>
        </>
      )}
      {!report && <Overlay facts={facts} results={[]} sha256={current.assetSha256} name={current.assetName} />}

      <h2>What you can do</h2>
      {allowed.length === 0 && <p>Nothing: the lifecycle accepts no event from you in this state.</p>}
      {allowed.includes('submitted') && <ActionForm action={bind(submitSubmission)}>{hidden}<button type="submit">Submit for checks</button></ActionForm>}
      {allowed.includes('approved') && <ActionForm action={bind(approveSubmission)}>{hidden}<button type="submit">Approve with warnings</button></ActionForm>}
      {allowed.includes('changes_requested') && (
        <BrandForm action={bind(requestChanges)} label="Request changes">
          {hidden}
          <label>Changes needed (a reason of at least {reasonMinChars.changes_requested} characters) <textarea name="reason" rows={3} maxLength={4000} /></label>
          <button type="submit">Request changes</button>
        </BrandForm>
      )}
      {allowed.includes('override_approved') && (
        <BrandForm action={bind(overrideSubmission)} label="Approve by override">
          {hidden}
          <label>Why the failure is acceptable (a written reason of at least {reasonMinChars.override_approved} characters) <textarea name="reason" rows={3} maxLength={4000} /></label>
          <button type="submit">Approve by override</button>
        </BrandForm>
      )}
      {allowed.includes('resubmitted') && (
        <BrandForm action={bind(resubmitSubmission)} label="Resubmit">
          {hidden}
          <h3>Resubmit as version {replay.version + 1}</h3>
          <label>Asset name <input name="assetName" required maxLength={200} defaultValue={current.assetName} /></label>
          <label>Layout manifest (JSON) <textarea name="facts" rows={14} spellCheck={false} defaultValue={manifest} /></label>
          <PngField />
          <button type="submit">Resubmit</button>
        </BrandForm>
      )}
      {allowed.includes('withdrawn') && <ActionForm action={bind(withdrawSubmission)}>{hidden}<button type="submit">Withdraw</button></ActionForm>}

      <h2>Audit trail</h2>
      <p className="muted">Every event, refused ones included. Nothing here can be edited or deleted.</p>
      <ol className="trail">
        {events.map((e) => {
          const rep = versionOf.get(e.seq);
          const reason = payloadReason(e.payload);
          const p = e.payload as { status?: 'pass' | 'warn' | 'fail' } | null;
          return (
            <li key={e.id}>
              {when(e.at)} · {ACTOR_WORDS[e.actorRole] ?? e.actorRole} · {e.type.replaceAll('_', ' ')} · <span className={e.resultCode === 'ACCEPTED' ? '' : 'badge fail'}>{CODE_WORDS[e.resultCode as keyof typeof CODE_WORDS] ?? e.resultCode}</span>
              {e.actorId === ctx.userId && ' · you'}
              {reason && <> · “{reason}”</>}
              {e.type === 'check_recorded' && p?.status && <> · {STATUS_WORDS[p.status]}</>}
              {rep && <span className="muted"> · rule set {rep.ruleSetVersion} · report {e.reportSha256?.slice(0, 12)}</span>}
            </li>
          );
        })}
      </ol>
    </main>
  );
}
