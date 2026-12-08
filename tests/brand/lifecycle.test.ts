import { describe, expect, it } from 'vitest';
import { replay, type EventIn } from '../../src/lib/brand/lifecycle';
import { loadRules } from '../../scripts/brand/cases';

const rules = loadRules();
const ROLES = ['requester', 'reviewer', 'legal', 'manager', 'system'];
const TYPES = ['created', 'submitted', 'withdrawn', 'check_recorded', 'approved', 'changes_requested', 'override_approved', 'resubmitted'];

// Independent of the engine's table: PRD section 2, transcribed.
const FROM: Record<string, (string | null)[]> = {
  created: [null],
  submitted: ['draft'],
  withdrawn: ['draft', 'submitted', 'in_review', 'changes_requested'],
  check_recorded: ['submitted'],
  approved: ['in_review'],
  changes_requested: ['in_review'],
  override_approved: ['in_review'],
  resubmitted: ['changes_requested'],
};
const ROLE: Record<string, string[]> = {
  created: ['requester'], submitted: ['requester'], withdrawn: ['requester'], check_recorded: ['system'],
  approved: ['reviewer', 'legal', 'manager'], changes_requested: ['reviewer', 'legal', 'manager'], override_approved: ['legal', 'manager'], resubmitted: ['requester'],
};
const OWNER = new Set(['submitted', 'withdrawn', 'resubmitted']);

const o = (type: string, role = 'requester', id = 'u-req', payload?: unknown): EventIn => ({ actor: { id, role }, type, payload });
const created = o('created', 'requester', 'u-req', { requester_id: 'u-req' });
const chk = (status: string) => o('check_recorded', 'system', 'sys', { status, legal_failed: false });
const PREFIX: Record<string, EventIn[]> = {
  none: [],
  draft: [created],
  submitted: [created, o('submitted')],
  in_review: [created, o('submitted'), chk('warn')],
  changes_requested: [created, o('submitted'), chk('warn'), o('changes_requested', 'reviewer', 'u-rev', { reason: 'Logo is too small.' })],
  cleared: [created, o('submitted'), chk('pass')],
  approved: [created, o('submitted'), chk('warn'), o('approved', 'reviewer', 'u-rev')],
  overridden: [created, o('submitted'), chk('fail'), o('override_approved', 'manager', 'u-mgr', { reason: 'Manager accepts this after review' })],
  withdrawn: [created, o('withdrawn')],
};

describe('every cell of the event table (codes 1 to 3)', () => {
  for (const [stateName, prefix] of Object.entries(PREFIX)) {
    const state = stateName === 'none' ? null : stateName;
    it(`from ${stateName}`, () => {
      const sanity = replay(prefix, rules);
      expect(sanity.entries.every((e) => e.code === 'ACCEPTED')).toBe(true);
      expect(sanity.state).toBe(state);
      for (const type of [...TYPES, 'deleted']) {
        for (const role of ROLES) {
          for (const id of ['u-req', 'u-other']) {
            const r = replay([...prefix, o(type, role, id, type === 'created' ? { requester_id: id } : undefined)], rules);
            const code = r.entries[r.entries.length - 1]!.code;
            let expected: string | null;
            if (!TYPES.includes(type)) expected = 'REJECTED_UNKNOWN_EVENT';
            else if (!FROM[type]!.includes(state)) expected = 'REJECTED_BAD_STATE';
            else if (!ROLE[type]!.includes(role) || (OWNER.has(type) && id !== 'u-req')) expected = 'REJECTED_ROLE';
            else expected = null;
            if (expected) expect(code, `${stateName} ${type} ${role} ${id}`).toBe(expected);
            else expect(['REJECTED_UNKNOWN_EVENT', 'REJECTED_BAD_STATE', 'REJECTED_ROLE'], `${stateName} ${type} ${role} ${id}`).not.toContain(code);
          }
        }
      }
    });
  }
});

describe('a rejected event changes nothing and is still recorded', () => {
  it('keeps state and version', () => {
    const r = replay([...PREFIX.in_review!, o('approved', 'requester', 'u-req')], rules);
    expect(r.state).toBe('in_review');
    expect(r.entries.at(-1)).toEqual({ seq: 4, type: 'approved', code: 'REJECTED_ROLE' });
    expect(r.entries.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });
  it('refuses a malformed check_recorded payload', () => {
    expect(replay([created, o('submitted'), o('check_recorded', 'system', 'sys', { status: 'great' })], rules).entries[2]!.code).toBe('REJECTED_VERDICT');
  });
  it('refuses to create a submission for someone else', () => {
    expect(replay([o('created', 'requester', 'u-req', { requester_id: 'u-other' })], rules).entries[0]!.code).toBe('REJECTED_ROLE');
  });
  it('a plain approve of a fail and an override of a warn are both verdict errors', () => {
    const failP = [created, o('submitted'), chk('fail')];
    expect(replay([...failP, o('approved', 'reviewer', 'u-rev')], rules).entries[3]!.code).toBe('REJECTED_VERDICT');
    expect(replay([...PREFIX.in_review!, o('override_approved', 'manager', 'u-mgr', { reason: 'x'.repeat(30) })], rules).entries[3]!.code).toBe('REJECTED_VERDICT');
  });
});
