import type { Rules } from './types';

// PRD section 2. State is replayed from the event list; nothing here stores it.
export type DeskRole = 'requester' | 'reviewer' | 'legal' | 'manager' | 'system';
export type State = 'draft' | 'submitted' | 'in_review' | 'changes_requested' | 'cleared' | 'approved' | 'overridden' | 'withdrawn';
export type EventIn = { actor: { id: string; role: string }; type: string; payload?: unknown };

export type Code = 'ACCEPTED' | 'REJECTED_UNKNOWN_EVENT' | 'REJECTED_BAD_STATE' | 'REJECTED_ROLE' | 'REJECTED_SELF_REVIEW' | 'REJECTED_VERDICT' | 'REJECTED_REASON';

type Spec = {
  from: (State | null)[];
  roles: DeskRole[];
  owner: boolean; // a requester event must come from the submission's owner
  review: boolean; // the actor may not be the owner
  reasonKey?: 'changes_requested' | 'override_approved';
};

// The transition table, as data. Next state is decided in `next`.
const TABLE: Record<string, Spec> = {
  created: { from: [null], roles: ['requester'], owner: false, review: false },
  submitted: { from: ['draft'], roles: ['requester'], owner: true, review: false },
  withdrawn: { from: ['draft', 'submitted', 'in_review', 'changes_requested'], roles: ['requester'], owner: true, review: false },
  check_recorded: { from: ['submitted'], roles: ['system'], owner: false, review: false },
  approved: { from: ['in_review'], roles: ['reviewer', 'legal', 'manager'], owner: false, review: true },
  changes_requested: { from: ['in_review'], roles: ['reviewer', 'legal', 'manager'], owner: false, review: true, reasonKey: 'changes_requested' },
  override_approved: { from: ['in_review'], roles: ['legal', 'manager'], owner: false, review: true, reasonKey: 'override_approved' },
  resubmitted: { from: ['changes_requested'], roles: ['requester'], owner: true, review: false },
};

export type Check = { status: 'pass' | 'warn' | 'fail'; legal_failed: boolean };
export type Replay = {
  state: State | null;
  version: number;
  requester_id: string | null;
  check: Check | null;
  entries: { seq: number; type: string; code: Code }[];
};

const obj = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

function readCheck(payload: unknown): Check | null {
  const p = obj(payload);
  if ((p.status === 'pass' || p.status === 'warn' || p.status === 'fail') && typeof p.legal_failed === 'boolean') return { status: p.status, legal_failed: p.legal_failed };
  return null;
}

export function replay(events: EventIn[], rules: Pick<Rules, 'reasonMinChars'>): Replay {
  let state: State | null = null;
  let version = 0;
  let requesterId: string | null = null;
  let check: Check | null = null;
  const entries: Replay['entries'] = [];
  events.forEach((ev, i) => {
    const seq = i + 1;
    const decide = (): Code => {
      if (!Object.hasOwn(TABLE, ev.type)) return 'REJECTED_UNKNOWN_EVENT';
      const spec = TABLE[ev.type]!;
      if (!spec.from.includes(state)) return 'REJECTED_BAD_STATE';
      const roleOk = (spec.roles as string[]).includes(ev.actor.role);
      const ownerOk = !spec.owner || ev.actor.id === requesterId;
      const claimed = obj(ev.payload).requester_id;
      const createdOk = ev.type !== 'created' || claimed === undefined || claimed === ev.actor.id;
      const legalOk = ev.type !== 'override_approved' || !check?.legal_failed || ev.actor.role === 'legal';
      if (!roleOk || !ownerOk || !createdOk || !legalOk) return 'REJECTED_ROLE';
      if (spec.review && ev.actor.id === requesterId) return 'REJECTED_SELF_REVIEW';
      if (ev.type === 'check_recorded' && readCheck(ev.payload) === null) return 'REJECTED_VERDICT';
      if (ev.type === 'approved' && check?.status !== 'warn') return 'REJECTED_VERDICT';
      if (ev.type === 'override_approved' && check?.status !== 'fail') return 'REJECTED_VERDICT';
      if (spec.reasonKey) {
        const reason = obj(ev.payload).reason;
        const length = typeof reason === 'string' ? Array.from(reason.trim()).length : 0;
        if (length < rules.reasonMinChars[spec.reasonKey]) return 'REJECTED_REASON';
      }
      return 'ACCEPTED';
    };
    const code = decide();
    entries.push({ seq, type: ev.type, code });
    if (code !== 'ACCEPTED') return;
    switch (ev.type) {
      case 'created':
        state = 'draft';
        version = 1;
        requesterId = ev.actor.id;
        break;
      case 'submitted':
        state = 'submitted';
        break;
      case 'withdrawn':
        state = 'withdrawn';
        break;
      case 'check_recorded':
        check = readCheck(ev.payload);
        state = check!.status === 'pass' ? 'cleared' : 'in_review';
        break;
      case 'approved':
        state = 'approved';
        break;
      case 'changes_requested':
        state = 'changes_requested';
        break;
      case 'override_approved':
        state = 'overridden';
        break;
      case 'resubmitted':
        state = 'submitted';
        version += 1;
        check = null;
        break;
    }
  });
  return { state, version, requester_id: requesterId, check, entries };
}
