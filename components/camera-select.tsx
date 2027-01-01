import { HugeiconsIcon } from "@hugeicons/react";
import { Camera01Icon } from "@hugeicons/core-free-icons";
import type { CameraDevice } from "@/hooks/use-camera";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export function getRealCameras(
  cameras: readonly CameraDevice[]
): CameraDevice[] {
  return cameras.filter((camera) => camera.deviceId.length > 0);
}

export interface CameraSelectProps {
  cameras: readonly CameraDevice[];
  selectedDeviceId: string;
  onSelectCamera: (deviceId: string) => void;
  onRefreshCameras?: (requestPermission?: boolean) => Promise<CameraDevice[]>;
  id?: string;
  size?: "sm" | "default";
  align?: "start" | "center" | "end";
  showIcon?: boolean;
  showGroupLabel?: boolean;
  showEmptyPlaceholder?: boolean;
  ariaLabel?: string;
  triggerClassName?: string;
}

export function CameraSelect({
  cameras,
  selectedDeviceId,
  onSelectCamera,
  onRefreshCameras,
  id,
  size = "default",
  align = "start",
  showIcon = false,
  showGroupLabel = false,
  showEmptyPlaceholder = false,
  ariaLabel = "Select camera",
  triggerClassName,
}: CameraSelectProps) {
  const realCameras = getRealCameras(cameras);

  if (realCameras.length === 0 && !showEmptyPlaceholder) {
    return null;
  }

  const cameraItems: { value: string | null; label: string }[] =
    realCameras.length > 0
      ? realCameras.map((camera) => ({
          value: camera.deviceId,
          label: camera.label,
        }))
      : [
          {
            value: null,
            label: cameras.length > 0 ? "Default camera" : "No cameras found",
          },
        ];

  const selectedCameraValue =
    realCameras.length > 0
      ? realCameras.some((camera) => camera.deviceId === selectedDeviceId)
        ? selectedDeviceId
        : realCameras[0].deviceId
      : null;

  const handleOpenChange = (open: boolean) => {
    if (!open || !onRefreshCameras) return;
    const needsLabels =
      realCameras.length === 0 ||
      realCameras.every((camera) => !camera.hasLabel);
    if (needsLabels) {
      void onRefreshCameras(true);
    }
  };

  return (
    <Select
      items={cameraItems}
      value={selectedCameraValue}
      onOpenChange={onRefreshCameras ? handleOpenChange : undefined}
      onValueChange={(next) => {
        if (typeof next === "string" && next.length > 0) {
          onSelectCamera(next);
        }
      }}
    >
      <SelectTrigger
        id={id}
        size={size}
        aria-label={ariaLabel}
        className={triggerClassName}
      >
        {showIcon ? (
          <span className="flex min-w-0 flex-1 items-center gap-1.5 overflow-hidden">
            <HugeiconsIcon
              icon={Camera01Icon}
              strokeWidth={2}
              className="shrink-0 text-muted-foreground"
              aria-hidden="true"
            />
            <SelectValue className="block min-w-0 flex-1 truncate text-left" />
          </span>
        ) : (
          <SelectValue className="block min-w-0 flex-1 truncate text-left" />
        )}
      </SelectTrigger>
      <SelectContent align={align} alignItemWithTrigger={false}>
        <SelectGroup>
          {showGroupLabel ? <SelectLabel>Camera</SelectLabel> : null}
          {cameraItems.map((item) => (
            <SelectItem
              key={item.value ?? "default-camera"}
              value={item.value}
              disabled={item.value === null}
            >
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
