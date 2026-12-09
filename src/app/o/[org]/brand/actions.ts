'use server';
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { orgAction, ref } from '@/core/authz/action';
import type { OrgCtx } from '@/core/authz/guards';
import { Refused } from '@/core/errors';
import { CODE_WORDS } from '@/app/brand/reasons';
import * as store from '@/app/brand/store';

// Phase 2, step 2.5: one orgAction per lifecycle event, plus the desk role and a rule-set version. Who may act is the
// lifecycle's decision through the store (PRD sections 2 and 9): a refused event is still recorded and comes back with
// its code. Ids are ref(), so the INV-01 to INV-04 harness drives every action from both fixture orgs.
const actor = (ctx: OrgCtx): store.Actor => ({ orgId: ctx.orgId, userId: ctx.userId, role: ctx.role });

const MAX_JSON = 1_000_000;
function json(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new Refused('That is not valid JSON.');
  }
}

// D-069: the server hashes an uploaded PNG and discards the bytes. A string in the field (an empty form value, or the
// invariant harness's filler) means no image; z.file() is listed second so the harness generates a string.
const PNG_MAX = 900_000; // under the server-action body limit (1 MB by default)
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const upload = {
  assetName: z.string().trim().min(1, 'Name the asset.').max(200),
  facts: z.string().max(MAX_JSON),
  asset: z.union([z.string(), z.file().max(PNG_MAX, 'The PNG must be under 900 KB.')]).optional(),
};
async function toUpload(i: { assetName: string; facts: string; asset?: string | File }): Promise<store.Upload> {
  const file = i.asset instanceof File && i.asset.size > 0 ? i.asset : null;
  if (!file) return { assetName: i.assetName, facts: i.facts, assetSha256: null, assetBytes: null }; // facts: JSON text, parsed in the store
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!PNG_SIGNATURE.every((b, n) => bytes[n] === b)) throw new Refused('The image must be a PNG.');
  return { assetName: i.assetName, facts: i.facts, assetSha256: createHash('sha256').update(bytes).digest('hex'), assetBytes: bytes.length };
}
const id = { submissionId: ref('submission') };
const reason = z.string().max(4000);

const detail = (ctx: OrgCtx, id: string) => `/o/${ctx.slug}/brand/${id}`;
/** The page re-reads the log; the notice names the result code, so a refused event says why (it is still recorded). */
function told(ctx: OrgCtx, o: store.Outcome) {
  revalidatePath(detail(ctx, o.id));
  return { notice: CODE_WORDS[o.code] };
}

export const createSubmission = orgAction(null, z.object(upload), async (ctx, i) => {
  const o = await store.createSubmission(actor(ctx), await toUpload(i));
  redirect(detail(ctx, o.id));
});

export const submitSubmission = orgAction(null, z.object(id), async (ctx, i) => told(ctx, await store.act(actor(ctx), i.submissionId, { type: 'submitted' })));

export const withdrawSubmission = orgAction(null, z.object(id), async (ctx, i) => told(ctx, await store.act(actor(ctx), i.submissionId, { type: 'withdrawn' })));

export const approveSubmission = orgAction(null, z.object(id), async (ctx, i) => told(ctx, await store.act(actor(ctx), i.submissionId, { type: 'approved' })));

export const requestChanges = orgAction(null, z.object({ ...id, reason }), async (ctx, i) =>
  told(ctx, await store.act(actor(ctx), i.submissionId, { type: 'changes_requested', reason: i.reason })),
);

export const overrideSubmission = orgAction(null, z.object({ ...id, reason }), async (ctx, i) =>
  told(ctx, await store.act(actor(ctx), i.submissionId, { type: 'override_approved', reason: i.reason })),
);

// The file is checked before the submission is found. A non-PNG answers "must be a PNG" whatever the id, so the order
// reveals nothing about which ids exist.
export const resubmitSubmission = orgAction(null, z.object({ ...id, ...upload }), async (ctx, { submissionId, ...u }) =>
  told(ctx, await store.act(actor(ctx), submissionId, { type: 'resubmitted', upload: await toUpload(u) })),
);

export const setDeskRole = orgAction('members.manage', z.object({ userId: ref('member'), deskRole: z.enum(['requester', 'reviewer', 'legal', 'manager']) }), async (ctx, i) => {
  await store.setDeskRole(actor(ctx), i.userId, i.deskRole);
  revalidatePath(`/o/${ctx.slug}/brand/people`);
  return { notice: 'Desk role saved.' };
});

export const publishRuleSet = orgAction('org.update', z.object({ docs: z.string().max(MAX_JSON) }), async (ctx, i) => {
  const v = await store.publishRuleSet(actor(ctx), json(i.docs));
  revalidatePath(`/o/${ctx.slug}/brand/rules`);
  return { notice: `Published version ${v.version}.` };
});
