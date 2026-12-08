'use server';
import { z } from 'zod';
import { orgAction, ref } from '@/core/authz/action';
import type { OrgCtx } from '@/core/authz/guards';
import { Refused } from '@/core/errors';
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

const upload = {
  assetName: z.string().trim().min(1, 'Name the asset.').max(200),
  facts: z.string().max(MAX_JSON),
  assetSha256: z.string().max(64).optional(), // the format is checked in the store, after the row is found
  assetBytes: z.coerce.number().int().min(0).max(2_147_483_647).optional(),
};
const toUpload = (i: { assetName: string; facts: string; assetSha256?: string; assetBytes?: number }): store.Upload => ({
  assetName: i.assetName,
  facts: i.facts, // JSON text; parsed in the store after the row is found
  assetSha256: i.assetSha256 ?? null,
  assetBytes: i.assetBytes ?? null,
});
const id = { submissionId: ref('submission') };
const reason = z.string().max(4000);

export const createSubmission = orgAction(null, z.object(upload), async (ctx, i) => store.createSubmission(actor(ctx), toUpload(i)));

export const submitSubmission = orgAction(null, z.object(id), async (ctx, i) => store.act(actor(ctx), i.submissionId, { type: 'submitted' }));

export const withdrawSubmission = orgAction(null, z.object(id), async (ctx, i) => store.act(actor(ctx), i.submissionId, { type: 'withdrawn' }));

export const approveSubmission = orgAction(null, z.object(id), async (ctx, i) => store.act(actor(ctx), i.submissionId, { type: 'approved' }));

export const requestChanges = orgAction(null, z.object({ ...id, reason }), async (ctx, i) =>
  store.act(actor(ctx), i.submissionId, { type: 'changes_requested', reason: i.reason }),
);

export const overrideSubmission = orgAction(null, z.object({ ...id, reason }), async (ctx, i) =>
  store.act(actor(ctx), i.submissionId, { type: 'override_approved', reason: i.reason }),
);

export const resubmitSubmission = orgAction(null, z.object({ ...id, ...upload }), async (ctx, { submissionId, ...u }) =>
  store.act(actor(ctx), submissionId, { type: 'resubmitted', upload: toUpload(u) }),
);

export const setDeskRole = orgAction('members.manage', z.object({ userId: ref('member'), deskRole: z.enum(['requester', 'reviewer', 'legal', 'manager']) }), async (ctx, i) => {
  await store.setDeskRole(actor(ctx), i.userId, i.deskRole);
  return { notice: 'Desk role saved.' };
});

export const publishRuleSet = orgAction('org.update', z.object({ docs: z.string().max(MAX_JSON) }), async (ctx, i) => store.publishRuleSet(actor(ctx), json(i.docs)));
