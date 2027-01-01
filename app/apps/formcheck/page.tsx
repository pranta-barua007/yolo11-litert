import type { Metadata } from "next";
import { FormCheckClient } from "@/features/formcheck/components/formcheck-client";

export const metadata: Metadata = {
  title: "FormCheck AI",
  description:
    "Real-time gym-trainer with per-exercise pose validation, single-athlete tracking, visual setup guides, live coaching cues, and recorded workout video analysis running locally in your browser.",
};

export default function FormCheckPage() {
  return <FormCheckClient />;
}
