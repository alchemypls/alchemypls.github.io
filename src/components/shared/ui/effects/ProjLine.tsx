"use client";

import { useRef, type HTMLAttributes } from "react";
import { cn } from "@/components/shared/lib/utils";
import { useProjectedLine } from "./useProjectedLine";

/** A div that's a projected line or mark: shimmer by distance, lit by the pulse. */
export function ProjLine({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  const ref = useRef<HTMLDivElement>(null);
  useProjectedLine(ref);
  return <div ref={ref} className={cn("proj-line proj-fill", className)} {...rest} />;
}
