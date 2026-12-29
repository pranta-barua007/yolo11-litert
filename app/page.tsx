import type { Metadata } from "next";
import { WorkspaceClient } from "@/components/workspace/workspace-client";

export const metadata: Metadata = {
  title: {
    absolute: "YOLO11 LiteRT | Browser Vision Workbench",
  },
  description:
    "Run YOLO11 object detection, instance segmentation, and pose estimation locally on images or live camera streams with WebGPU and WASM.",
};

export default function WorkspacePage() {
  return <WorkspaceClient />;
}
