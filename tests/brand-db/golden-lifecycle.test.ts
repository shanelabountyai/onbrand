// Phase 2 exit criterion 3: every golden lifecycle case (PRD section 10.14), cast through the store and read back,
// gives what brand:eval checks: the same result codes, final state and version. The stored result codes equal the
// replayed ones, so what the log says was decided is what the lifecycle decides on read.
import { beforeAll, describe, expect, it } from 'vitest';
import { castEvents, readSubmission, setDeskRole, type CastEvent, type Desk } from '@/app/brand/store';
import { dbSystem as db } from '@/core/db/system';
import type { Role } from '@/generated/prisma/enums';
import { loadBase, loadCases, loadRules, runCase, type Case } from '../../scripts/brand/cases';
import { resetAuthTables } from '../helpers/auth';
import { addMember, makeOrg } from '../helpers/org';

type GoldenEvent = { actor: { id: string; role: string }; type: string; payload?: Record<string, unknown> };
const cases = loadCases().find((f) => f.family === 'lifecycle')!.cases as (Case & { events: GoldenEvent[]; expected: { codes: string[]; state: string; version: number } })[];

// The golden actors as members (PRD section 1 and D-037: the template role is the floor for the desk role).
const PEOPLE: Record<string, [Role, Desk]> = {
  'u-req': ['member', 'requester'], 'u-other': ['member', 'requester'], 'u-rev': ['scorekeeper', 'reviewer'],
  'u-leg': ['scorekeeper', 'legal'], 'u-mgr': ['admin', 'manager'], 'u-dual': ['scorekeeper', 'reviewer'],
};

let orgId = '';
const ids: Record<string, string> = {};
const roles: Record<string, Role> = {};

beforeAll(async () => {
  await resetAuthTables();
  orgId = (await makeOrg('golden-lifecycle')).id;
  const owner = await addMember(orgId, 'owner', 'owner@example.com');
  for (const [k, [role, desk]] of Object.entries(PEOPLE)) {
    ids[k] = (await addMember(orgId, role, `${k}@example.com`)).id;
    roles[k] = role;
    await setDeskRole({ orgId, userId: owner.id, role: 'owner' }, ids[k]!, desk);
  }
});

// Golden ids become member ids wherever they appear (actor and created's requester_id); `sys` is the system actor.
const cast = (e: GoldenEvent): CastEvent => ({
  actorId: e.actor.id === 'sys' ? null : ids[e.actor.id]!,
  actorRole: e.actor.role as CastEvent['actorRole'],
  type: e.type,
  payload: e.payload && 'requester_id' in e.payload ? { ...e.payload, requester_id: ids[e.payload.requester_id as string] } : e.payload,
});

describe('golden lifecycle cases through the store', () => {
  it('finds the 8 cases and brand:eval matches each', () => {
    expect(cases.map((c) => c.id)).toEqual(['LF-01', 'LF-02', 'LF-03', 'LF-04', 'LF-05', 'LF-06', 'LF-07', 'LF-08']);
    for (const c of cases) expect(runCase(c, loadRules(), loadBase()), c.id).toEqual([]);
  });

  for (const c of cases) {
    it(`${c.id}: cast, stored and read back`, async () => {
      const owner = c.events.find((e) => e.type === 'created')!.actor.id;
      const id = await castEvents(orgId, ids[owner]!, loadBase(), c.events.map(cast));
      const back = await readSubmission({ orgId, userId: ids['u-mgr']!, role: roles['u-mgr']! }, id);
      const got = { codes: back.replay.entries.map((e) => e.code), state: back.replay.state, version: back.replay.version };
      expect(got).toEqual(c.expected);
      expect(back.events.map((e) => e.resultCode)).toEqual(c.expected.codes);
      expect(back.events.map((e) => e.seq)).toEqual(c.events.map((_, i) => i + 1));
      const stored = await db.submissionEvent.count({ where: { submissionId: id } });
      expect(stored, 'rejected events are recorded too').toBe(c.events.length);
    });
  }
});
