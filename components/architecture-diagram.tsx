import { cn } from "@/lib/utils";

interface ArchitectureDiagramProps {
  className?: string;
}

export function ArchitectureDiagram({ className }: ArchitectureDiagramProps) {
  return (
    <svg
      viewBox="0 0 880 436"
      role="img"
      aria-label="YOLO11 LiteRT browser inference architecture diagram showing Main Thread UI and Canvas 2D communicating over transferable ArrayBuffers with an Inference Web Worker running @litertjs/core on WebGPU FP16 or XNNPACK WASM, backed by localStorage and the Browser Cache API."
      className={cn("h-auto w-full select-none", className)}
      xmlns="http://www.w3.org/2000/svg"
    >
      <title>YOLO11 LiteRT Browser Inference Architecture</title>
      <desc>
        Dataflow between the Main Thread (Next.js 16 RSC, Client Stage, and
        Canvas 2D Overlay Compositor), a dedicated Inference Web Worker running
        pure TypeScript preprocessing, @litertjs/core on WebGPU FP16 or XNNPACK
        WASM, and pure TypeScript postprocessing, backed locally by localStorage
        and the Browser Cache API.
      </desc>

      <defs>
        <marker
          id="arch-arrow-primary"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--primary)" />
        </marker>
        <marker
          id="arch-arrow-ready"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--status-ready)" />
        </marker>
        <marker
          id="arch-arrow-muted"
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5.5"
          markerHeight="5.5"
          orient="auto-start-reverse"
        >
          <path d="M 1 1.5 L 8.5 5 L 1 8.5 z" fill="var(--muted-foreground)" />
        </marker>
      </defs>

      <rect
        x="1"
        y="1"
        width="878"
        height="434"
        rx="20"
        fill="var(--muted)"
        stroke="var(--border)"
        strokeWidth="1"
      />

      <g>
        <rect
          x="16"
          y="16"
          width="286"
          height="292"
          rx="16"
          fill="var(--card)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <circle cx="36" cy="40" r="4" fill="var(--primary)" />
        <text
          x="48"
          y="44"
          fill="var(--foreground)"
          fontSize="13"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          Main Thread
        </text>
        <text
          x="286"
          y="44"
          textAnchor="end"
          fill="var(--muted-foreground)"
          fontSize="11"
          fontFamily="var(--font-sans), sans-serif"
        >
          UI &amp; Rendering
        </text>

        <rect
          x="32"
          y="60"
          width="254"
          height="108"
          rx="12"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="46"
          y="82"
          fill="var(--foreground)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          Next.js 16 RSC &amp; Client Stage
        </text>
        <text
          x="46"
          y="101"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Image upload, samples &amp; WebRTC camera
        </text>
        <text
          x="46"
          y="117"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Confidence / IoU sliders &amp; FormCheck AI
        </text>
        <rect
          x="46"
          y="131"
          width="142"
          height="24"
          rx="6"
          fill="var(--muted)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="117"
          y="146.5"
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          RGBA Frame Capture
        </text>

        <line
          x1="159"
          y1="168"
          x2="159"
          y2="188"
          stroke="var(--border)"
          strokeWidth="1.5"
          strokeDasharray="3 3"
        />

        <rect
          x="32"
          y="188"
          width="254"
          height="104"
          rx="12"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="46"
          y="210"
          fill="var(--foreground)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          Canvas 2D Compositor
        </text>
        <circle cx="242" cy="206" r="3.5" fill="var(--status-ready)" />
        <circle cx="255" cy="206" r="3.5" fill="var(--status-segment)" />
        <circle cx="268" cy="206" r="3.5" fill="var(--status-pose)" />
        <text
          x="46"
          y="229"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Bounding boxes &amp; class labels
        </text>
        <text
          x="46"
          y="245"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Cropped-ROI segmentation masks
        </text>
        <text
          x="46"
          y="261"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          17-keypoint skeletons &amp; joint angle arcs
        </text>
        <text
          x="46"
          y="279"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono), monospace"
        >
          lib/yolo/render.ts
        </text>
      </g>

      <g>
        <text
          x="372"
          y="88"
          textAnchor="middle"
          fill="var(--primary)"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="var(--font-mono), monospace"
        >
          postMessage
        </text>
        <line
          x1="292"
          y1="102"
          x2="450"
          y2="102"
          stroke="var(--primary)"
          strokeWidth="1.75"
          markerEnd="url(#arch-arrow-primary)"
        />
        <text
          x="372"
          y="120"
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          RGBA ArrayBuffer
        </text>
        <text
          x="372"
          y="134"
          textAnchor="middle"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          zero-copy transfer
        </text>

        <text
          x="372"
          y="230"
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          Detections &amp; Masks
        </text>
        <line
          x1="450"
          y1="244"
          x2="292"
          y2="244"
          stroke="var(--status-ready)"
          strokeWidth="1.75"
          markerEnd="url(#arch-arrow-ready)"
        />
        <text
          x="372"
          y="262"
          textAnchor="middle"
          fill="var(--foreground)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          Mask Uint8Clamped
        </text>
        <text
          x="372"
          y="276"
          textAnchor="middle"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          + inference latency (ms)
        </text>
      </g>

      <g>
        <rect
          x="442"
          y="16"
          width="422"
          height="292"
          rx="16"
          fill="var(--card)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <circle cx="462" cy="40" r="4" fill="var(--status-segment)" />
        <text
          x="474"
          y="44"
          fill="var(--foreground)"
          fontSize="13"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          Inference Web Worker
        </text>
        <text
          x="848"
          y="44"
          textAnchor="end"
          fill="var(--muted-foreground)"
          fontSize="11"
          fontFamily="var(--font-sans), sans-serif"
        >
          Off-Main-Thread Compute
        </text>

        <rect
          x="458"
          y="60"
          width="390"
          height="58"
          rx="12"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="472"
          y="81"
          fill="var(--foreground)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          TypeScript Preprocessor
        </text>
        <text
          x="834"
          y="81"
          textAnchor="end"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono), monospace"
        >
          zero OpenCV.js
        </text>
        <text
          x="472"
          y="101"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Bilinear resize &amp; Float32 normalize (auto NCHW or NHWC)
        </text>

        <line
          x1="653"
          y1="118"
          x2="653"
          y2="134"
          stroke="var(--muted-foreground)"
          strokeWidth="1.25"
          markerEnd="url(#arch-arrow-muted)"
        />

        <rect
          x="458"
          y="138"
          width="390"
          height="82"
          rx="12"
          fill="var(--background)"
          stroke="var(--primary)"
          strokeWidth="1.5"
        />
        <text
          x="472"
          y="158"
          fill="var(--foreground)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-mono), monospace"
        >
          @litertjs/core Runtime
        </text>
        <text
          x="834"
          y="158"
          textAnchor="end"
          fill="var(--primary)"
          fontSize="10"
          fontWeight="600"
          fontFamily="var(--font-mono), monospace"
        >
          .tflite FlatBuffer
        </text>

        <rect
          x="472"
          y="169"
          width="176"
          height="39"
          rx="8"
          fill="var(--muted)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <circle cx="485" cy="183" r="3.5" fill="var(--status-ready)" />
        <text
          x="495"
          y="186"
          fill="var(--foreground)"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          WebGPU (FP16)
        </text>
        <text
          x="482"
          y="200"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Default GPU accelerator
        </text>

        <rect
          x="658"
          y="169"
          width="176"
          height="39"
          rx="8"
          fill="var(--muted)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <circle cx="671" cy="183" r="3.5" fill="var(--status-segment)" />
        <text
          x="681"
          y="186"
          fill="var(--foreground)"
          fontSize="10.5"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          XNNPACK WASM
        </text>
        <text
          x="668"
          y="200"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          JSPI fallback, no COOP/COEP
        </text>

        <line
          x1="653"
          y1="220"
          x2="653"
          y2="234"
          stroke="var(--muted-foreground)"
          strokeWidth="1.25"
          markerEnd="url(#arch-arrow-muted)"
        />

        <rect
          x="458"
          y="238"
          width="390"
          height="54"
          rx="12"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="472"
          y="258"
          fill="var(--foreground)"
          fontSize="12"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          TypeScript Postprocessor
        </text>
        <text
          x="834"
          y="258"
          textAnchor="end"
          fill="var(--muted-foreground)"
          fontSize="9.5"
          fontFamily="var(--font-mono), monospace"
        >
          lib/yolo/postprocess.ts
        </text>
        <text
          x="472"
          y="277"
          fill="var(--muted-foreground)"
          fontSize="10.5"
          fontFamily="var(--font-sans), sans-serif"
        >
          Class-aware NMS, cropped-ROI masks &amp; 17-keypoint decode
        </text>
      </g>

      <line
        x1="159"
        y1="336"
        x2="159"
        y2="312"
        stroke="var(--muted-foreground)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
        markerEnd="url(#arch-arrow-muted)"
      />
      <line
        x1="653"
        y1="336"
        x2="653"
        y2="312"
        stroke="var(--muted-foreground)"
        strokeWidth="1.25"
        strokeDasharray="3 3"
        markerEnd="url(#arch-arrow-muted)"
      />

      <g>
        <rect
          x="16"
          y="338"
          width="848"
          height="82"
          rx="16"
          fill="var(--card)"
          stroke="var(--border)"
          strokeWidth="1"
        />

        <rect
          x="32"
          y="352"
          width="254"
          height="54"
          rx="10"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="46"
          y="372"
          fill="var(--foreground)"
          fontSize="11.5"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          localStorage Metadata
        </text>
        <text
          x="46"
          y="391"
          fill="var(--muted-foreground)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          yolo-litert-custom-models
        </text>

        <rect
          x="306"
          y="352"
          width="542"
          height="54"
          rx="10"
          fill="var(--background)"
          stroke="var(--border)"
          strokeWidth="1"
        />
        <text
          x="320"
          y="372"
          fill="var(--foreground)"
          fontSize="11.5"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          Browser Cache API &amp; Static WASM Assets
        </text>
        <text
          x="834"
          y="372"
          textAnchor="end"
          fill="var(--status-ready)"
          fontSize="10"
          fontWeight="600"
          fontFamily="var(--font-sans), sans-serif"
        >
          100% local execution
        </text>
        <text
          x="320"
          y="391"
          fill="var(--muted-foreground)"
          fontSize="10"
          fontFamily="var(--font-mono), monospace"
        >
          yolo-litert-models-v1 (.tflite weights) + public/wasm/ (LiteRT WASM)
        </text>
      </g>
    </svg>
  );
}
