export function SquatDiagram() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">
            Start: Standing tall
          </span>
          <span className="font-mono tabular-nums text-status-ready">
            Knee ≥ 155°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="20"
            y1="124"
            x2="200"
            y2="124"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect
            x="22"
            y="68"
            width="24"
            height="16"
            rx="4"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2"
          />
          <path
            d="M46 73 L55 68 L55 84 L46 79 Z"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line
            x1="60"
            y1="76"
            x2="98"
            y2="76"
            stroke="var(--muted-foreground)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="132"
            cy="24"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="132,33 132,74 132,100 132,124"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="132,44 122,64 114,80"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="132"
            y1="124"
            x2="146"
            y2="124"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <circle cx="132" cy="44" r="3.5" fill="var(--status-ready)" />
          <circle cx="132" cy="74" r="4" fill="var(--status-ready)" />
          <circle cx="132" cy="100" r="4" fill="var(--status-ready)" />
          <circle cx="132" cy="124" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Side view at hip height with full body inside frame.
        </figcaption>
      </figure>

      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">
            Bottom: Parallel depth
          </span>
          <span className="font-mono tabular-nums text-primary">
            Knee ≤ 100°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="20"
            y1="124"
            x2="200"
            y2="124"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="82"
            y1="92"
            x2="168"
            y2="92"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="126"
            cy="42"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="120,51 100,90 144,92 132,124"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="116,60 142,66 164,62"
            fill="none"
            stroke="var(--muted-foreground)"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="132"
            y1="124"
            x2="148"
            y2="124"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M128,91 A16,16 0 0,0 138,107"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="116" cy="60" r="3.5" fill="var(--status-ready)" />
          <circle cx="100" cy="90" r="4" fill="var(--status-ready)" />
          <circle cx="144" cy="92" r="4.5" fill="var(--primary)" />
          <circle cx="132" cy="124" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Hips drop to parallel while keeping chest upright.
        </figcaption>
      </figure>
    </div>
  );
}
