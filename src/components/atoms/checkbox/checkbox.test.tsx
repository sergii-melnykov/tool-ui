import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { Checkbox } from "./checkbox"

describe("Checkbox", () => {
  it("renders correctly", () => {
    render(<Checkbox />)
    expect(screen.getByRole("checkbox")).toBeInTheDocument()
  })

  it("handles checked state", async () => {
    render(<Checkbox />)
    const checkbox = screen.getByRole("checkbox")
    await userEvent.click(checkbox)
    expect(checkbox).toBeChecked()
  })

  it("shows the check mark when checked", () => {
    render(<Checkbox checked />)
    const checkbox = screen.getByRole("checkbox")
    expect(checkbox).toHaveAttribute("data-state", "checked")
    // jsdom applies no Tailwind CSS: the state classes are what switches the marks
    expect(checkbox.querySelector(".lucide-check")).toHaveClass(
      "group-data-[state=indeterminate]:hidden"
    )
    expect(checkbox.querySelector(".lucide-minus")).toHaveClass("hidden")
  })

  it("shows a minus mark when indeterminate", () => {
    render(<Checkbox checked="indeterminate" />)
    const checkbox = screen.getByRole("checkbox")
    expect(checkbox).toHaveAttribute("aria-checked", "mixed")
    expect(checkbox).toHaveClass("data-[state=indeterminate]:bg-primary")
    expect(checkbox.querySelector("[data-slot=checkbox-indicator]")).toHaveAttribute(
      "data-state",
      "indeterminate"
    )
    expect(checkbox.querySelector(".lucide-minus")).toHaveClass(
      "group-data-[state=indeterminate]:block"
    )
  })

  it("handles disabled state", () => {
    render(<Checkbox disabled />)
    expect(screen.getByRole("checkbox")).toBeDisabled()
  })

  it("handles aria-label", () => {
    render(<Checkbox aria-label="Test checkbox" />)
    expect(screen.getByLabelText("Test checkbox")).toBeInTheDocument()
  })
})
