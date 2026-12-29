import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { ThemeToggle } from "./theme-toggle"
import type { ThemeToggleValue } from "./theme-toggle.types"

const meta: Meta<typeof ThemeToggle> = {
  title: "Organisms/ThemeToggle",
  component: ThemeToggle,
  tags: ["autodocs"],
  parameters: { layout: "centered" }
}

export default meta
type Story = StoryObj<typeof ThemeToggle>

function Controlled() {
  const [theme, setTheme] = useState<ThemeToggleValue>("system")

  return (
    <div className="flex items-center gap-3">
      <ThemeToggle value={theme} onValueChange={setTheme} />
      <span className="text-sm text-muted-foreground">Picked: {theme}</span>
    </div>
  )
}

export const Default: Story = {
  render: () => <Controlled />
}

export const CustomLabels: Story = {
  name: "Custom labels",
  args: {
    value: "dark",
    onValueChange: () => {},
    label: "Theme",
    labels: { light: "Day", dark: "Night", system: "Auto" }
  }
}
