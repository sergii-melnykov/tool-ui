import * as React from "react"
import * as LabelPrimitive from "@radix-ui/react-label"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/utils/index"

const labelVariants = cva(
  "text-sm font-medium leading-5 peer-disabled:cursor-not-allowed peer-disabled:opacity-70"
)

export interface LabelProps
  extends
    React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root>,
    VariantProps<typeof labelVariants> {}

/**
 * Label component for creating accessible labels.
 * Built on top of Radix UI's Label primitive.
 *
 * @url https://sergii-melnykov.github.io/tool-ui/?path=/docs/atoms-label--docs
 *
 */
const Label = React.forwardRef<React.ComponentRef<typeof LabelPrimitive.Root>, LabelProps>(
  ({ className, ...props }, ref) => (
    <LabelPrimitive.Root ref={ref} className={cn(labelVariants(), className)} {...props} />
  )
)
Label.displayName = LabelPrimitive.Root.displayName

export { Label }
