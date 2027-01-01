import { HugeiconsIcon } from "@hugeicons/react";
import {
  Camera01Icon,
  Cancel01Icon,
  StopIcon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import { CameraSelect, getRealCameras } from "@/components/camera-select";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { AudioModeToggleGroup } from "@/features/formcheck/components/audio-mode-toggle";
import { ExercisePicker } from "@/features/formcheck/components/exercise-picker";
import type { AudioCapabilities } from "@/features/formcheck/lib/audio";
import type { AudioMode, ExerciseId } from "@/features/formcheck/lib/types";
import type { CameraDevice } from "@/hooks/use-camera";

export interface MobileExerciseDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  selectedExerciseId: ExerciseId | null;
  onSelectExercise: (exerciseId: ExerciseId) => void;
  onOpenGuide: (exerciseId: ExerciseId) => void;
}

export function MobileExerciseDrawer({
  open,
  onOpenChange,
  selectedExerciseId,
  onSelectExercise,
  onOpenGuide,
}: MobileExerciseDrawerProps) {
  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="text-balance">Choose Exercise</DrawerTitle>
          <DrawerDescription className="text-pretty">
            Pick a movement or open its setup guide before starting your set.
          </DrawerDescription>
        </DrawerHeader>
        <div className="overflow-y-auto overscroll-contain px-4 pt-3 pb-5">
          <ExercisePicker
            embedded
            selectedExerciseId={selectedExerciseId}
            onSelectExercise={(exerciseId) => {
              onSelectExercise(exerciseId);
              onOpenChange(false);
            }}
            onOpenGuide={(exerciseId) => {
              onOpenChange(false);
              onOpenGuide(exerciseId);
            }}
          />
        </div>
      </DrawerContent>
    </Drawer>
  );
}

export interface MobileSettingsDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  audioMode: AudioMode;
  audioCapabilities: AudioCapabilities;
  onAudioModeChange: (mode: AudioMode) => void;
  cameras: readonly CameraDevice[];
  selectedDeviceId: string;
  onSelectCamera: (deviceId: string) => void;
  onRefreshCameras?: (requestPermission?: boolean) => Promise<CameraDevice[]>;
  mirrored: boolean;
  onToggleMirror: () => void;
  mediaSourceKind: "none" | "camera" | "file";
  isModelError: boolean;
  onStartCamera: () => void;
  onStopCamera: () => void;
  onUploadVideo: () => void;
  onCloseVideo: () => void;
}

export function MobileSettingsDrawer({
  open,
  onOpenChange,
  audioMode,
  audioCapabilities,
  onAudioModeChange,
  cameras,
  selectedDeviceId,
  onSelectCamera,
  onRefreshCameras,
  mirrored,
  onToggleMirror,
  mediaSourceKind,
  isModelError,
  onStartCamera,
  onStopCamera,
  onUploadVideo,
  onCloseVideo,
}: MobileSettingsDrawerProps) {
  const realCameras = getRealCameras(cameras);

  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent>
        <DrawerHeader>
          <DrawerTitle className="text-balance">Session Settings</DrawerTitle>
          <DrawerDescription className="text-pretty">
            Configure audio coaching, camera input, and video controls.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 overflow-y-auto overscroll-contain px-4 pt-3 pb-5">
          <FieldGroup className="gap-4">
            <Field>
              <FieldTitle id="formcheck-audio-label">Audio Coaching</FieldTitle>
              <AudioModeToggleGroup
                value={audioMode}
                capabilities={audioCapabilities}
                onChange={onAudioModeChange}
                fullWidth
              />
            </Field>

            {realCameras.length > 0 ? (
              <Field>
                <FieldLabel htmlFor="formcheck-camera-select">
                  Camera Input
                </FieldLabel>
                <CameraSelect
                  id="formcheck-camera-select"
                  cameras={cameras}
                  selectedDeviceId={selectedDeviceId}
                  onSelectCamera={onSelectCamera}
                  onRefreshCameras={onRefreshCameras}
                  align="start"
                  ariaLabel="Select camera"
                  triggerClassName="w-full"
                />
              </Field>
            ) : null}

            <Field
              orientation="horizontal"
              className="rounded-2xl border border-border bg-muted/30 px-3.5 py-3"
            >
              <FieldContent>
                <FieldLabel htmlFor="formcheck-mirror-switch">
                  Mirror View
                </FieldLabel>
                <FieldDescription className="text-xs">
                  Flip preview horizontally like a gym mirror.
                </FieldDescription>
              </FieldContent>
              <Switch
                id="formcheck-mirror-switch"
                checked={mirrored}
                onCheckedChange={onToggleMirror}
              />
            </Field>
          </FieldGroup>

          <Separator />

          <div className="grid grid-cols-2 gap-2.5">
            {mediaSourceKind === "camera" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => {
                    onStopCamera();
                    onOpenChange(false);
                  }}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={StopIcon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Stop Camera</span>
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={isModelError}
                  onClick={() => {
                    onOpenChange(false);
                    onUploadVideo();
                  }}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={Upload01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Upload Video</span>
                </Button>
              </>
            ) : mediaSourceKind === "file" ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="lg"
                  onClick={() => {
                    onCloseVideo();
                    onOpenChange(false);
                  }}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={Cancel01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Close Video</span>
                </Button>

                <Button
                  type="button"
                  size="lg"
                  disabled={isModelError}
                  onClick={() => {
                    onOpenChange(false);
                    onStartCamera();
                  }}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={Camera01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Start Camera</span>
                </Button>
              </>
            ) : (
              <>
                <Button
                  type="button"
                  size="lg"
                  disabled={isModelError}
                  onClick={() => {
                    onOpenChange(false);
                    onStartCamera();
                  }}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={Camera01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Start Camera</span>
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={isModelError}
                  onClick={() => {
                    onOpenChange(false);
                    onUploadVideo();
                  }}
                  className="touch-manipulation"
                >
                  <HugeiconsIcon
                    icon={Upload01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  <span>Upload Video</span>
                </Button>
              </>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
