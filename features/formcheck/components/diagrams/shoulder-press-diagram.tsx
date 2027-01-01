export function ShoulderPressDiagram() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">
            Start: Rack stance
          </span>
          <span className="font-mono tabular-nums text-status-ready">
            Elbow ≤ 115°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="28"
            y1="14"
            x2="192"
            y2="14"
            stroke="var(--border)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="110"
            cy="34"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <line
            x1="92"
            y1="52"
            x2="128"
            y2="52"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="92,52 72,66 78,42"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="128,52 148,66 142,42"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="110"
            y1="52"
            x2="110"
            y2="92"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="98,128 102,92 118,92 122,128"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="92" cy="52" r="3.5" fill="var(--status-ready)" />
          <circle cx="72" cy="66" r="4" fill="var(--primary)" />
          <circle cx="78" cy="42" r="3.5" fill="var(--status-ready)" />
          <circle cx="128" cy="52" r="3.5" fill="var(--status-ready)" />
          <circle cx="148" cy="66" r="4" fill="var(--primary)" />
          <circle cx="142" cy="42" r="3.5" fill="var(--status-ready)" />
          <circle cx="102" cy="92" r="3.5" fill="var(--status-ready)" />
          <circle cx="118" cy="92" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Face camera directly or 45° with overhead headroom.
        </figcaption>
      </figure>

      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">
            Peak: Overhead lockout
          </span>
          <span className="font-mono tabular-nums text-primary">
            Elbow ≥ 155°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="28"
            y1="14"
            x2="192"
            y2="14"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="110"
            cy="44"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <line
            x1="92"
            y1="60"
            x2="128"
            y2="60"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="92,60 88,36 88,16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="128,60 132,36 132,16"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <line
            x1="110"
            y1="60"
            x2="110"
            y2="96"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <polyline
            points="98,128 102,96 118,96 122,128"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="92" cy="60" r="3.5" fill="var(--status-ready)" />
          <circle cx="88" cy="36" r="4" fill="var(--primary)" />
          <circle cx="88" cy="16" r="3.5" fill="var(--status-ready)" />
          <circle cx="128" cy="60" r="3.5" fill="var(--status-ready)" />
          <circle cx="132" cy="36" r="4" fill="var(--primary)" />
          <circle cx="132" cy="16" r="3.5" fill="var(--status-ready)" />
          <circle cx="102" cy="96" r="3.5" fill="var(--status-ready)" />
          <circle cx="118" cy="96" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Press straight overhead with ribs stacked over hips.
        </figcaption>
      </figure>
    </div>
  );
}
