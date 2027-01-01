export function PushupDiagram() {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Start: High plank</span>
          <span className="font-mono tabular-nums text-status-ready">
            Line ≥ 155°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="16"
            y1="118"
            x2="204"
            y2="118"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="44"
            y1="108"
            x2="160"
            y2="64"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="176"
            cy="56"
            r="8.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="44,118 102,90 158,66"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="158,66 158,92 158,118"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="118" r="3.5" fill="var(--status-ready)" />
          <circle cx="102" cy="90" r="4" fill="var(--status-ready)" />
          <circle cx="158" cy="66" r="4" fill="var(--status-ready)" />
          <circle cx="158" cy="92" r="4" fill="var(--primary)" />
          <circle cx="158" cy="118" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Camera low on your side capturing hands to ankles.
        </figcaption>
      </figure>

      <figure className="flex flex-col gap-2 rounded-2xl border border-border bg-muted/40 p-3">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-medium text-foreground">Bottom: Chest low</span>
          <span className="font-mono tabular-nums text-primary">
            Elbow ≤ 100°
          </span>
        </div>
        <svg
          viewBox="0 0 220 140"
          className="h-32 w-full text-foreground"
          aria-hidden="true"
        >
          <line
            x1="16"
            y1="118"
            x2="204"
            y2="118"
            stroke="var(--border)"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line
            x1="44"
            y1="114"
            x2="164"
            y2="92"
            stroke="var(--status-ready)"
            strokeWidth="1.5"
            strokeDasharray="4 4"
          />
          <circle
            cx="180"
            cy="90"
            r="8.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          />
          <polyline
            points="44,118 104,104 162,92"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points="162,92 140,86 156,118"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M153,90 A14,14 0 0,0 146,101"
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="44" cy="118" r="3.5" fill="var(--status-ready)" />
          <circle cx="104" cy="104" r="4" fill="var(--status-ready)" />
          <circle cx="162" cy="92" r="4" fill="var(--status-ready)" />
          <circle cx="140" cy="86" r="4.5" fill="var(--primary)" />
          <circle cx="156" cy="118" r="3.5" fill="var(--status-ready)" />
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Bend elbows past 100° while keeping hips level.
        </figcaption>
      </figure>
    </div>
  );
}
