import type { ComponentType } from "react";
import type { ExerciseId } from "@/features/formcheck/lib/types";
import { PushupDiagram } from "./pushup-diagram";
import { ShoulderPressDiagram } from "./shoulder-press-diagram";
import { SquatDiagram } from "./squat-diagram";

export const EXERCISE_POSTURE_DIAGRAMS: Readonly<
  Record<ExerciseId, ComponentType>
> = {
  squat: SquatDiagram,
  pushup: PushupDiagram,
  shoulder_press: ShoulderPressDiagram,
};
