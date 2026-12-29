import type { Metadata } from "next";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  ArrowUpRight01Icon,
  BookOpen01Icon,
  CodeIcon,
  CpuIcon,
  Dumbbell01Icon,
  File01Icon,
  InformationCircleIcon,
  Layers01Icon,
  SlidersHorizontalIcon,
  Target02Icon,
} from "@hugeicons/core-free-icons";
import { ArchitectureDiagram } from "@/components/architecture-diagram";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { BUILT_IN_MODELS } from "@/lib/yolo/catalog";
import type { BuiltInModelId, ModelCapability } from "@/lib/yolo/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "About",
  description:
    "Architecture, bundled YOLO11 LiteRT models, WebGPU FP16 and XNNPACK WASM runtime details, and attribution for the YOLO11 LiteRT browser workbench.",
};

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "tasks", label: "Tasks" },
  { id: "architecture", label: "Architecture" },
  { id: "stack", label: "Stack" },
  { id: "export-precision", label: "Export & Precision" },
  { id: "attribution", label: "Attribution" },
] as const;

const OVERVIEW_FACTS = [
  {
    label: "Runtime",
    value: "@litertjs/core",
    detail: "WebGPU FP16 + XNNPACK WASM",
  },
  {
    label: "Graph format",
    value: ".tflite",
    detail: "FlatBuffer float32 I/O",
  },
  {
    label: "Bundled models",
    value: "3 weights",
    detail: "11.2 to 36.3\u00A0MiB",
  },
  {
    label: "Execution",
    value: "100% local",
    detail: "Cache API + Web Worker",
  },
] as const;

const CAPABILITY_STYLES: Record<ModelCapability, string> = {
  D: "bg-status-ready text-status-ready-foreground",
  S: "bg-status-segment text-status-segment-foreground",
  P: "bg-status-pose text-status-pose-foreground",
  Q: "bg-status-warning text-status-warning-foreground",
};

const VISION_TASKS = [
  {
    code: "D" as const,
    title: "Object detection",
    summary:
      "Localizes objects with bounding boxes, class labels, and confidence scores across 80 COCO categories or any custom class list.",
    tensorDetail: "Decodes a 3D detection tensor with class-aware NMS.",
    models: "YOLO11 Small, YOLO11 Nano Seg, YOLO11 Nano Pose",
  },
  {
    code: "S" as const,
    title: "Instance segmentation",
    summary:
      "Synthesizes per-instance pixel masks inside each detected bounding box using bilinear interpolation over cropped prototype regions.",
    tensorDetail:
      "Combines 3D mask coefficients with a 4D prototype tensor (NCHW or NHWC).",
    models: "YOLO11 Nano Seg",
  },
  {
    code: "P" as const,
    title: "Pose estimation",
    summary:
      "Tracks 17 COCO human body keypoints and skeleton connections for interactive inspection and live joint-angle analysis in FormCheck AI.",
    tensorDetail:
      "Decodes 56 channels per anchor (box, person score, and 17 \u00D7 3 keypoints).",
    models: "YOLO11 Nano Pose",
  },
] as const;

const MODEL_SPECS: Record<
  BuiltInModelId,
  {
    filename: string;
    sizeMiB: string;
    inputShape: string;
    classesLabel: string;
  }
> = {
  "yolo11n-seg": {
    filename: "yolo11n-seg.tflite",
    sizeMiB: "11.2\u00A0MiB",
    inputShape: "NCHW [1, 3, 640, 640]",
    classesLabel: "80 COCO",
  },
  "yolo11n-pose": {
    filename: "yolo11n-pose.tflite",
    sizeMiB: "11.3\u00A0MiB",
    inputShape: "NCHW [1, 3, 640, 640]",
    classesLabel: "person",
  },
  yolo11s: {
    filename: "yolo11s.tflite",
    sizeMiB: "36.3\u00A0MiB",
    inputShape: "NCHW [1, 3, 640, 640]",
    classesLabel: "80 COCO",
  },
};

const STACK_ITEMS = [
  {
    icon: CpuIcon,
    name: "Google @litertjs/core (LiteRT.js)",
    role: "Inference engine",
    detail:
      "Runs .tflite FlatBuffer graphs on WebGPU with FP16 execution and falls back automatically to XNNPACK WASM using JSPI when available, with no COOP or COEP header requirements.",
  },
  {
    icon: Layers01Icon,
    name: "Next.js 16 Turbopack + Bun",
    role: "App framework & asset sync",
    detail:
      "Server Component routes paired with isolated client vision stages and zero webpack configuration. The Bun script scripts/sync-litert-wasm.ts copies LiteRT WASM binaries into public/wasm/ before dev and build.",
  },
  {
    icon: CodeIcon,
    name: "React 19 + React Compiler",
    role: "UI runtime",
    detail:
      "Compiles interactive workbench controls with turbopackRustReactCompiler so live camera telemetry, sliders, and inspection panels update without manual memoization boilerplate.",
  },
  {
    icon: Target02Icon,
    name: "Pure TypeScript vision pipeline",
    role: "Pre- and post-processing",
    detail:
      "Zero OpenCV.js dependency. Typed-array bilinear resizing, automatic NCHW and NHWC layout handling, class-aware NMS, cropped-ROI mask synthesis, and browser-native Ultralytics ZIP metadata parsing.",
  },
  {
    icon: SlidersHorizontalIcon,
    name: "Tailwind CSS v4 + Base UI shadcn/ui",
    role: "Design system",
    detail:
      "Semantic OKLCH color tokens shared across light and dark themes, accessible Base UI primitives, and Hugeicons stroke iconography.",
  },
] as const;

const ATTRIBUTIONS = [
  {
    name: "Ultralytics YOLO11",
    role: "Model architectures and LiteRT export toolchain",
    href: "https://docs.ultralytics.com/models/yolo11/",
    linkLabel: "docs.ultralytics.com",
  },
  {
    name: "Google AI Edge LiteRT.js",
    role: "Browser .tflite execution via @litertjs/core (WebGPU and XNNPACK WASM)",
    href: "https://ai.google.dev/edge/litert",
    linkLabel: "ai.google.dev/edge/litert",
  },
  {
    name: "Base UI & shadcn/ui",
    role: "Accessible unstyled React primitives and Tailwind CSS v4 component system",
    href: "https://ui.shadcn.com",
    linkLabel: "ui.shadcn.com",
  },
] as const;

export default function AboutPage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:gap-14 lg:py-14">
      <aside className="hidden w-48 shrink-0 lg:sticky lg:top-24 lg:block">
        <nav aria-label="About sections" className="flex flex-col gap-3">
          <p className="text-xs font-medium text-muted-foreground">
            On this page
          </p>
          <ul className="flex flex-col border-l border-border">
            {SECTIONS.map((section) => (
              <li key={section.id}>
                <a
                  href={`#${section.id}`}
                  className="-ml-px block border-l border-transparent py-1.5 pl-3 text-sm text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  {section.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-12">
        <nav
          aria-label="About sections"
          className="flex flex-wrap gap-1.5 lg:hidden"
        >
          {SECTIONS.map((section) => (
            <a
              key={section.id}
              href={`#${section.id}`}
              className="rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
            >
              {section.label}
            </a>
          ))}
        </nav>

        <section id="overview" className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
              Local YOLO11 vision inference in the browser
            </h1>
            <p className="max-w-[68ch] text-base leading-relaxed text-muted-foreground">
              YOLO11 LiteRT runs Ultralytics YOLO11{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground"
              >
                .tflite
              </code>{" "}
              models directly on your device with Google{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground"
              >
                @litertjs/core
              </code>
              . Inference runs on WebGPU at FP16 precision when available and
              falls back to XNNPACK WebAssembly with zero server calls and zero
              media uploads.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/"
              className={buttonVariants({ variant: "default" })}
            >
              Open Workspace
              <HugeiconsIcon
                icon={ArrowRight01Icon}
                strokeWidth={2}
                data-icon="inline-end"
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/apps/formcheck"
              className={buttonVariants({ variant: "outline" })}
            >
              <HugeiconsIcon
                icon={Dumbbell01Icon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Open FormCheck AI
            </Link>
            <Link
              href="/guide"
              className={buttonVariants({ variant: "ghost" })}
            >
              <HugeiconsIcon
                icon={BookOpen01Icon}
                strokeWidth={2}
                data-icon="inline-start"
                aria-hidden="true"
              />
              Read the Guide
            </Link>
          </div>

          <dl className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            {OVERVIEW_FACTS.map((fact) => (
              <div
                key={fact.label}
                className="flex min-w-0 flex-col gap-1 px-4 py-3.5"
              >
                <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                <dd
                  translate="no"
                  className="font-mono text-sm font-semibold tabular-nums text-foreground"
                >
                  {fact.value}
                </dd>
                <dd className="text-xs text-muted-foreground">{fact.detail}</dd>
              </div>
            ))}
          </dl>
        </section>

        <Separator />

        <section id="tasks" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Vision tasks and bundled models
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Each loaded graph is inspected automatically by{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground"
              >
                inferModelTask
              </code>{" "}
              to determine whether it outputs detection boxes, segmentation mask
              prototypes, or 17-keypoint human poses.
            </p>
          </div>

          <div className="flex flex-col divide-y divide-border border-y border-border">
            {VISION_TASKS.map((task) => (
              <div
                key={task.code}
                className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:gap-5"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-8 shrink-0 items-center justify-center rounded-xl font-mono text-xs font-semibold",
                    CAPABILITY_STYLES[task.code]
                  )}
                >
                  {task.code}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-medium text-foreground">
                      {task.title}
                    </h3>
                    <Badge variant="outline" className="font-mono">
                      Capability {task.code}
                    </Badge>
                  </div>
                  <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                    {task.summary}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {task.tensorDetail}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Bundled models: {task.models}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Bundled model weights</CardTitle>
              <CardDescription>
                Served directly from{" "}
                <code translate="no" className="font-mono text-xs">
                  public/models/
                </code>{" "}
                and cached locally after the first download.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Model</TableHead>
                    <TableHead>File</TableHead>
                    <TableHead>Tasks</TableHead>
                    <TableHead>Classes</TableHead>
                    <TableHead>Input tensor</TableHead>
                    <TableHead className="text-right">Size</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {BUILT_IN_MODELS.map((model) => {
                    const spec = MODEL_SPECS[model.id];
                    return (
                      <TableRow key={model.id}>
                        <TableCell className="font-medium text-foreground">
                          {model.label}
                        </TableCell>
                        <TableCell
                          translate="no"
                          className="font-mono text-xs text-muted-foreground"
                        >
                          {spec.filename}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            {model.capabilities.map((cap) => (
                              <span
                                key={cap}
                                className={cn(
                                  "inline-flex size-5 items-center justify-center rounded-md font-mono text-[11px] font-semibold",
                                  CAPABILITY_STYLES[cap]
                                )}
                              >
                                {cap}
                              </span>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="text-muted-foreground">
                          {spec.classesLabel}
                        </TableCell>
                        <TableCell
                          translate="no"
                          className="font-mono text-xs tabular-nums text-muted-foreground"
                        >
                          {spec.inputShape}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs tabular-nums text-foreground">
                          {spec.sizeMiB}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        <Separator />

        <section id="architecture" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Inference architecture
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Inference runs inside a dedicated Web Worker so camera rendering
              and interactive threshold adjustments stay responsive on the main
              thread. Pixel buffers and segmentation overlays cross the worker
              boundary as transferable buffers with zero copy overhead.
            </p>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Browser execution pipeline</CardTitle>
              <CardDescription>
                Main Thread UI and Canvas 2D compositor paired with an isolated
                LiteRT.js Web Worker and local browser caching.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <ArchitectureDiagram />
            </CardContent>
          </Card>

          <dl className="grid gap-6 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <dt className="text-sm font-medium text-foreground">
                Off-main-thread execution
              </dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">
                RGBA camera frames move to the worker as transferable{" "}
                <code translate="no" className="font-mono text-xs">
                  ArrayBuffer
                </code>{" "}
                payloads. The worker returns structured detections and
                transferable mask buffers for Canvas 2D compositing.
              </dd>
            </div>

            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <dt className="text-sm font-medium text-foreground">
                Cropped-ROI mask synthesis
              </dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">
                Instance segmentation multiplies prototype channels only within
                each kept detection box, then bilinearly upsamples that region
                to overlay resolution in pure TypeScript without OpenCV.js.
              </dd>
            </div>

            <div className="flex flex-col gap-1.5 border-t border-border pt-4">
              <dt className="text-sm font-medium text-foreground">
                Cache API + localStorage
              </dt>
              <dd className="text-sm leading-relaxed text-muted-foreground">
                Model weights live in the Browser Cache API under{" "}
                <code translate="no" className="font-mono text-xs">
                  yolo-litert-models-v1
                </code>
                . Custom model metadata and class lists live in{" "}
                <code translate="no" className="font-mono text-xs">
                  localStorage
                </code>{" "}
                under{" "}
                <code translate="no" className="font-mono text-xs">
                  yolo-litert-custom-models
                </code>{" "}
                rather than IndexedDB.
              </dd>
            </div>
          </dl>
        </section>

        <Separator />

        <section id="stack" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Technology stack
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Built on Next.js 16 Turbopack and Google LiteRT.js with pure
              TypeScript vision math and no OpenCV.js or webpack plugins.
            </p>
          </div>

          <dl className="flex flex-col divide-y divide-border border-y border-border">
            {STACK_ITEMS.map((item) => (
              <div
                key={item.name}
                className="flex flex-col gap-2 py-4 sm:flex-row sm:items-start sm:gap-6"
              >
                <dt className="flex shrink-0 items-center gap-2.5 sm:w-64">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground">
                    <HugeiconsIcon
                      icon={item.icon}
                      strokeWidth={2}
                      className="size-4"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span
                      translate="no"
                      className="text-sm font-medium text-foreground"
                    >
                      {item.name}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {item.role}
                    </span>
                  </span>
                </dt>
                <dd className="max-w-[65ch] text-sm leading-relaxed text-muted-foreground">
                  {item.detail}
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <Separator />

        <section id="export-precision" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Export format and numeric precision
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Bundled checkpoints are exported from Ultralytics YOLO11 with{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground"
              >
                format=&quot;litert&quot;
              </code>{" "}
              at{" "}
              <code
                translate="no"
                className="font-mono text-xs tabular-nums text-foreground"
              >
                640×640
              </code>
              . Graphs keep{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                float32
              </code>{" "}
              input and output tensors for clean typed-array transfer while
              WebGPU executes internal operators at FP16 precision for fast
              on-device throughput.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card size="sm">
              <CardHeader>
                <CardTitle>Automatic tensor layout handling</CardTitle>
                <CardDescription>
                  Works with both PyTorch-origin NCHW and TensorFlow-origin NHWC
                  exports.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
                <p>
                  <code
                    translate="no"
                    className="font-mono text-xs text-foreground"
                  >
                    detectInputSpec
                  </code>{" "}
                  inspects the 4D input tensor shape at model load time and
                  switches{" "}
                  <code
                    translate="no"
                    className="font-mono text-xs text-foreground"
                  >
                    rgbaToFloatTensor
                  </code>{" "}
                  between{" "}
                  <code translate="no" className="font-mono text-xs">
                    [1, 3, H, W]
                  </code>{" "}
                  and{" "}
                  <code translate="no" className="font-mono text-xs">
                    [1, H, W, 3]
                  </code>{" "}
                  without model-specific flags.
                </p>
              </CardContent>
            </Card>

            <Card size="sm">
              <CardHeader>
                <CardTitle>Normalized and pixel coordinate decode</CardTitle>
                <CardDescription>
                  Handles Ultralytics coordinate conventions across model
                  variants.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-2 text-sm leading-relaxed text-muted-foreground">
                <p>
                  <code
                    translate="no"
                    className="font-mono text-xs text-foreground"
                  >
                    postProcessYolo
                  </code>{" "}
                  inspects decoded box and keypoint ranges to scale normalized
                  outputs (0 to 1) or input-pixel outputs (0 to 640) accurately
                  to the canvas overlay dimensions.
                </p>
              </CardContent>
            </Card>
          </div>

          <Alert>
            <HugeiconsIcon
              icon={InformationCircleIcon}
              strokeWidth={2}
              aria-hidden="true"
            />
            <AlertTitle>Keep graph inputs and outputs in float32</AlertTitle>
            <AlertDescription>
              Integer-quantized (int8 or uint8) input and output tensors are not
              accepted by the float32 preprocessor. Export models with{" "}
              <code translate="no" className="font-mono text-xs">
                format=&quot;litert&quot;
              </code>{" "}
              and let WebGPU apply FP16 execution automatically. See{" "}
              <Link
                href="/guide#exporting-yolo11"
                className="focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
              >
                Exporting YOLO11
              </Link> in
              the Guide for the exact command.
            </AlertDescription>
          </Alert>
        </section>

        <Separator />

        <section id="attribution" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Attribution
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              YOLO11 LiteRT builds on open vision models, browser machine
              learning runtimes, and UI libraries maintained by the projects
              below.
            </p>
          </div>

          <ul className="flex flex-col divide-y divide-border border-y border-border">
            {ATTRIBUTIONS.map((item) => (
              <li
                key={item.name}
                className="flex flex-col justify-between gap-2 py-4 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-sm font-medium text-foreground">
                    {item.name}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {item.role}
                  </span>
                </div>
                <a
                  href={item.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "outline", size: "sm" }),
                    "w-fit shrink-0"
                  )}
                >
                  <HugeiconsIcon
                    icon={File01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  {item.linkLabel}
                  <HugeiconsIcon
                    icon={ArrowUpRight01Icon}
                    strokeWidth={2}
                    data-icon="inline-end"
                    aria-hidden="true"
                  />
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
