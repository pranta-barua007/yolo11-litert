# YOLO11 LiteRT

Real-time YOLO11 object detection, instance segmentation, and pose estimation running locally in your browser with Google `@litertjs/core`. Built on Next.js 16 with Turbopack, React 19, Tailwind CSS v4, and Base UI shadcn components with no webpack and no OpenCV.js.

## Features

- **Workspace (`/`)**: Run YOLO11 on uploaded photos, sample scenes, or a live webcam stream. Switch between WebGPU (FP16 precision) and XNNPACK WASM, tune confidence live, inspect 17 COCO pose keypoints, export composite PNGs, and upload custom `.tflite` models with automatic Ultralytics metadata extraction.
- **FormCheck AI (`/apps/formcheck`)**: Track real-time squat, push-up, and shoulder press repetitions with joint angle overlays and phase-gated form cues powered by `yolo11n-pose.tflite`.
- **Documentation (`/about`, `/guide`)**: Architecture overview, model table, export commands, and customization paths rendered as static React Server Components.

## Prerequisites

- [Bun](https://bun.sh) 1.3 or newer (this repository uses `bun@1.4.2`).
- Optional, for exporting custom `.tflite` models: [uv](https://docs.astral.sh/uv/) and Python 3.12.

## Project setup

Follow these steps to install dependencies, restore agent skills, and start the development server.

1. Clone the repository and open the directory.

```bash
git clone https://github.com/pranta-barua007/yolo11-litert.git
cd yolo11-litert
```

2. Install JavaScript dependencies with Bun.

```bash
bun install
```

3. Restore the project agent skills from `skills-lock.json`.

```bash
bunx --bun skills install
```

4. Start the local development server. The `predev` hook copies `@litertjs/core` WASM files into `public/wasm/` automatically.

```bash
bun run dev
```

5. Open `http://localhost:3000` in your browser.

## Agent skills

The `.agents/skills/` directory is ignored in `.gitignore` so third-party skill files are not duplicated in Git history. The pinned commits and hashes live in `skills-lock.json`.

Run `bunx --bun skills install` after cloning or whenever `skills-lock.json` changes to restore all 5 project skills into `.agents/skills/`:

- `shadcn` (`shadcn-ui/ui`)
- `vercel-react-best-practices` (`vercel-labs/agent-skills`)
- `web-design-guidelines` (`vercel-labs/agent-skills`)
- `frontend-design` (`anthropics/skills`)
- `clean-code-principles` (`AsyrafHussin/agent-skills`)

To add another project skill and update `skills-lock.json`, run:

```bash
bunx --bun skills add <owner/repo> --skill <name> -p
```

## Scripts

| Command | Purpose |
| --- | --- |
| `bun run dev` | Sync LiteRT WASM assets and start Next.js Turbopack dev server. |
| `bun run build` | Sync LiteRT WASM assets and build the static export into `out/`. |
| `bun run sync:wasm` | Copy `node_modules/@litertjs/core/wasm/` into `public/wasm/`. |
| `bun test` | Run unit tests for `lib/yolo/` and `lib/litert/` (33 tests). |
| `bun run lint` | Run ESLint with `eslint-config-next`, React Compiler rules, and `@shadcn/lint`. |
| `bunx --no-install tsc --noEmit` | Run strict TypeScript type checking. |

## Bundled models and custom exports

Three FP32 Ultralytics YOLO11 LiteRT models ship in `public/models/`:

| Model | File | Size | Capabilities |
| --- | --- | --- | --- |
| YOLO11 Nano Seg | `public/models/yolo11n-seg.tflite` | 11.24 MiB | Detection, Instance Segmentation (80 COCO classes) |
| YOLO11 Nano Pose | `public/models/yolo11n-pose.tflite` | 11.32 MiB | Detection, 17-Keypoint Pose (`person`) |
| YOLO11 Small | `public/models/yolo11s.tflite` | 36.30 MiB | Detection (80 COCO classes) |

The runtime detects input dimensions, NCHW or NHWC layout, segmentation proto layout, output order, and normalized or pixel coordinate scales from each loaded `.tflite` file. Custom uploads require `float32` input and output tensors.

To export another Ultralytics YOLO11 model to `.tflite`, run:

```bash
uv run --with "ultralytics[export-litert]" python -c "from ultralytics import YOLO; YOLO('yolo11n-seg.pt').export(format='litert', imgsz=640)"
```

## Deploy to GitHub Pages

The workflow in `.github/workflows/deploy.yml` installs dependencies with Bun, sets `NEXT_PUBLIC_BASE_PATH` from the repository name, runs `bun run build`, and deploys `./out` to GitHub Pages on pushes to `main`.

1. Open repository **Settings**, then **Pages**.
2. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Push to `main` or trigger the **Deploy to GitHub Pages** workflow manually.

To preview a subpath export locally before pushing, run:

```bash
NEXT_PUBLIC_BASE_PATH=/yolo11-litert bun run build
```
