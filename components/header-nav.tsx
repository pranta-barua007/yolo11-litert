"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, Dumbbell01Icon } from "@hugeicons/core-free-icons";
import { cn } from "cn";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const NAV_LINKS = [
  { href: "/", label: "Workspace", hideOnMobile: true },
  { href: "/about", label: "About", hideOnMobile: false },
  { href: "/guide", label: "Guide", hideOnMobile: false },
] as const;

function normalizePath(path: string): string {
  return path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
}

export function HeaderNav() {
  const pathname = normalizePath(usePathname() || "/");
  const isAppsActive = pathname.startsWith("/apps");

  return (
    <nav aria-label="Primary" className="flex items-center gap-1">
      {NAV_LINKS.map((item) => {
        const isActive = pathname === item.href;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              buttonVariants({
                variant: isActive ? "secondary" : "ghost",
                size: "sm",
              }),
              item.hideOnMobile ? "hidden sm:inline-flex" : undefined
            )}
          >
            {item.label}
          </Link>
        );
      })}

      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant={isAppsActive ? "secondary" : "ghost"}
              size="sm"
            />
          }
        >
          Apps
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            strokeWidth={2}
            data-icon="inline-end"
            aria-hidden="true"
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>Vision Applications</DropdownMenuLabel>
            <DropdownMenuItem
              render={<Link href="/apps/formcheck" />}
              className="items-start gap-2.5 py-2"
            >
              <HugeiconsIcon
                icon={Dumbbell01Icon}
                strokeWidth={2}
                className="mt-0.5 text-primary"
                aria-hidden="true"
              />
              <span className="flex min-w-0 flex-col">
                <span className="font-medium text-foreground">
                  FormCheck AI
                </span>
                <span className="text-xs text-muted-foreground">
                  Real-time pose rep counter &amp; joint angles
                </span>
              </span>
            </DropdownMenuItem>
          </DropdownMenuGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
