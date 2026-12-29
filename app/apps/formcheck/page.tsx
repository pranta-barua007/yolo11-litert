import type { Metadata } from "next";
import { FormCheckClient } from "@/components/formcheck/formcheck-client";

export const metadata: Metadata = {
  title: "FormCheck AI",
  description:
    "Real-time exercise repetition counter, live joint angle overlay, and posture coaching powered by YOLO11 Nano Pose running locally in your browser.",
};

export default function FormCheckPage() {
  return <FormCheckClient />;
}
