import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { ActionForm } from '@/core/ui/action-form';
import * as store from '@/app/brand/store';
import { setDeskRole } from '../actions';
import { BrandNav, DESK_WORDS } from '../ui';

export const metadata = { title: 'Desk roles' };

// PRD section 9: the template role is the floor; the desk role says what a member does here. Members-managers only.
export default async function People({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const a = { orgId: ctx.orgId, userId: ctx.userId, role: ctx.role };
  // D-097: a deep link from someone who cannot manage members gets a plain answer, not the error page.
  if (!can(ctx.role, 'members.manage'))
    return (
      <main>
        <h1>Desk roles</h1>
        <BrandNav slug={ctx.slug} desk={await store.myDesk(a)} manageMembers={false} />
        <p>Desk roles are set by people who manage this workspace&apos;s members. Ask an owner or admin to change yours.</p>
      </main>
    );
  const [desk, roster] = [await store.myDesk(a), await store.deskRoster(a)];
  return (
    <main>
      <h1>Desk roles</h1>
      <BrandNav slug={ctx.slug} desk={desk} manageMembers />
      <p>Only the desk roles a member&apos;s workspace role allows are offered: reviewing needs scorekeeper or above, managing needs admin or owner.</p>
      <ul>
        {roster.map((m) => (
          <li key={m.userId}>
            {m.email} <span className="muted">({m.role})</span>: {DESK_WORDS[m.desk]}
            <ActionForm action={setDeskRole.bind(null, ctx.slug)}>
              <input type="hidden" name="userId" value={m.userId} />
              <select name="deskRole" defaultValue={m.desk} aria-label={`Desk role for ${m.email}`}>
                {m.allowed.map((d) => <option key={d} value={d}>{DESK_WORDS[d]}</option>)}
              </select>
              <button type="submit">Save</button>
            </ActionForm>
          </li>
        ))}
      </ul>
    </main>
  );
}
