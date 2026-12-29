"use client";

import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowLeft01Icon,
  Download01Icon,
  Image01Icon,
} from "@hugeicons/core-free-icons";
import type { MediaMode } from "@/hooks/use-inference-pipeline";
import {
  COCO_KEYPOINT_GROUPS,
  COCO_KEYPOINT_NAMES,
  getClassColor,
} from "@/lib/yolo/coco-classes";
import { DEFAULT_KEYPOINT_CONFIDENCE } from "@/lib/yolo/constants";
import type { Detection } from "@/lib/yolo/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export interface DetectionsPanelProps {
  mode: MediaMode;
  detections: readonly Detection[];
  selectedDetectionIdx: number | null;
  selectedKeypointIdx: number | null;
  onSelectDetection: (idx: number | null) => void;
  onSelectKeypoint: (kpIdx: number | null) => void;
  onSaveComposite: () => void;
}

export function DetectionsPanel({
  mode,
  detections,
  selectedDetectionIdx,
  selectedKeypointIdx,
  onSelectDetection,
  onSelectKeypoint,
  onSaveComposite,
}: DetectionsPanelProps) {
  const [pinnedKeypoint, setPinnedKeypoint] = useState<{
    detectionIdx: number;
    keypointIdx: number;
  } | null>(null);

  const activePinnedKeypointIdx =
    pinnedKeypoint && pinnedKeypoint.detectionIdx === selectedDetectionIdx
      ? pinnedKeypoint.keypointIdx
      : null;

  const selectedDetection =
    selectedDetectionIdx !== null ? detections[selectedDetectionIdx] : null;
  const showPoseBreakdown = Boolean(
    selectedDetectionIdx !== null && selectedDetection?.keypoints
  );

  const handleToggleDetection = (idx: number) => {
    setPinnedKeypoint(null);
    onSelectDetection(selectedDetectionIdx === idx ? null : idx);
  };

  const handleBackToList = () => {
    setPinnedKeypoint(null);
    onSelectKeypoint(null);
    onSelectDetection(null);
  };

  const handleKeypointClick = (kpIdx: number) => {
    if (selectedDetectionIdx === null) return;
    const nextIdx = activePinnedKeypointIdx === kpIdx ? null : kpIdx;
    setPinnedKeypoint(
      nextIdx === null
        ? null
        : { detectionIdx: selectedDetectionIdx, keypointIdx: nextIdx }
    );
    onSelectKeypoint(nextIdx);
  };

  const handleKeypointHover = (kpIdx: number | null) => {
    if (kpIdx !== null) {
      onSelectKeypoint(kpIdx);
      return;
    }
    onSelectKeypoint(activePinnedKeypointIdx);
  };

  return (
    <Card
      size="sm"
      className="flex h-full min-h-[320px] flex-col gap-0 py-0 lg:min-h-0"
    >
      <CardHeader className="flex items-center justify-between gap-2 border-b border-border py-3 [.border-b]:pb-3">
        <CardTitle className="flex items-center gap-2 text-sm leading-none font-semibold">
          <span>Detections</span>
          <Badge variant="secondary" className="font-mono tabular-nums">
            {detections.length}
          </Badge>
        </CardTitle>
        <CardAction className="self-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={detections.length === 0}
            onClick={onSaveComposite}
          >
            <HugeiconsIcon
              icon={Download01Icon}
              strokeWidth={2}
              data-icon="inline-start"
              aria-hidden="true"
            />
            Save
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent className="flex min-h-0 flex-1 flex-col p-0">
        {detections.length === 0 ? (
          <Empty className="min-h-[260px] flex-1 border-0 p-6">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon
                  icon={Image01Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </EmptyMedia>
              <EmptyTitle className="text-base">
                {mode === "idle" ? "No media loaded" : "No detections yet"}
              </EmptyTitle>
              <EmptyDescription>
                {mode === "idle"
                  ? "Upload an image, choose a sample scene, or open your camera to start detection."
                  : "No objects passed the active confidence threshold. Lower the slider above to see more results."}
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : showPoseBreakdown && selectedDetection && selectedDetectionIdx !== null ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Back to detections list"
                  onClick={handleBackToList}
                >
                  <HugeiconsIcon
                    icon={ArrowLeft01Icon}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                </Button>
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium text-foreground">
                    <span className="font-mono tabular-nums text-muted-foreground">
                      #{selectedDetectionIdx + 1}
                    </span>{" "}
                    {selectedDetection.label}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    17-keypoint pose breakdown
                  </span>
                </div>
              </div>
              <Badge variant="secondary" className="shrink-0 font-mono tabular-nums">
                {(selectedDetection.score * 100).toFixed(1)}%
              </Badge>
            </div>

            <ScrollArea className="min-h-0 flex-1">
              <div className="flex flex-col gap-5 p-4">
                {COCO_KEYPOINT_GROUPS.map((group) => {
                  const groupColor = `rgb(${group.rgb[0]}, ${group.rgb[1]}, ${group.rgb[2]})`;
                  return (
                    <div key={group.id} className="flex flex-col gap-1.5">
                      <div className="flex items-center gap-2 px-1">
                        <span
                          aria-hidden="true"
                          className="h-3 w-1 rounded-full"
                          style={{ backgroundColor: groupColor }}
                        />
                        <h3 className="text-xs font-semibold text-muted-foreground">
                          {group.label}
                        </h3>
                      </div>

                      <div className="flex flex-col gap-1">
                        {group.indices.map((kpIdx) => {
                          const kp = selectedDetection.keypoints?.[kpIdx];
                          const score = kp?.score ?? 0;
                          const isConfident =
                            score > DEFAULT_KEYPOINT_CONFIDENCE;
                          const isSelected = selectedKeypointIdx === kpIdx;
                          const isPinned = activePinnedKeypointIdx === kpIdx;

                          return (
                            <button
                              key={kpIdx}
                              type="button"
                              aria-pressed={isPinned}
                              onMouseEnter={() => handleKeypointHover(kpIdx)}
                              onMouseLeave={() => handleKeypointHover(null)}
                              onFocus={() => handleKeypointHover(kpIdx)}
                              onBlur={() => handleKeypointHover(null)}
                              onClick={() => handleKeypointClick(kpIdx)}
                              className={cn(
                                "flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition-[background-color,border-color,color] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30",
                                isSelected
                                  ? "border-primary/40 bg-primary/10 text-foreground"
                                  : "border-transparent text-foreground hover:border-border hover:bg-muted/60"
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <span
                                  aria-hidden="true"
                                  className={cn(
                                    "size-2 shrink-0 rounded-full",
                                    isConfident ? "opacity-100" : "opacity-30"
                                  )}
                                  style={{ backgroundColor: groupColor }}
                                />
                                <span
                                  className={cn(
                                    "truncate",
                                    isSelected ? "font-semibold" : "font-medium"
                                  )}
                                >
                                  {COCO_KEYPOINT_NAMES[kpIdx]}
                                </span>
                              </span>
                              <span
                                className={cn(
                                  "shrink-0 font-mono tabular-nums",
                                  isConfident
                                    ? "text-foreground"
                                    : "text-muted-foreground"
                                )}
                              >
                                {kp ? `${Math.round(score * 100)}%` : "—"}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </ScrollArea>
          </div>
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            <Table>
              <TableHeader className="sticky top-0 z-10 bg-card/95 backdrop-blur-sm">
                <TableRow className="hover:bg-transparent">
                  <TableHead className="w-10 px-3">#</TableHead>
                  <TableHead className="px-3">Class</TableHead>
                  <TableHead className="px-3 text-right">Conf.</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {detections.map((det, idx) => {
                  const isSelected = selectedDetectionIdx === idx;
                  const isDimmed = selectedDetectionIdx !== null && !isSelected;

                  return (
                    <TableRow
                      key={`${det.id}-${idx}`}
                      tabIndex={0}
                      aria-selected={isSelected}
                      data-state={isSelected ? "selected" : undefined}
                      onClick={() => handleToggleDetection(idx)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          handleToggleDetection(idx);
                        }
                      }}
                      className={cn(
                        "cursor-pointer outline-none focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-inset",
                        isSelected && "bg-primary/10 hover:bg-primary/15",
                        isDimmed && "opacity-45 hover:opacity-100"
                      )}
                    >
                      <TableCell className="px-3 font-mono text-xs tabular-nums text-muted-foreground">
                        {idx + 1}
                      </TableCell>
                      <TableCell className="max-w-0 px-3">
                        <span className="flex min-w-0 items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-2.5 shrink-0 rounded-full"
                            style={{
                              backgroundColor: getClassColor(det.classIndex, 1),
                            }}
                          />
                          <span className="truncate font-medium text-foreground">
                            {det.label}
                          </span>
                          {det.keypoints ? (
                            <Badge variant="outline" className="shrink-0 font-mono text-[10px]">
                              Pose
                            </Badge>
                          ) : null}
                        </span>
                      </TableCell>
                      <TableCell className="px-3 text-right">
                        <Badge
                          variant={det.score >= 0.8 ? "default" : "secondary"}
                          className="font-mono tabular-nums"
                        >
                          {(det.score * 100).toFixed(1)}%
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
