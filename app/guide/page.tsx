import type { Metadata } from "next";
import Link from "next/link";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowRight01Icon,
  Camera01Icon,
  CheckmarkCircle02Icon,
  CodeIcon,
  CpuIcon,
  Dumbbell01Icon,
  InformationCircleIcon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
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
import {
  CodeBlock,
  CodeBlockActions,
  CodeBlockContent,
  CodeBlockCopyButton,
  CodeBlockHeader,
  CodeBlockTitle,
} from "@/components/ui/code-block";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const metadata: Metadata = {
  title: "Guide",
  description:
    "Step-by-step instructions for using the YOLO11 LiteRT workspace, uploading custom .tflite models, exporting from Ultralytics, developing locally, and troubleshooting.",
};

const SECTIONS = [
  { id: "using-the-app", label: "Using the App" },
  { id: "custom-models", label: "Custom Models" },
  { id: "exporting-yolo11", label: "Exporting YOLO11" },
  { id: "developer-setup", label: "Developer Setup" },
  { id: "troubleshooting", label: "Troubleshooting" },
] as const;

const WORKSPACE_STEPS = [
  {
    title: "Select a model and accelerator",
    detail:
      "Open the Workspace and choose YOLO11 Nano Seg (11.2\u00A0MiB), YOLO11 Nano Pose (11.3\u00A0MiB), or YOLO11 Small (36.3\u00A0MiB). The runtime starts on WebGPU (FP16) and caches weights locally in yolo-litert-models-v1 after the first download.",
  },
  {
    title: "Load an image, sample, or webcam feed",
    detail:
      "Upload a local photo, pick one of the four built-in sample scenes, or start your live camera stream. Frames stay on your device for preprocessing, inference, and rendering.",
  },
  {
    title: "Adjust confidence and IoU thresholds",
    detail:
      "Move the Score threshold slider (default 0.55) to filter low-confidence boxes and the IoU threshold slider (default 0.25) to control overlap suppression. Results update immediately without reloading the model.",
  },
  {
    title: "Inspect detections and pose keypoints",
    detail:
      "Click a detection in the results panel to isolate its bounding box and dim other items on the canvas. When running YOLO11 Nano Pose, select individual joints from the 17-keypoint skeleton to inspect their coordinates and scores.",
  },
  {
    title: "Export the annotated PNG",
    detail:
      "Select Export PNG to download a composite image containing the source frame together with rendered bounding boxes, segmentation masks, and pose skeletons.",
  },
] as const;

const CUSTOM_MODEL_STEPS = [
  {
    title: "Open Add Custom Model",
    detail:
      "In the Workspace model menu, open the Add Custom Model dialog and choose a local .tflite file exported with float32 inputs and outputs.",
  },
  {
    title: "Verify automatic Ultralytics metadata detection",
    detail:
      "When your file comes from Ultralytics export, extractUltralyticsMetadata reads the embedded ZIP metadata.json (or temp_meta.txt) directly in the browser and fills in the class list automatically.",
  },
  {
    title: "Enter classes manually if metadata is absent",
    detail:
      "Provide a comma-separated list (helmet, vest), a JSON array ([\"helmet\", \"vest\"]), or a JSON index map ({\"0\": \"helmet\", \"1\": \"vest\"}). Input layout (NCHW or NHWC) and vision task (detect, segment, or pose) are detected from the tensor shapes at load time.",
  },
  {
    title: "Save for local reuse",
    detail:
      "The browser stores the binary weights in the Cache API (yolo-litert-models-v1) and saves the catalog entry in localStorage (yolo-litert-custom-models). Custom models stay available across reloads and never leave your device.",
  },
] as const;

const EXPORT_CLI_SNIPPET = `uv run --with "ultralytics[export-litert]" python -c 'from ultralytics import YOLO; YOLO("yolo11n-seg.pt").export(format="litert", imgsz=640)'`;

const EXPORT_PYTHON_SNIPPET = `from ultralytics import YOLO

# Replace with yolo11s.pt, yolo11n-pose.pt, or your fine-tuned .pt checkpoint
model = YOLO("yolo11n-seg.pt")
exported_path = model.export(format="litert", imgsz=640)
print(f"Exported LiteRT model: {exported_path}")`;

const DEV_COMMANDS_SNIPPET = `# Install packages with Bun
bun install

# Start the Next.js 16 Turbopack dev server (runs sync:wasm automatically)
bun run dev

# Build for production (runs sync:wasm automatically)
bun run build

# Run unit tests and ESLint checks
bun test
bun run lint`;

const CUSTOMIZATION_MAP = [
  {
    file: "lib/yolo/catalog.ts",
    role: "Built-in model catalog, input tensor layout detection, and task inference",
    change:
      "Register new bundled .tflite files in BUILT_IN_MODELS or change default thresholds.",
  },
  {
    file: "lib/yolo/formcheck.ts",
    role: "Exercise definitions, joint angle triplets, rep thresholds, and posture rules",
    change:
      "Add workouts to EXERCISES or tune depth and extension angle limits.",
  },
  {
    file: "lib/litert/engine.ts",
    role: "@litertjs/core initialization, WebGPU and XNNPACK WASM fallback, and inference calls",
    change:
      "Customize WASM asset paths, accelerator selection, or warmup telemetry.",
  },
  {
    file: "lib/yolo/postprocess.ts",
    role: "Class-aware NMS, normalized/pixel scaling, and cropped-ROI mask synthesis",
    change:
      "Adjust mask probability thresholds, overlay alpha, or custom output decoders.",
  },
  {
    file: "lib/yolo/tflite-metadata.ts",
    role: "Browser-native ZIP reader for Ultralytics metadata.json inside .tflite files",
    change: "Parse additional custom metadata keys from uploaded archives.",
  },
] as const;

export default function GuidePage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 lg:flex-row lg:items-start lg:gap-14 lg:py-14">
      <aside className="hidden w-48 shrink-0 lg:sticky lg:top-24 lg:block">
        <nav aria-label="Guide sections" className="flex flex-col gap-3">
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
          aria-label="Guide sections"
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

        <header className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <h1 className="text-3xl font-semibold tracking-tight text-balance text-foreground sm:text-4xl">
              YOLO11 LiteRT guide
            </h1>
            <p className="max-w-[68ch] text-base leading-relaxed text-muted-foreground">
              Follow these workflows to run detection, segmentation, and pose
              estimation in the browser, load your own{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1.5 py-0.5 font-mono text-sm text-foreground"
              >
                .tflite
              </code>{" "}
              weights, export Ultralytics models, and customize the codebase.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/" className={buttonVariants({ variant: "default" })}>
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
              href="/about"
              className={buttonVariants({ variant: "ghost" })}
            >
              Architecture Overview
            </Link>
          </div>
        </header>

        <Separator />

        <section id="using-the-app" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Using the app
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              The application includes a general vision Workspace at{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                /
              </code>{" "}
              and a dedicated pose workout coach at{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                /apps/formcheck
              </code>
              .
            </p>
          </div>

          <ol className="flex flex-col divide-y divide-border border-y border-border">
            {WORKSPACE_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:gap-5"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-xs font-semibold tabular-nums text-secondary-foreground">
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h3 className="text-base font-medium text-foreground">
                    {step.title}
                  </h3>
                  <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <Card size="sm">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>FormCheck AI workout tracking</CardTitle>
                <Badge variant="secondary">YOLO11 Nano Pose</Badge>
              </div>
              <CardDescription>
                Real-time repetition counting and joint-angle coaching in your
                browser.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                Open{" "}
                <Link
                  href="/apps/formcheck"
                  className="font-medium text-foreground underline underline-offset-4 hover:text-primary focus-visible:rounded-sm focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30"
                >
                  FormCheck AI
                </Link>
                , choose <strong>Squat</strong>, <strong>Push-up</strong>, or{" "}
                <strong>Shoulder Press</strong>, and frame your side profile in
                the camera. The pose state machine computes primary and
                secondary joint angles from the 17 COCO keypoints, draws live
                angle arcs on the canvas, counts completed reps across{" "}
                <code translate="no" className="font-mono text-xs">
                  down
                </code>{" "}
                and{" "}
                <code translate="no" className="font-mono text-xs">
                  up
                </code>{" "}
                phases, and scores form quality per repetition.
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <Link
                  href="/apps/formcheck"
                  className={buttonVariants({ variant: "outline", size: "sm" })}
                >
                  <HugeiconsIcon
                    icon={Dumbbell01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  Launch FormCheck AI
                </Link>
              </div>
            </CardContent>
          </Card>
        </section>

        <Separator />

        <section id="custom-models" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Loading custom .tflite models
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Test your own fine-tuned YOLO11 detection, segmentation, or pose
              models directly from disk without rebuilding the web app.
            </p>
          </div>

          <ol className="flex flex-col divide-y divide-border border-y border-border">
            {CUSTOM_MODEL_STEPS.map((step, index) => (
              <li
                key={step.title}
                className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:gap-5"
              >
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-xs font-semibold tabular-nums text-secondary-foreground">
                  {index + 1}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <h3 className="text-base font-medium text-foreground">
                    {step.title}
                  </h3>
                  <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
                    {step.detail}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <Alert>
            <HugeiconsIcon
              icon={Upload01Icon}
              strokeWidth={2}
              aria-hidden="true"
            />
            <AlertTitle>Tensor contract for custom uploads</AlertTitle>
            <AlertDescription>
              Custom{" "}
              <code translate="no" className="font-mono text-xs">
                .tflite
              </code>{" "}
              models must use batch size 1, 3 RGB input channels (
              <code translate="no" className="font-mono text-xs">
                [1, 3, H, W]
              </code>{" "}
              or{" "}
              <code translate="no" className="font-mono text-xs">
                [1, H, W, 3]
              </code>
              ), standard YOLO11 3D detection outputs (plus optional 4D mask
              prototypes for segmentation), and{" "}
              <code translate="no" className="font-mono text-xs">
                float32
              </code>{" "}
              input and output tensors.
            </AlertDescription>
          </Alert>
        </section>

        <Separator />

        <section id="exporting-yolo11" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Exporting YOLO11 to LiteRT
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Export standard or custom Ultralytics YOLO11 checkpoints to{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground"
              >
                .tflite
              </code>{" "}
              with the{" "}
              <code
                translate="no"
                className="rounded bg-muted px-1 py-0.5 font-mono text-xs text-foreground"
              >
                litert
              </code>{" "}
              target. Running through{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                uv
              </code>{" "}
              installs the export dependencies in an ephemeral environment.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <CodeBlock>
              <CodeBlockHeader>
                <CodeBlockTitle>
                  <HugeiconsIcon
                    icon={CodeIcon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  One-line export with uv
                </CodeBlockTitle>
                <CodeBlockActions>
                  <CodeBlockCopyButton value={EXPORT_CLI_SNIPPET} />
                </CodeBlockActions>
              </CodeBlockHeader>
              <CodeBlockContent wrap>{EXPORT_CLI_SNIPPET}</CodeBlockContent>
            </CodeBlock>

            <CodeBlock>
              <CodeBlockHeader>
                <CodeBlockTitle>
                  <HugeiconsIcon
                    icon={CodeIcon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                  export_litert.py
                </CodeBlockTitle>
                <CodeBlockActions>
                  <CodeBlockCopyButton value={EXPORT_PYTHON_SNIPPET} />
                </CodeBlockActions>
              </CodeBlockHeader>
              <CodeBlockContent lineNumbers>
                {EXPORT_PYTHON_SNIPPET}
              </CodeBlockContent>
            </CodeBlock>
          </div>

          <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
            Run the script with{" "}
            <code
              translate="no"
              className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-foreground"
            >
              uv run --with &quot;ultralytics[export-litert]&quot; python
              export_litert.py
            </code>
            . Ultralytics appends{" "}
            <code translate="no" className="font-mono text-xs text-foreground">
              metadata.json
            </code>{" "}
            to the exported{" "}
            <code translate="no" className="font-mono text-xs text-foreground">
              .tflite
            </code>{" "}
            file so the Add Custom Model dialog detects your class names
            automatically.
          </p>
        </section>

        <Separator />

        <section id="developer-setup" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Developer setup
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              The project uses Bun, Next.js 16 Turbopack, and React 19. Both{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                predev
              </code>{" "}
              and{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                prebuild
              </code>{" "}
              run{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                bun run sync:wasm
              </code>{" "}
              to copy LiteRT WASM binaries from{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                node_modules/@litertjs/core/wasm
              </code>{" "}
              into{" "}
              <code translate="no" className="font-mono text-xs text-foreground">
                public/wasm/
              </code>
              .
            </p>
          </div>

          <CodeBlock>
            <CodeBlockHeader>
              <CodeBlockTitle>
                <HugeiconsIcon
                  icon={CheckmarkCircle02Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
                Local development commands
              </CodeBlockTitle>
              <CodeBlockActions>
                <CodeBlockCopyButton value={DEV_COMMANDS_SNIPPET} />
              </CodeBlockActions>
            </CodeBlockHeader>
            <CodeBlockContent>{DEV_COMMANDS_SNIPPET}</CodeBlockContent>
          </CodeBlock>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Customization file map</CardTitle>
              <CardDescription>
                Primary modules for extending bundled models, workout exercises,
                and inference behavior.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>File</TableHead>
                    <TableHead>Responsibility</TableHead>
                    <TableHead>Common edits</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {CUSTOMIZATION_MAP.map((entry) => (
                    <TableRow key={entry.file}>
                      <TableCell
                        translate="no"
                        className="font-mono text-xs font-medium text-foreground"
                      >
                        {entry.file}
                      </TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {entry.role}
                      </TableCell>
                      <TableCell className="whitespace-normal text-muted-foreground">
                        {entry.change}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </section>

        <Separator />

        <section id="troubleshooting" className="flex flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance text-foreground">
              Troubleshooting
            </h2>
            <p className="max-w-[68ch] text-sm leading-relaxed text-muted-foreground">
              Most runtime errors come from missing browser hardware permissions
              or exporting integer-quantized input tensors.
            </p>
          </div>

          <div className="flex flex-col gap-4">
            <Alert>
              <HugeiconsIcon
                icon={CpuIcon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <AlertTitle>WebGPU falls back to XNNPACK WASM</AlertTitle>
              <AlertDescription>
                When a browser lacks WebGPU support or hardware acceleration is
                disabled, LiteRT.js switches to XNNPACK WASM automatically (with
                JSPI when supported and no COOP or COEP headers needed). To
                enable GPU acceleration, turn on hardware acceleration in your
                browser settings and load the app on HTTPS or{" "}
                <code translate="no" className="font-mono text-xs">
                  localhost
                </code>
                .
              </AlertDescription>
            </Alert>

            <Alert>
              <HugeiconsIcon
                icon={Camera01Icon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <AlertTitle>Camera fails to open or permission is denied</AlertTitle>
              <AlertDescription>
                Browsers allow{" "}
                <code translate="no" className="font-mono text-xs">
                  getUserMedia
                </code>{" "}
                only on secure origins (HTTPS or{" "}
                <code translate="no" className="font-mono text-xs">
                  http://localhost
                </code>
                ). Grant camera permission in the address bar and close other
                browser tabs or conferencing apps that hold an exclusive lock on
                your webcam.
              </AlertDescription>
            </Alert>

            <Alert variant="destructive">
              <HugeiconsIcon
                icon={InformationCircleIcon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <AlertTitle>
                Quantized int8 or uint8 .tflite model rejected
              </AlertTitle>
              <AlertDescription>
                Models whose input or output tensors use integer quantization
                cannot consume the normalized{" "}
                <code translate="no" className="font-mono text-xs">
                  float32
                </code>{" "}
                RGB buffer. Re-export your checkpoint with{" "}
                <code translate="no" className="font-mono text-xs">
                  YOLO(&quot;model.pt&quot;).export(format=&quot;litert&quot;,
                  imgsz=640)
                </code>{" "}
                and leave{" "}
                <code translate="no" className="font-mono text-xs">
                  int8
                </code>{" "}
                disabled. WebGPU runs internal operations at FP16 precision
                automatically.
              </AlertDescription>
            </Alert>
          </div>
        </section>
      </div>
    </div>
  );
}
