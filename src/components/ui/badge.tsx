import { cn } from "@/lib/utils";

export function Badge({ className, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn("inline-flex items-center rounded border border-border bg-surface px-2 py-0.5 text-sm text-foreground", className)} {...props} />;
}
