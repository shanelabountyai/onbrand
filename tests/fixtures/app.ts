import { CONFIG_DOCS } from '@/app/brand/store';
import { dbSystem as db } from '@/core/db/system';
import type { Prisma } from '@/generated/prisma/client';

// CLONE-OWNED. The INV-01..04 harness seeds these rows in both fixture orgs, so it can drive
// actions whose inputs use ref('<model>') for the clone's own tables. Return { model: id } for
// one row of each model, owned by `org.orgId`. INV-29 (RLS enforce) calls it too, so every org-owned clone table has rows to scope.
// onbrand (Phase 2): the config rule set, a manager desk profile for the actor, one submission in draft and its event.
export async function seedApp(org: { orgId: string; userId: string }, key: 'a' | 'b'): Promise<Record<string, string>> {
  const { orgId, userId } = org;
  // Fixed ids: the harness reseeds before every call but builds its input from the first seed's ids.
  const fixed = (n: number) => `00000000-0000-4000-b000-${key === 'a' ? 1 : 2}${String(n).padStart(11, '0')}`;
  const at = new Date('2026-12-08T12:00:00Z');
  const ruleSet = await db.ruleSetVersion.create({ data: { id: fixed(1), orgId, version: 'illustrative-1', docs: CONFIG_DOCS as unknown as Prisma.InputJsonValue, createdAt: at } });
  const profile = await db.brandProfile.create({ data: { id: fixed(2), orgId, userId, deskRole: 'manager' } });
  const facts = {
    asset_id: fixed(3), channel: 'email_header', today: '2026-12-08',
    campaign: { id: `CMP-${key}`, offer_types: [], substantiation_ids: [] },
    canvas: { w: 600, h: 200 }, logos: [], elements: [], text_runs: [], copy_blocks: [],
    colors: { raster: { w: 1, h: 1 }, entries: [{ rgb: [255, 255, 255], px: 1, bbox: { x: 0, y: 0, w: 1, h: 1 } }] },
    assist: { enabled: false },
  };
  const submission = await db.submission.create({ data: { id: fixed(3), orgId, requesterId: userId, channel: 'email_header', campaignRef: `CMP-${key}`, assetName: `fixture-${key}.png`, factsJson: facts, createdAt: at } });
  const event = await db.submissionEvent.create({
    data: { id: fixed(4), orgId, submissionId: submission.id, seq: 1, at, actorId: userId, actorRole: 'requester', type: 'created', payload: { requester_id: userId }, resultCode: 'ACCEPTED' },
  });
  return { ruleSetVersion: ruleSet.id, brandProfile: profile.id, submission: submission.id, submissionEvent: event.id };
}

// CLONE-OWNED. The clone's models with no orgId column, i.e. outside tenancy and RLS on purpose (INV-42, v1.7.0). Name
// each one with a comment saying why; a model without orgId that is not here (or in core's list) fails INV-42.
export const GLOBAL_MODELS: readonly string[] = [];
