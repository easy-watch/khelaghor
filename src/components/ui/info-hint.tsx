"use client";

import * as React from "react";
import { Popover } from "@base-ui/react/popover";
import { Info } from "lucide-react";
import { useDict } from "@/components/i18n/locale-provider";

export interface InfoHintProps {
  /**
   * The explanatory content shown inside the dark floating popover.
   * Can be a string or rich JSX elements.
   */
  content: React.ReactNode;
  /**
   * Accessible aria-label for screen readers.
   */
  label?: string;
  /**
   * Additional classes for the trigger button container.
   */
  className?: string;
  /**
   * Preferred placement side relative to the trigger.
   * Default: "top"
   */
  side?: "top" | "bottom" | "left" | "right";
  /**
   * Preferred alignment on the placement axis.
   * Default: "center"
   */
  align?: "start" | "center" | "end";
}

/**
 * Reusable accessible info hint popover built on @base-ui/react/popover.
 * Features:
 * - Comfortable ~44px mobile tap area with a discrete 14px info icon
 * - Dark floating bubble (bg-neutral-900 text-white text-xs leading-relaxed max-w-[260px] rounded-xl)
 * - 12px viewport collision padding (never clips on 360px screens)
 * - Outside-click and Escape key dismissal
 *
 * NOTE: Critical safety warnings (e.g., U18 privacy, squad lock, delete confirmations)
 * must remain visible on-screen and never be hidden inside an InfoHint.
 */
export function InfoHint({
  content,
  label,
  className = "",
  side = "top",
  align = "center",
}: InfoHintProps) {
  const dict = useDict();
  const resolvedLabel = label ?? dict.common.infoHintLabel;

  return (
    <Popover.Root>
      <Popover.Trigger
        type="button"
        aria-label={resolvedLabel}
        className={`inline-flex items-center justify-center p-2 min-w-[44px] min-h-[44px] -m-2 text-muted-foreground hover:text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-full transition-colors cursor-pointer select-none ${className}`}
      >
        <Info className="w-3.5 h-3.5 shrink-0 opacity-80 hover:opacity-100" aria-hidden="true" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={12}
        >
          <Popover.Popup className="z-50 bg-neutral-900 text-white text-xs leading-relaxed rounded-xl shadow-xl max-w-[260px] p-3 border border-neutral-800 outline-none select-text">
            <Popover.Arrow className="data-[side=bottom]:-top-1.5 data-[side=top]:-bottom-1.5 data-[side=left]:-right-1.5 data-[side=right]:-left-1.5 size-2.5 rotate-45 bg-neutral-900 border-neutral-800 data-[side=bottom]:border-t data-[side=bottom]:border-l data-[side=top]:border-b data-[side=top]:border-r data-[side=left]:border-t data-[side=left]:border-r data-[side=right]:border-b data-[side=right]:border-l" />
            <div className="relative z-10 break-words">{content}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
