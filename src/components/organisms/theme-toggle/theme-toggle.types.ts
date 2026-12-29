export type ThemeToggleValue = "light" | "dark" | "system"

export interface ThemeToggleProps {
  /** The theme in use. `undefined` while the app does not know it yet (before hydration). */
  value: ThemeToggleValue | undefined
  /** Called with the theme the user picked. The component holds no state. */
  onValueChange: (value: ThemeToggleValue) => void
  /** Accessible name of the button. */
  label?: string
  /** Names of the three choices. */
  labels?: Partial<Record<ThemeToggleValue, string>>
  className?: string
}
