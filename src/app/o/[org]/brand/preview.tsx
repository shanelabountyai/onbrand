'use client';
import { useSyncExternalStore } from 'react';

// D-068: the PNG shows behind the evidence boxes only in the browser session that uploaded it. The server keeps a hash
// and the size, never the bytes (D-045, D-069); this tab keeps an object URL keyed by the same SHA-256, so a reload or
// another browser shows boxes only. The browser's hash is a lookup key here, never sent or trusted.
const previews = new Map<string, string>();

async function sha256Hex(f: File): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function PngField({ label = 'Asset image (PNG, optional)' }: { label?: string }) {
  return (
    <label>
      {label}{' '}
      <input
        type="file"
        name="asset"
        accept="image/png"
        onChange={async (e) => {
          const f = e.currentTarget.files?.[0];
          if (f) previews.set(await sha256Hex(f), URL.createObjectURL(f));
        }}
      />
    </label>
  );
}

const noSubscribe = () => () => {};

/** An <image> for an SVG, filling the canvas, when this tab uploaded the PNG with this hash. */
export function AssetBehind({ sha256, w, h }: { sha256: string | null; w: number; h: number }) {
  // The server render has no preview; the client reads this tab's map after hydration.
  const url = useSyncExternalStore(noSubscribe, () => (sha256 ? (previews.get(sha256) ?? null) : null), () => null);
  return url ? <image href={url} x={0} y={0} width={w} height={h} preserveAspectRatio="none" /> : null;
}
