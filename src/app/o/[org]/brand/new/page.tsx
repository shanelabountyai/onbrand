import { requireOrg } from '@/core/authz/guards';
import { can } from '@/core/authz/permissions';
import example from '../../../../../../config/brand/example-manifest.json';
import * as store from '@/app/brand/store';
import { createSubmission } from '../actions';
import { BrandForm, UseExample } from '../brand-form';
import { PngField } from '../preview';
import { BrandNav } from '../ui';

export const metadata = { title: 'New brand submission' };

// D-096: an illustrative starting point, so a first visit can reach a verdict without the repository open.
const EXAMPLE = JSON.stringify(example.manifest, null, 2);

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
      <BrandForm action={createSubmission.bind(null, ctx.slug)} label="New submission">
        <label>Asset name <input name="assetName" required maxLength={200} /></label>
        <label>
          Layout manifest (JSON: channel, campaign, canvas, logos, elements, text runs, copy blocks, colours, assist)
          <textarea name="facts" required rows={14} spellCheck={false} />
        </label>
        <p>
          New to the manifest? <UseExample text={EXAMPLE} /> <span className="muted">It fills the field with an illustrative manifest that passes every check; edit it to see a rule warn or fail.</span>
        </p>
        <PngField />
        <button type="submit">Save draft</button>
      </BrandForm>
      <details>
        <summary>The example manifest (illustrative, for the invented brand)</summary>
        <pre tabIndex={0} aria-label="Example layout manifest">{EXAMPLE}</pre>
      </details>
    </main>
  );
}
