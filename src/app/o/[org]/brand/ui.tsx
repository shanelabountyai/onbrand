import Link from 'next/link';
import { STATE_WORDS, STATUS_WORDS } from '@/app/brand/reasons';
import type { Desk } from '@/app/brand/store';
import type { State } from '@/lib/brand/lifecycle';

// Shared bits of the brand pages. Every status is a word as well as a colour (acceptance criterion 6).

type Tone = 'pass' | 'warn' | 'fail' | 'na';
const TONE_OF_STATE: Record<State, Tone> = {
  draft: 'na', submitted: 'na', in_review: 'warn', changes_requested: 'warn', cleared: 'pass', approved: 'pass', overridden: 'pass', withdrawn: 'na',
};

export function Status({ status }: { status: Tone }) {
  return <span className={`badge ${status}`}>{STATUS_WORDS[status]}</span>;
}

export function StateWord({ state }: { state: State | null }) {
  if (state === null) return <span className="badge na">No state</span>;
  return <span className={`badge ${TONE_OF_STATE[state]}`}>{STATE_WORDS[state]}</span>;
}

export const DESK_WORDS: Record<Desk, string> = { requester: 'Requester', reviewer: 'Reviewer', legal: 'Legal reviewer', manager: 'Brand manager' };

export function BrandNav({ slug, desk, manageMembers }: { slug: string; desk: Desk; manageMembers: boolean }) {
  const b = `/o/${slug}/brand`;
  return (
    <nav aria-label="Brand desk">
      <Link href={b}>Submissions</Link> · <Link href={`${b}/new`}>New submission</Link>
      {desk !== 'requester' && <> · <Link href={`${b}/queue`}>Review queue</Link></>}
      {' · '}<Link href={`${b}/rules`}>Rules</Link>
      {manageMembers && <> · <Link href={`${b}/people`}>Desk roles</Link></>}
      {' · '}<span>You: {DESK_WORDS[desk]}</span>
    </nav>
  );
}

export const when = (d: Date): string => `${d.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
