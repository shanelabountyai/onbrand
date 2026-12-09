import Link from 'next/link';
import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { reasonFor } from '@/app/brand/reasons';
import * as store from '@/app/brand/store';
import { BrandNav, Status, when } from '../ui';

export const metadata = { title: 'Review queue' };

type Item = Awaited<ReturnType<typeof store.readQueue>>['brand'][number];

function Queue({ title, items, slug, me }: { title: string; items: Item[]; slug: string; me: string }) {
  return (
    <section>
      <h2>{title} ({items.length})</h2>
      {items.length === 0 ? <p>Nothing waiting.</p> : (
        <ol>
          {items.map((i) => (
            <li key={i.submission.id}>
              <Link href={`/o/${slug}/brand/${i.submission.id}`}>{i.submission.assetName}</Link> <Status status={i.verdict.status} />{' '}
              <span className="muted">version {i.version} · {i.submission.channel} · campaign {i.submission.campaignRef} · checked {when(i.checkedAt)}</span>
              {i.submission.requesterId === me && <> · <em>yours: you cannot review it</em></>}
              <ul>
                {i.results.filter((r) => r.status === 'fail' || r.status === 'warn').map((r) => (
                  <li key={r.rule_id}>{r.rule_id} <Status status={r.status} /> {reasonFor(r)}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

// PRD section 7, D-070: in-review items, oldest check first, brand and legal apart. Actions are on each item's page.
export default async function ReviewQueue({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const a = { orgId: ctx.orgId, userId: ctx.userId, role: ctx.role };
  const desk = await store.myDesk(a);
  const nav = <BrandNav slug={ctx.slug} desk={desk} manageMembers={can(ctx.role, 'members.manage')} />;
  if (desk === 'requester') return <main><h1>Review queue</h1>{nav}<p>The review queue is for reviewers, legal and brand managers.</p></main>;
  const q = await store.readQueue(a);
  return (
    <main>
      <h1>Review queue</h1>
      {nav}
      <Queue title="Legal queue" items={q.legal} slug={ctx.slug} me={ctx.userId} />
      <Queue title="Brand queue" items={q.brand} slug={ctx.slug} me={ctx.userId} />
    </main>
  );
}
