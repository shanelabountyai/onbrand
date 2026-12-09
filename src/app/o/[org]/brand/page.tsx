import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import * as store from '@/app/brand/store';
import { BrandNav, StateWord, when } from './ui';

export const metadata = { title: 'Brand submissions' };

// A requester sees their own submissions; reviewers, legal and managers see all (PRD acceptance criterion 5).
export default async function Submissions({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const a = { orgId: ctx.orgId, userId: ctx.userId, role: ctx.role };
  const [desk, subs] = [await store.myDesk(a), await store.listSubmissions(a)];
  return (
    <main>
      <h1>Brand submissions</h1>
      <BrandNav slug={ctx.slug} desk={desk} manageMembers={can(ctx.role, 'members.manage')} />
      <p className="muted">Brindlewood Goods is an invented brand; every rule value is illustrative. Not deployed.</p>
      {subs.length === 0 ? (
        <p>No submissions yet. <Link href={`/o/${ctx.slug}/brand/new`}>Submit an asset</Link>.</p>
      ) : (
        <ul>
          {[...subs].reverse().map((s) => (
            <li key={s.id}>
              <Link href={`/o/${ctx.slug}/brand/${s.id}`}>{s.assetName}</Link> <StateWord state={s.state} />{' '}
              <span className="muted">{s.channel} · campaign {s.campaignRef} · created {when(s.createdAt)}{s.requesterId === ctx.userId ? ' · yours' : ''}</span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
