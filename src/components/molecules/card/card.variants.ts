import { cva } from "class-variance-authority"

export const cardVariants = cva(
  "group/card flex flex-col gap-4 rounded-xl border bg-card text-card-foreground shadow-sm",
  {
    variants: {
      size: {
        default: "pt-4 pb-4 has-data-[slot=card-footer]:pb-0",
        sm: "gap-3 pt-3 pb-3 has-data-[slot=card-footer]:pb-0"
      }
    },
    defaultVariants: {
      size: "default"
    }
  }
)
