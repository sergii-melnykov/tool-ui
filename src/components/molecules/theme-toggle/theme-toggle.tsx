"use client"

import { Monitor, Moon, Sun } from "lucide-react"

import { Button } from "@/components/atoms/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger
} from "@/components/organisms/dropdown-menu"
import { cn } from "@/utils/cn"

import type { ThemeToggleProps, ThemeToggleValue } from "./theme-toggle.types"

const DEFAULT_LABELS: Record<ThemeToggleValue, string> = {
  light: "Light",
  dark: "Dark",
  system: "System"
}

const ICONS = { light: Sun, dark: Moon, system: Monitor } as const

const VALUES = ["light", "dark", "system"] as const

/**
 * Button with a menu that picks the light, the dark or the system theme.
 * It holds no state: the app gives the theme in use and stores the pick,
 * for example with `useTheme` of next-themes.
 *
 * @example
 * ```tsx
 * const { theme, setTheme } = useTheme()
 * <ThemeToggle value={theme as ThemeToggleValue | undefined} onValueChange={setTheme} />
 * ```
 */
export function ThemeToggle({
  value,
  onValueChange,
  label = "Toggle theme",
  labels,
  className
}: ThemeToggleProps) {
  const names = { ...DEFAULT_LABELS, ...labels }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={label}
          data-slot="theme-toggle"
          className={cn(className)}
        >
          <Sun className="scale-100 rotate-0 transition-transform dark:scale-0 dark:-rotate-90" />
          <Moon className="absolute scale-0 rotate-90 transition-transform dark:scale-100 dark:rotate-0" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          value={value ?? ""}
          onValueChange={(next) => {
            onValueChange(next as ThemeToggleValue)
          }}
        >
          {VALUES.map((theme) => {
            const Icon = ICONS[theme]
            return (
              <DropdownMenuRadioItem key={theme} value={theme}>
                <Icon aria-hidden="true" />
                {names[theme]}
              </DropdownMenuRadioItem>
            )
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
