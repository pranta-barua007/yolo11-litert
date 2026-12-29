"use client";

import {
  type ChangeEvent,
  type FormEvent,
  useCallback,
  useId,
  useRef,
  useState,
} from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  File01Icon,
  Upload01Icon,
} from "@hugeicons/core-free-icons";
import type { AddCustomModelInput } from "@/hooks/use-yolo-model";
import type { ValidatedModelInfo } from "@/lib/litert/protocol";
import { extractUltralyticsMetadata } from "@/lib/yolo/tflite-metadata";
import type { CustomModelDefinition } from "@/lib/yolo/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";

export interface AddModelDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onValidateCustomModel: (
    bytes: ArrayBuffer | Uint8Array,
    classes?: readonly string[]
  ) => Promise<ValidatedModelInfo>;
  onAddCustomModel: (
    input: AddCustomModelInput
  ) => Promise<CustomModelDefinition>;
}

interface FormErrors {
  name?: string;
  file?: string;
  classes?: string;
  submit?: string;
}

const MAX_VISIBLE_CHIPS = 40;

function deriveModelName(filename: string): string {
  return filename
    .replace(/\.tflite$/i, "")
    .replace(/[_-]+/g, " ")
    .trim();
}

function formatBytes(size: number): string {
  const mb = size / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)}\u00A0MB`;
  }
  return `${Math.max(1, Math.round(size / 1024))}\u00A0KB`;
}

function normalizeClassArray(entries: readonly unknown[]): string[] {
  return entries
    .filter((entry): entry is string => typeof entry === "string")
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);
}

function parseJsonClasses(parsed: unknown): string[] | null {
  if (Array.isArray(parsed)) {
    const cleaned = normalizeClassArray(parsed);
    return cleaned.length > 0 ? cleaned : null;
  }

  if (parsed && typeof parsed === "object") {
    const record = parsed as Record<string, unknown>;
    if (Array.isArray(record.classes)) {
      const cleaned = normalizeClassArray(record.classes);
      return cleaned.length > 0 ? cleaned : null;
    }
    if (Array.isArray(record.names)) {
      const cleaned = normalizeClassArray(record.names);
      return cleaned.length > 0 ? cleaned : null;
    }
    if (
      record.names &&
      typeof record.names === "object" &&
      !Array.isArray(record.names)
    ) {
      return parseJsonClasses(record.names);
    }

    const indexed: Array<{ idx: number; label: string }> = [];
    for (const [key, value] of Object.entries(record)) {
      const idx = Number(key);
      if (
        !Number.isInteger(idx) ||
        idx < 0 ||
        typeof value !== "string" ||
        value.trim().length === 0
      ) {
        return null;
      }
      indexed.push({ idx, label: value.trim() });
    }
    if (indexed.length > 0) {
      indexed.sort((a, b) => a.idx - b.idx);
      return indexed.map((item) => item.label);
    }
  }

  return null;
}

function parseClassListText(raw: string): string[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      const fromJson = parseJsonClasses(parsed);
      if (fromJson) return fromJson;
    } catch {
      return [];
    }
  }

  return trimmed
    .split(/[,\n]+/)
    .map((entry) => entry.trim().replace(/^["']|["']$/g, ""))
    .filter((entry) => entry.length > 0);
}

export function AddModelDialog({
  open,
  onOpenChange,
  onValidateCustomModel,
  onAddCustomModel,
}: AddModelDialogProps) {
  const nameId = useId();
  const modelFileId = useId();
  const jsonFileId = useId();
  const manualClassesId = useId();

  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const modelFileInputRef = useRef<HTMLInputElement | null>(null);
  const jsonFileInputRef = useRef<HTMLInputElement | null>(null);
  const manualTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [name, setName] = useState("");
  const [modelFileName, setModelFileName] = useState<string | null>(null);
  const [modelBytes, setModelBytes] = useState<Uint8Array | null>(null);
  const [metadataDetectedCount, setMetadataDetectedCount] = useState<
    number | null
  >(null);
  const [classes, setClasses] = useState<string[]>([]);
  const [classTab, setClassTab] = useState<"json" | "manual">("manual");
  const [manualText, setManualText] = useState("");
  const [jsonFileName, setJsonFileName] = useState<string | null>(null);
  const [errors, setErrors] = useState<FormErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const resetForm = useCallback(() => {
    setName("");
    setModelFileName(null);
    setModelBytes(null);
    setMetadataDetectedCount(null);
    setClasses([]);
    setClassTab("manual");
    setManualText("");
    setJsonFileName(null);
    setErrors({});
    setIsSubmitting(false);
    if (modelFileInputRef.current) {
      modelFileInputRef.current.value = "";
    }
    if (jsonFileInputRef.current) {
      jsonFileInputRef.current.value = "";
    }
  }, []);

  const handleOpenChange = useCallback(
    (nextOpen: boolean) => {
      if (!nextOpen && !isSubmitting) {
        resetForm();
      }
      onOpenChange(nextOpen);
    },
    [isSubmitting, onOpenChange, resetForm]
  );

  const handleModelFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files?.[0];
      if (!selected) return;

      if (!selected.name.toLowerCase().endsWith(".tflite")) {
        setErrors((prev) => ({
          ...prev,
          file: "Select a .tflite LiteRT model file.",
          submit: undefined,
        }));
        return;
      }

      try {
        const buffer = await selected.arrayBuffer();
        const bytes = new Uint8Array(buffer);
        setModelBytes(bytes);
        setModelFileName(selected.name);
        setErrors((prev) => ({
          ...prev,
          file: undefined,
          submit: undefined,
        }));

        setName((prev) =>
          prev.trim().length > 0 ? prev : deriveModelName(selected.name)
        );

        const metadata = await extractUltralyticsMetadata(bytes);
        if (metadata?.names && metadata.names.length > 0) {
          setClasses(metadata.names);
          setManualText(metadata.names.join(", "));
          setMetadataDetectedCount(metadata.names.length);
          setJsonFileName(null);
          setErrors((prev) => ({ ...prev, classes: undefined }));
        } else {
          setMetadataDetectedCount(null);
        }
      } catch {
        setErrors((prev) => ({
          ...prev,
          file: "Unable to read the selected .tflite file.",
        }));
      }
    },
    []
  );

  const handleJsonFileChange = useCallback(
    async (event: ChangeEvent<HTMLInputElement>) => {
      const selected = event.target.files?.[0];
      if (!selected) return;

      try {
        const text = await selected.text();
        const parsed: unknown = JSON.parse(text);
        const extracted = parseJsonClasses(parsed);
        if (!extracted || extracted.length === 0) {
          setErrors((prev) => ({
            ...prev,
            classes:
              "JSON file must contain an array of class names, a {\"classes\": [...]} object, or an index map.",
          }));
          return;
        }
        setClasses(extracted);
        setManualText(extracted.join(", "));
        setJsonFileName(selected.name);
        setMetadataDetectedCount(null);
        setErrors((prev) => ({
          ...prev,
          classes: undefined,
          submit: undefined,
        }));
      } catch {
        setErrors((prev) => ({
          ...prev,
          classes: "Invalid JSON syntax in class file.",
        }));
      }
    },
    []
  );

  const handleManualTextChange = useCallback(
    (event: ChangeEvent<HTMLTextAreaElement>) => {
      const nextText = event.target.value;
      setManualText(nextText);
      setJsonFileName(null);
      setMetadataDetectedCount(null);
      const parsed = parseClassListText(nextText);
      setClasses(parsed);
      if (parsed.length > 0) {
        setErrors((prev) => ({
          ...prev,
          classes: undefined,
          submit: undefined,
        }));
      }
    },
    []
  );

  const handleRemoveClass = useCallback((indexToRemove: number) => {
    setClasses((prev) => {
      const next = prev.filter((_, idx) => idx !== indexToRemove);
      setManualText(next.join(", "));
      return next;
    });
    setMetadataDetectedCount(null);
    setJsonFileName(null);
  }, []);

  const handleClearClasses = useCallback(() => {
    setClasses([]);
    setManualText("");
    setMetadataDetectedCount(null);
    setJsonFileName(null);
    if (jsonFileInputRef.current) {
      jsonFileInputRef.current.value = "";
    }
  }, []);

  const handleSubmit = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (isSubmitting) return;

      const trimmedName = name.trim();
      const nextErrors: FormErrors = {};

      if (!trimmedName) {
        nextErrors.name = "Enter a display name for this model.";
      }
      if (!modelBytes || modelBytes.byteLength === 0) {
        nextErrors.file = "Choose a local .tflite model file.";
      }
      if (classes.length === 0) {
        nextErrors.classes = "Add at least one class label.";
      }

      if (nextErrors.name || nextErrors.file || nextErrors.classes) {
        setErrors(nextErrors);
        if (nextErrors.name) {
          nameInputRef.current?.focus();
        } else if (nextErrors.file) {
          modelFileInputRef.current?.focus();
        } else if (nextErrors.classes) {
          setClassTab("manual");
          queueMicrotask(() => manualTextareaRef.current?.focus());
        }
        return;
      }

      if (!modelBytes) return;

      setIsSubmitting(true);
      setErrors({});

      try {
        const validation = await onValidateCustomModel(modelBytes, classes);
        const created = await onAddCustomModel({
          name: trimmedName,
          bytes: modelBytes,
          classes,
          capabilities: validation.capabilities,
        });

        toast.add({
          type: "success",
          title: "Custom model added",
          description: `${created.label} (${created.capabilities.join("/")}) saved locally.`,
        });

        resetForm();
        onOpenChange(false);
      } catch (err: unknown) {
        const message =
          err instanceof Error && err.message.trim().length > 0
            ? err.message
            : "Model validation failed. Ensure the .tflite file uses float32 input and output tensors.";
        setErrors({ submit: message });
        setIsSubmitting(false);
      }
    },
    [
      classes,
      isSubmitting,
      modelBytes,
      name,
      onAddCustomModel,
      onOpenChange,
      onValidateCustomModel,
      resetForm,
    ]
  );

  const visibleClasses = classes.slice(0, MAX_VISIBLE_CHIPS);
  const hiddenClassCount = Math.max(0, classes.length - visibleClasses.length);

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto overscroll-contain sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add Custom Model</DialogTitle>
          <DialogDescription>
            Load a local float32{" "}
            <code translate="no" className="font-mono text-xs text-foreground">
              .tflite
            </code>{" "}
            YOLO11 model into browser cache. Ultralytics metadata fills classes
            automatically when present.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
          <FieldGroup className="gap-5">
            <Field data-invalid={errors.name ? true : undefined}>
              <FieldLabel htmlFor={nameId}>Model Name</FieldLabel>
              <Input
                ref={nameInputRef}
                id={nameId}
                name="modelName"
                autoComplete="off"
                spellCheck={false}
                placeholder="Hardhat Detector…"
                value={name}
                disabled={isSubmitting}
                aria-invalid={errors.name ? true : undefined}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errors.name) {
                    setErrors((prev) => ({ ...prev, name: undefined }));
                  }
                }}
              />
              <FieldError>{errors.name}</FieldError>
            </Field>

            <Field data-invalid={errors.file ? true : undefined}>
              <FieldLabel htmlFor={modelFileId}>LiteRT Model File</FieldLabel>
              <input
                ref={modelFileInputRef}
                id={modelFileId}
                name="modelFile"
                type="file"
                accept=".tflite"
                disabled={isSubmitting}
                className="sr-only"
                onChange={(e) => {
                  void handleModelFileChange(e);
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isSubmitting}
                  onClick={() => modelFileInputRef.current?.click()}
                >
                  <HugeiconsIcon
                    icon={Upload01Icon}
                    strokeWidth={2}
                    data-icon="inline-start"
                    aria-hidden="true"
                  />
                  {modelFileName ? "Replace .tflite File" : "Choose .tflite File"}
                </Button>
                {modelFileName && modelBytes ? (
                  <span className="flex min-w-0 items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-foreground">
                    <HugeiconsIcon
                      icon={File01Icon}
                      strokeWidth={2}
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="truncate">{modelFileName}</span>
                    <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                      ({formatBytes(modelBytes.byteLength)})
                    </span>
                  </span>
                ) : null}
              </div>
              <FieldDescription>
                Export with{" "}
                <code translate="no" className="font-mono text-xs text-foreground">
                  format=&quot;litert&quot;
                </code>{" "}
                using float32 inputs and outputs.
              </FieldDescription>
              <FieldError>{errors.file}</FieldError>
            </Field>

            <Field data-invalid={errors.classes ? true : undefined}>
              <div className="flex items-center justify-between gap-2">
                <FieldLabel htmlFor={manualClassesId}>Class Labels</FieldLabel>
                {classes.length > 0 ? (
                  <div className="flex items-center gap-2">
                    <Badge variant="secondary" className="font-mono tabular-nums">
                      {classes.length}
                    </Badge>
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      disabled={isSubmitting}
                      onClick={handleClearClasses}
                    >
                      Clear
                    </Button>
                  </div>
                ) : null}
              </div>

              {metadataDetectedCount !== null ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-2 rounded-2xl border border-status-ready/30 bg-status-ready/10 px-3 py-2 text-xs text-foreground"
                >
                  <HugeiconsIcon
                    icon={CheckmarkCircle02Icon}
                    strokeWidth={2}
                    className="size-4 shrink-0 text-status-ready"
                    aria-hidden="true"
                  />
                  <span>
                    Detected{" "}
                    <span className="font-mono font-semibold tabular-nums">
                      {metadataDetectedCount}
                    </span>{" "}
                    {metadataDetectedCount === 1 ? "class" : "classes"} from
                    model metadata. You can edit or replace them below.
                  </span>
                </div>
              ) : null}

              <Tabs
                value={classTab}
                onValueChange={(next) => {
                  if (next === "json" || next === "manual") {
                    setClassTab(next);
                  }
                }}
              >
                <TabsList>
                  <TabsTrigger value="manual">Manual Entry</TabsTrigger>
                  <TabsTrigger value="json">JSON File</TabsTrigger>
                </TabsList>

                <TabsContent value="manual" className="flex flex-col gap-2 pt-1">
                  <Textarea
                    ref={manualTextareaRef}
                    id={manualClassesId}
                    name="classLabels"
                    spellCheck={false}
                    autoComplete="off"
                    rows={3}
                    disabled={isSubmitting}
                    aria-invalid={errors.classes ? true : undefined}
                    placeholder='person, helmet, vest or ["person", "helmet"]…'
                    value={manualText}
                    onChange={handleManualTextChange}
                  />
                  <FieldDescription>
                    Enter comma-separated labels, one per line, or a JSON array.
                  </FieldDescription>
                </TabsContent>

                <TabsContent value="json" className="flex flex-col gap-2 pt-1">
                  <input
                    ref={jsonFileInputRef}
                    id={jsonFileId}
                    name="classesJsonFile"
                    type="file"
                    accept=".json,application/json"
                    disabled={isSubmitting}
                    className="sr-only"
                    onChange={(e) => {
                      void handleJsonFileChange(e);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => jsonFileInputRef.current?.click()}
                    >
                      <HugeiconsIcon
                        icon={File01Icon}
                        strokeWidth={2}
                        data-icon="inline-start"
                        aria-hidden="true"
                      />
                      {jsonFileName ? "Replace JSON File" : "Upload JSON File"}
                    </Button>
                    {jsonFileName ? (
                      <span className="truncate text-xs text-muted-foreground">
                        {jsonFileName}
                      </span>
                    ) : null}
                  </div>
                  <FieldDescription>
                    Supports{" "}
                    <code translate="no" className="font-mono text-xs">
                      [&quot;a&quot;, &quot;b&quot;]
                    </code>
                    ,{" "}
                    <code translate="no" className="font-mono text-xs">
                      {`{"classes": [...]}`}
                    </code>
                    , or{" "}
                    <code translate="no" className="font-mono text-xs">
                      {`{"0": "a"}`}
                    </code>
                    .
                  </FieldDescription>
                </TabsContent>
              </Tabs>

              {visibleClasses.length > 0 ? (
                <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-2xl border border-border bg-muted/40 p-2.5">
                  {visibleClasses.map((label, idx) => (
                    <Badge
                      key={`${label}-${idx}`}
                      variant="secondary"
                      className="max-w-full gap-1 pr-1"
                    >
                      <span className="font-mono text-[10px] tabular-nums text-muted-foreground">
                        {idx}
                      </span>
                      <span className="truncate">{label}</span>
                      <button
                        type="button"
                        disabled={isSubmitting}
                        aria-label={`Remove class ${label}`}
                        onClick={() => handleRemoveClass(idx)}
                        className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-background hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <HugeiconsIcon
                          icon={Cancel01Icon}
                          strokeWidth={2}
                          className="size-3"
                          aria-hidden="true"
                        />
                      </button>
                    </Badge>
                  ))}
                  {hiddenClassCount > 0 ? (
                    <Badge variant="outline" className="font-mono tabular-nums">
                      +{hiddenClassCount} more
                    </Badge>
                  ) : null}
                </div>
              ) : null}

              <FieldError>{errors.classes}</FieldError>
            </Field>
          </FieldGroup>

          {errors.submit ? (
            <FieldError className="rounded-2xl border border-destructive/30 bg-destructive/10 px-3 py-2.5">
              {errors.submit}
            </FieldError>
          ) : null}

          <DialogFooter>
            <DialogClose
              render={<Button type="button" variant="outline" disabled={isSubmitting} />}
            >
              Cancel
            </DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Spinner data-icon="inline-start" />
                  Validating…
                </>
              ) : (
                "Validate & Save Model"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
