import type { Bbox, Facts, RuleResult } from '@/lib/brand/types';
import { AssetBehind } from './preview';

// The evidence overlay (D-068): an SVG of the manifest's boxes in canvas pixels, the flagged regions drawn over them in
// the colour of their status and numbered like the results list. Colour evidence is in raster pixels, so it sits in a
// nested SVG scaled to the canvas.
const STROKE = { warn: '#8a6100', fail: '#b00020' } as const;

type Mark = { n: number; status: 'warn' | 'fail'; bbox: Bbox; raster: boolean };

export function marksOf(facts: Facts, results: RuleResult[]): Mark[] {
  const runBox = new Map(facts.text_runs.map((t) => [t.id, t.bbox]));
  const marks: Mark[] = [];
  results.forEach((r, i) => {
    if (r.status !== 'warn' && r.status !== 'fail') return;
    for (const e of r.evidence) {
      if (e.kind === 'bbox') marks.push({ n: i + 1, status: r.status, bbox: e.bbox, raster: false });
      else if (e.kind === 'color') marks.push({ n: i + 1, status: r.status, bbox: e.bbox, raster: true });
      else if (runBox.has(e.unit)) marks.push({ n: i + 1, status: r.status, bbox: runBox.get(e.unit)!, raster: false });
    }
  });
  return marks;
}

function Box({ m }: { m: Mark }) {
  const { x, y, w, h } = m.bbox;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="none" stroke={STROKE[m.status]} strokeWidth={m.raster ? 1 : 4} strokeDasharray={m.status === 'warn' ? '8 4' : undefined} />
      {!m.raster && <text x={x + 4} y={y + 22} fontSize={20} fontWeight={700} fill={STROKE[m.status]}>{m.n}</text>}
    </g>
  );
}

export function Overlay({ facts, results, sha256, name }: { facts: Facts; results: RuleResult[]; sha256: string | null; name: string }) {
  const { w, h } = facts.canvas;
  const marks = marksOf(facts, results);
  const layout = [...facts.logos.map((l) => ({ ...l, kind: 'logo' })), ...facts.elements.map((e) => ({ ...e, kind: 'element' })), ...facts.text_runs.map((t) => ({ id: t.id, bbox: t.bbox, kind: 'text' }))];
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} width={w} role="img" aria-labelledby="overlay-caption" style={{ background: '#fafafa', border: '1px solid #999' }}>
        <AssetBehind sha256={sha256} w={w} h={h} />
        {layout.map((b) => (
          <rect key={`${b.kind}-${b.id}`} x={b.bbox.x} y={b.bbox.y} width={b.bbox.w} height={b.bbox.h} fill="none" stroke={b.kind === 'logo' ? '#1f5e42' : '#888'} strokeWidth={2}>
            <title>{`${b.kind} ${b.id}`}</title>
          </rect>
        ))}
        <svg viewBox={`0 0 ${facts.colors.raster.w} ${facts.colors.raster.h}`} x={0} y={0} width={w} height={h} preserveAspectRatio="none">
          {marks.filter((m) => m.raster).map((m, i) => <Box key={`c${i}`} m={m} />)}
        </svg>
        {marks.filter((m) => !m.raster).map((m, i) => <Box key={`b${i}`} m={m} />)}
      </svg>
      <figcaption id="overlay-caption">
        Layout of {name}, {w} by {h} px, from its manifest: {marks.length} flagged region(s), numbered as in the results. Solid outline: fail; dashed: warning.
        {sha256 ? ' The PNG shows behind the boxes only in the browser session that uploaded it.' : ' No PNG was uploaded.'}
      </figcaption>
    </figure>
  );
}
