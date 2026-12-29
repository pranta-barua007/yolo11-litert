"use client";

import { HugeiconsIcon } from "@hugeicons/react";
import {
  ComputerIcon,
  Moon02Icon,
  Sun02Icon,
  Tick01Icon,
} from "@hugeicons/core-free-icons";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTheme, type ThemePreference } from "@/components/theme-provider";

const THEME_OPTIONS = [
  { value: "light", label: "Light", icon: Sun02Icon },
  { value: "dark", label: "Dark", icon: Moon02Icon },
  { value: "system", label: "System", icon: ComputerIcon },
] as const satisfies readonly {
  value: ThemePreference;
  label: string;
  icon: typeof Sun02Icon;
}[];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Change color theme"
          />
        }
      >
        <HugeiconsIcon
          icon={Sun02Icon}
          strokeWidth={2}
          className="scale-100 rotate-0 transition-transform dark:scale-0 dark:-rotate-90"
          aria-hidden="true"
        />
        <HugeiconsIcon
          icon={Moon02Icon}
          strokeWidth={2}
          className="absolute scale-0 rotate-90 transition-transform dark:scale-100 dark:rotate-0"
          aria-hidden="true"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuGroup>
          {THEME_OPTIONS.map((option) => (
            <DropdownMenuItem
              key={option.value}
              onClick={() => setTheme(option.value)}
            >
              <HugeiconsIcon
                icon={option.icon}
                strokeWidth={2}
                aria-hidden="true"
              />
              <span className="flex-1">{option.label}</span>
              {theme === option.value ? (
                <HugeiconsIcon
                  icon={Tick01Icon}
                  strokeWidth={2}
                  aria-hidden="true"
                />
              ) : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
