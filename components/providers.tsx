"use client";

import type * as React from "react";
import { DirectionProvider } from "@/components/ui/direction";
import { Toaster } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeSync } from "@/components/theme-provider";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <DirectionProvider direction="ltr">
      <ThemeSync />
      <TooltipProvider>
        <Toaster>{children}</Toaster>
      </TooltipProvider>
    </DirectionProvider>
  );
}
