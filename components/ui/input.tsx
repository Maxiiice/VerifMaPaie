import * as React from "react"
import { cn } from "cn"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "h-12 w-full min-w-0 rounded-xl border border-input bg-card px-3.5 text-base transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/80 file:mr-3 file:inline-flex file:h-8 file:rounded-lg file:border-0 file:bg-muted file:px-3 file:text-sm file:font-medium file:text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15 md:h-11 md:text-[0.95rem]",
        className
      )}
      {...props}
    />
  )
}

export { Input }
