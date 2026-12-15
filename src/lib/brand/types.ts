import { z } from 'zod';

const int = z.number().int();
const nonNeg = int.min(0);
const pos = int.min(1);
const byte = int.min(0).max(255);

export const BboxSchema = z.object({ x: nonNeg, y: nonNeg, w: pos, h: pos });
export type Bbox = z.infer<typeof BboxSchema>;
export const RoleSchema = z.enum(['heading', 'body', 'legal']);
export type TextRole = z.infer<typeof RoleSchema>;
const RgbSchema = z.tuple([byte, byte, byte]);
export type Rgb = z.infer<typeof RgbSchema>;

export function isIsoDate(s: string): boolean {
  if (s.length !== 10 || s[4] !== '-' || s[7] !== '-') return false;
  for (let i = 0; i < 10; i += 1) {
    if (i === 4 || i === 7) continue;
    const c = s.charCodeAt(i);
    if (c < 48 || c > 57) return false;
  }
  // D-093: a real calendar day (proleptic Gregorian), so "2026-99-99" is not a date that compares as one.
  const num = (from: number, to: number): number => {
    let n = 0;
    for (let i = from; i < to; i += 1) n = n * 10 + (s.charCodeAt(i) - 48);
    return n;
  };
  const y = num(0, 4);
  const m = num(5, 7);
  const d = num(8, 10);
  if (m < 1 || m > 12 || d < 1) return false;
  const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
  return d <= days;
}

const Id = z.string().min(1);

export const FactsSchema = z.object({
  asset_id: Id,
  channel: Id,
  today: z.string().refine(isIsoDate, 'today must be YYYY-MM-DD'),
  campaign: z.object({ id: Id, offer_types: z.array(z.string()), substantiation_ids: z.array(z.string()) }),
  canvas: z.object({ w: pos, h: pos }),
  logos: z.array(z.object({ id: Id, bbox: BboxSchema })),
  elements: z.array(z.object({ id: Id, bbox: BboxSchema })),
  text_runs: z.array(z.object({ id: Id, role: RoleSchema, font: z.string(), size_px: pos, bbox: BboxSchema, text: z.string() })),
  copy_blocks: z.array(z.object({ id: Id, role: RoleSchema, text: z.string() })),
  colors: z.object({
    raster: z.object({ w: pos, h: pos }),
    entries: z.array(z.object({ rgb: RgbSchema, px: pos, bbox: BboxSchema })),
  }),
  assist: z.object({ enabled: z.boolean(), vision_key: z.string().optional(), language_key: z.string().optional() }),
});
export type Facts = z.infer<typeof FactsSchema>;

export type Status = 'pass' | 'warn' | 'fail' | 'na';

export type Evidence =
  | { kind: 'bbox'; ref: string; bbox: Bbox }
  | { kind: 'text'; ref: string; unit: string; start: number; end: number; matched: string }
  | { kind: 'color'; ref: string; rgb: Rgb; px: number; bbox: Bbox };

export type RuleResult = {
  rule_id: string;
  status: Status;
  code: string;
  metrics: Record<string, number>;
  worst: string | null;
  evidence: Evidence[];
  advisory: boolean;
  source: null | 'fake-model' | 'template-fallback';
  note: string | null;
};

export type Verdict = {
  status: 'pass' | 'warn' | 'fail';
  counts: { pass: number; warn: number; fail: number; na: number };
  needs_review: boolean;
  queue: null | 'brand' | 'legal';
  legal_failed: boolean;
};

export type ChannelRules = { logo_required: boolean; min_logo_width_px: number; min_size_px: Record<TextRole, number> };

export type Rules = {
  version: string;
  logoMaster: { w: number; h: number };
  clearSpaceBp: number;
  bands: { logoSizeWarnBp: number; clearSpaceWarnBp: number; typeSizeWarnBp: number; aspectPassBp: number; aspectWarnBp: number };
  colour: { matchDistance: number; nearDistance: number; noiseBp: number; failOffBp: number };
  toneMaxExclamations: number;
  reasonMinChars: { changes_requested: number; override_approved: number };
  legalRules: string[];
  channels: Record<string, ChannelRules>;
  palette: { id: string; rgb: Rgb }[];
  allowedFonts: Record<TextRole, string[]>;
  banned: { id: string; phrase: string[] }[];
  claims: { id: string; phrases: string[][]; accepted: string[] }[];
  substantiations: { id: string; validThrough: string }[];
  disclaimers: { id: string; offerTypes: string[]; phrase: string[] }[];
  discouraged: string[][];
  assist: { fixtures: Record<string, unknown>; fallbackNotes: { vision: string; language: string } };
};
