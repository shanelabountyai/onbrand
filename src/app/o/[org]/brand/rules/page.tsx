import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { BrandForm } from '../brand-form';
import * as store from '@/app/brand/store';
import { publishRuleSet } from '../actions';
import { BrandNav, when } from '../ui';

export const metadata = { title: 'Brand rules' };

// The current rule-set version read-only, its history, and (brand managers) publish a whole new document (D-071).
export default async function Rules({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const h = await store.ruleSetHistory({ orgId: ctx.orgId, userId: ctx.userId, role: ctx.role });
  const publish = h.desk === 'manager' && can(ctx.role, 'org.update');
  return (
    <main>
      <h1>Brand rules</h1>
      <BrandNav slug={ctx.slug} desk={h.desk} manageMembers={can(ctx.role, 'members.manage')} />
      <p className="muted">Every value is illustrative, for an invented brand. A version never changes once published; a check keeps the version that judged it.</p>
      <h2>Current: version {h.current.version}</h2>
      <pre tabIndex={0} aria-label={`Rule-set document, version ${h.current.version}`}>{JSON.stringify(h.current.docs, null, 2)}</pre>
      <h2>History</h2>
      <ol>
        {h.versions.map((v) => (
          <li key={v.id}>{v.version} · {when(v.createdAt)} · {v.createdById ? 'published by a manager' : 'loaded from config/brand/'}</li>
        ))}
      </ol>
      {publish && (
        <>
          <h2>Publish a new version</h2>
          <p>Paste the whole document: brand, channels, palette, typography, copy and assist. It is validated before it is saved; the version name must be new, and the reason minimums and the list of legal rules cannot change.</p>
          <BrandForm action={publishRuleSet.bind(null, ctx.slug)} label="Publish a new version">
            <label>Rule-set document (JSON) <textarea name="docs" rows={16} spellCheck={false} defaultValue={JSON.stringify(h.current.docs, null, 2)} /></label>
            <button type="submit">Publish version</button>
          </BrandForm>
        </>
      )}
    </main>
  );
}
