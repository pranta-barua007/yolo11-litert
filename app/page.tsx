import type { Metadata } from "next";
import { WorkspaceClient } from "@/components/workspace/workspace-client";

export const metadata: Metadata = {
  title: "Workspace",
};

export default function WorkspacePage() {
  return <WorkspaceClient />;
}
