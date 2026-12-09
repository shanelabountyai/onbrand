import { moduleExportTables } from '@/app/modules';
import type { ExportTable } from '@/core/tenancy/export';

// Clone-owned (v1.6.0), like org-hooks.ts: which tables a data export holds beyond the template's core ones
// (addendum §5). Add one entry per org-owned table, selecting only columns that are safe to hand over: never a
// sealed column, token hash or recovery code (INV-34 scans the output). Every query runs inside withOrg.
//   { name: 'Booking', rows: (tx, orgId) => tx.booking.findMany({ where: { orgId }, select: { id: true, startsAt: true } }) },
export const exportTables: readonly ExportTable[] = [
  ...moduleExportTables,
  // onbrand (Phase 2). Facts a person entered, member ids and hashes; nothing sealed. Every query is scoped to the
  // exporting org (and RLS bounds it in enforce mode), so no other org's factsJson can appear. The uploaded bytes do not
  // exist (D-045): a submission exports its assetSha256 and assetBytes only.
  { name: 'RuleSetVersion', rows: (tx, orgId) => tx.ruleSetVersion.findMany({ where: { orgId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }) },
  { name: 'BrandProfile', rows: (tx, orgId) => tx.brandProfile.findMany({ where: { orgId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }) },
  { name: 'Submission', rows: (tx, orgId) => tx.submission.findMany({ where: { orgId }, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] }) },
  { name: 'SubmissionEvent', rows: (tx, orgId) => tx.submissionEvent.findMany({ where: { orgId }, orderBy: [{ submissionId: 'asc' }, { seq: 'asc' }] }) },
];

// An org-owned table left out on purpose, with the reason. INV-34 fails on any model with an orgId column that is in
// neither list, so a new table cannot silently drop out of every export.
export const exportSkipped: Readonly<Record<string, string>> = {};
