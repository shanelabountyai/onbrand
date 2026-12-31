import { z } from 'zod';
import { RoleSchema, isIsoDate, type Rules, type TextRole } from './types';
import { normalizeFont, phraseTokens } from './text';

const pos = z.number().int().min(1);
const nonNeg = z.number().int().min(0);
const bp = z.number().int().min(0).max(10000);
const roleMap = z.object({ heading: pos, body: pos, legal: pos });

// The shape every stored rule set was checked against (YYYY-MM-DD, digits); D-093's calendar check applies to new versions
// only (D-102).
function isDateShape(s: string): boolean {
  if (s.length !== 10) return false;
  for (let i = 0; i < 10; i += 1) {
    const c = s.charCodeAt(i);
    if (i === 4 || i === 7 ? c !== 45 : c < 48 || c > 57) return false;
  }
  return true;
}

const Brand = z.object({
  version: z.string().min(1),
  logo: z.object({ master: z.object({ w: pos, h: pos }), clear_space_bp: bp }),
  bands: z.object({ logo_size_warn_bp: bp, clear_space_warn_bp: bp, type_size_warn_bp: bp, aspect_pass_bp: nonNeg, aspect_warn_bp: nonNeg }),
  colour: z.object({ match_distance: nonNeg, near_distance: nonNeg, noise_bp: bp, fail_off_bp: bp }),
  tone: z.object({ max_exclamations: nonNeg }),
  reason_min_chars: z.object({ changes_requested: nonNeg, override_approved: nonNeg }),
  legal_rules: z.array(z.string()),
});
const Channels = z.object({
  channels: z.record(z.string(), z.object({ logo_required: z.boolean(), min_logo_width_px: pos, min_size_px: roleMap })),
});
const Palette = z.object({ palette: z.array(z.object({ id: z.string().min(1), rgb: z.tuple([z.number().int().min(0).max(255), z.number().int().min(0).max(255), z.number().int().min(0).max(255)]) })).min(1) });
const Typography = z.object({ allowed_fonts: z.object({ heading: z.array(z.string()).min(1), body: z.array(z.string()).min(1), legal: z.array(z.string()).min(1) }) });
const Copy = z.object({
  banned: z.array(z.object({ id: z.string().min(1), phrase: z.string() })),
  claims: z.array(z.object({ id: z.string().min(1), phrases: z.array(z.string()).min(1), accepted_substantiations: z.array(z.string()) })),
  substantiations: z.array(z.object({ id: z.string().min(1), valid_through: z.string().refine(isDateShape, 'valid_through must be YYYY-MM-DD') })),
  disclaimers: z.array(z.object({ id: z.string().min(1), offer_types: z.array(z.string()).min(1), phrase: z.string() })),
  tone: z.object({ discouraged: z.array(z.string()) }),
});
const Assist = z.object({ fixtures: z.record(z.string(), z.unknown()), fallback_notes: z.object({ vision: z.string().min(1), language: z.string().min(1) }) });

export type RuleDocs = { brand: unknown; channels: unknown; palette: unknown; typography: unknown; copy: unknown; assist: unknown };

export class ConfigError extends Error {}

function tokens(what: string, phrase: string): string[] {
  const t = phraseTokens(phrase);
  if (t.length === 0) throw new ConfigError(`${what}: phrase "${phrase}" has no tokens`);
  return t;
}

function unique(what: string, ids: string[]): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) throw new ConfigError(`${what}: duplicate id "${id}"`);
    seen.add(id);
  }
}

// D-094 (and D-093 for dates): bands and distances in order, every accepted substantiation defined, every date a real
// calendar day. The values themselves are not checked.
function checkConsistency(brand: z.infer<typeof Brand>, copy: z.infer<typeof Copy>): void {
  if (brand.bands.aspect_pass_bp > brand.bands.aspect_warn_bp) throw new ConfigError('brand: bands.aspect_pass_bp is larger than bands.aspect_warn_bp');
  if (brand.colour.match_distance > brand.colour.near_distance) throw new ConfigError('brand: colour.match_distance is larger than colour.near_distance');
  const defined = new Set(copy.substantiations.map((s) => s.id));
  for (const c of copy.claims) for (const id of c.accepted_substantiations) if (!defined.has(id)) throw new ConfigError(`copy: claim ${c.id} accepts undefined substantiation "${id}"`);
  for (const s of copy.substantiations) if (!isIsoDate(s.valid_through)) throw new ConfigError(`copy: substantiation ${s.id} valid_through "${s.valid_through}" is not a calendar date`);
}

/**
 * Validates and normalises the rule documents. A problem here is a load error, never a check result.
 * D-102: `stored: true` reads a version that was already accepted, so the checks added after it was written (D-093's
 * calendar dates, D-094's consistency) do not make it unreadable. Config loads and new versions are judged strictly.
 */
export function parseRules(docs: RuleDocs, opts: { stored?: boolean } = {}): Rules {
  const wrap = <T>(name: string, schema: z.ZodType<T>, v: unknown): T => {
    const r = schema.safeParse(v);
    if (!r.success) throw new ConfigError(`${name}: ${r.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`);
    return r.data;
  };
  const brand = wrap('brand', Brand, docs.brand);
  const channels = wrap('channels', Channels, docs.channels);
  const palette = wrap('palette', Palette, docs.palette);
  const typography = wrap('typography', Typography, docs.typography);
  const copy = wrap('copy', Copy, docs.copy);
  const assist = wrap('assist', Assist, docs.assist);

  if (Object.keys(channels.channels).length === 0) throw new ConfigError('channels: none defined');
  // D-094: bands and distances in order, and every accepted substantiation defined. Values themselves are not checked.
  if (!opts.stored) checkConsistency(brand, copy);
  unique('palette', palette.palette.map((p) => p.id));
  unique('banned', copy.banned.map((b) => b.id));
  unique('claims', copy.claims.map((c) => c.id));
  unique('substantiations', copy.substantiations.map((s) => s.id));
  unique('disclaimers', copy.disclaimers.map((d) => d.id));
  const fonts = {} as Record<TextRole, string[]>;
  for (const role of RoleSchema.options) fonts[role] = typography.allowed_fonts[role].map(normalizeFont);

  return {
    version: brand.version,
    logoMaster: brand.logo.master,
    clearSpaceBp: brand.logo.clear_space_bp,
    bands: {
      logoSizeWarnBp: brand.bands.logo_size_warn_bp,
      clearSpaceWarnBp: brand.bands.clear_space_warn_bp,
      typeSizeWarnBp: brand.bands.type_size_warn_bp,
      aspectPassBp: brand.bands.aspect_pass_bp,
      aspectWarnBp: brand.bands.aspect_warn_bp,
    },
    colour: { matchDistance: brand.colour.match_distance, nearDistance: brand.colour.near_distance, noiseBp: brand.colour.noise_bp, failOffBp: brand.colour.fail_off_bp },
    toneMaxExclamations: brand.tone.max_exclamations,
    reasonMinChars: brand.reason_min_chars,
    legalRules: brand.legal_rules,
    channels: channels.channels,
    palette: palette.palette,
    allowedFonts: fonts,
    banned: copy.banned.map((b) => ({ id: b.id, phrase: tokens(`banned ${b.id}`, b.phrase) })),
    claims: copy.claims.map((c) => ({ id: c.id, phrases: c.phrases.map((p) => tokens(`claim ${c.id}`, p)), accepted: c.accepted_substantiations })),
    substantiations: copy.substantiations.map((s) => ({ id: s.id, validThrough: s.valid_through })),
    disclaimers: copy.disclaimers.map((d) => ({ id: d.id, offerTypes: d.offer_types, phrase: tokens(`disclaimer ${d.id}`, d.phrase) })),
    discouraged: copy.tone.discouraged.map((w) => tokens('tone word', w)),
    assist: { fixtures: assist.fixtures, fallbackNotes: { vision: assist.fallback_notes.vision, language: assist.fallback_notes.language } },
  };
}
