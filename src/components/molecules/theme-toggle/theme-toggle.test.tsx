import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { ThemeToggle } from "./theme-toggle"

async function openMenu() {
  const user = userEvent.setup()
  await user.click(screen.getByRole("button", { name: "Toggle theme" }))
  return user
}

describe("ThemeToggle", () => {
  it("offers light, dark and system", async () => {
    render(<ThemeToggle value="system" onValueChange={() => {}} />)

    await openMenu()

    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual([
      "Light",
      "Dark",
      "System"
    ])
  })

  it.each([
    ["Light", "light"],
    ["Dark", "dark"],
    ["System", "system"]
  ] as const)("reports %s to the caller", async (name, value) => {
    const onValueChange = vi.fn()
    render(<ThemeToggle value={undefined} onValueChange={onValueChange} />)

    const user = await openMenu()
    await user.click(screen.getByRole("menuitemradio", { name }))

    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(onValueChange).toHaveBeenCalledWith(value)
  })

  it("shows the value it is given, not the one that was picked", async () => {
    render(<ThemeToggle value="dark" onValueChange={() => {}} />)

    const user = await openMenu()
    await user.click(screen.getByRole("menuitemradio", { name: "Light" }))
    await openMenu()

    expect(screen.getByRole("menuitemradio", { name: "Dark" })).toBeChecked()
    expect(screen.getByRole("menuitemradio", { name: "Light" })).not.toBeChecked()
  })

  it("checks nothing while the value is unknown", async () => {
    render(<ThemeToggle value={undefined} onValueChange={() => {}} />)

    await openMenu()

    for (const item of screen.getAllByRole("menuitemradio")) expect(item).not.toBeChecked()
  })

  it("uses the names it is given", async () => {
    render(
      <ThemeToggle
        value="light"
        onValueChange={() => {}}
        label="Theme"
        labels={{ light: "Day", dark: "Night" }}
      />
    )

    const user = userEvent.setup()
    await user.click(screen.getByRole("button", { name: "Theme" }))

    expect(screen.getAllByRole("menuitemradio").map((item) => item.textContent)).toEqual([
      "Day",
      "Night",
      "System"
    ])
  })
})
