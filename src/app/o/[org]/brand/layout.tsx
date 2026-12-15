// public: styles for the brand pages; renders no data. Each page calls requireOrg itself (layouts do not re-run on navigation).
const CSS = `
.brand { max-width: 60rem; padding: 0 1rem; overflow-wrap: anywhere; }
.brand svg, .brand img { max-width: 100%; height: auto; }
.brand pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 24rem; overflow-y: auto; }
.brand textarea { width: 100%; box-sizing: border-box; }
.brand label { display: block; margin: 0.5rem 0; }
.brand .badge { display: inline-block; padding: 0 0.4rem; border-radius: 0.25rem; border: 1px solid; font-weight: 600; }
.brand .pass { background: #e3f4e8; color: #0a5c2b; }
.brand .warn { background: #fff3cd; color: #5c4000; }
.brand .fail { background: #fde2e2; color: #8a1111; }
.brand .na { background: #eeeeee; color: #333333; }
.brand ul.results > li, .brand ol.trail > li { margin-bottom: 0.75rem; }
.brand .muted { color: #555555; }
.brand .refusal { border-left: 0.25rem solid #8a1111; padding-left: 0.5rem; color: #8a1111; font-weight: 600; }
`;

export default function BrandLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="brand">
      <style>{CSS}</style>
      {children}
    </div>
  );
}
