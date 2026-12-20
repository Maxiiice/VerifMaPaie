import { cn } from "cn"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  // aria-hidden : les squelettes sont décoratifs, le conteneur porte aria-busy
  return (
    <div
      data-slot="skeleton"
      aria-hidden
      className={cn("skeleton-shimmer rounded-lg", className)}
      {...props}
    />
  )
}

export { Skeleton }
