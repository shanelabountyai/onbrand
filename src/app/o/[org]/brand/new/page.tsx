import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import { ActionForm } from '@/core/ui/action-form';
import * as store from '@/app/brand/store';
import { createSubmission } from '../actions';
import { PngField } from '../preview';
import { BrandNav } from '../ui';

export const metadata = { title: 'New brand submission' };

// The layout manifest is what the checks read (PRD section 5.1); channel and campaign come from it. The PNG is hashed
// on the server and discarded (D-069).
export default async function NewSubmission({ params }: { params: Promise<{ org: string }> }) {
  const ctx = await requireOrg((await params).org);
  const desk = await store.myDesk({ orgId: ctx.orgId, userId: ctx.userId, role: ctx.role });
  return (
    <main>
      <h1>New submission</h1>
      <BrandNav slug={ctx.slug} desk={desk} manageMembers={can(ctx.role, 'members.manage')} />
      <p>A submission starts as a draft. Submitting it runs the checks under the current rule set.</p>
      <ActionForm action={createSubmission.bind(null, ctx.slug)}>
        <label>Asset name <input name="assetName" required maxLength={200} /></label>
        <label>
          Layout manifest (JSON: channel, campaign, canvas, logos, elements, text runs, copy blocks, colours, assist)
          <textarea name="facts" required rows={14} spellCheck={false} />
        </label>
        <PngField />
        <button type="submit">Save draft</button>
      </ActionForm>
    </main>
  );
}
