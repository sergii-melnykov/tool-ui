// @vitest-environment node
/// <reference types="node" />
import path from "node:path"

import tailwind from "@tailwindcss/postcss"
import postcss from "postcss"
import { beforeAll, describe, expect, it } from "vitest"

/**
 * Compiles the stylesheet as an app does: Tailwind first, then the stylesheet of the
 * library, which scans the components itself.
 */
describe("styles/globals.css in an app", () => {
  let css = ""

  beforeAll(async () => {
    // The entry does not exist on disk: only its folder matters, for the relative import.
    const entry = path.join(import.meta.dirname, "app.css")
    const result = await postcss([tailwind()]).process(
      // source(none): the app scans nothing itself, so every class below comes from the
      // sources that the stylesheet of the library registers.
      '@import "tailwindcss" source(none);\n@import "./globals.css";\n',
      { from: entry }
    )
    css = result.css
  }, 60_000)

  it("gives the sidebar its width in the open and in the icon state", () => {
    expect(css).toMatch(/width:\s*var\(--sidebar-width\)/)
    expect(css).toMatch(/width:\s*var\(--sidebar-width-icon\)/)
    expect(css).not.toMatch(/width:\s*--sidebar-width/)
  })

  it("has no utility with a bare variable in brackets", () => {
    // Tailwind 3 took a variable in square brackets without var(); Tailwind 4 compiles that
    // to an invalid declaration. No example here: this file is scanned for class names too.
    expect(css).not.toMatch(/:\s*--[a-z][a-z0-9-]*\s*[;}]/)
  })

  it("brings the enter and exit animations of dialogs, sheets, tooltips and toasts", () => {
    expect(css).toMatch(/@keyframes enter/)
    expect(css).toMatch(/@keyframes exit/)
    expect(css).toContain(".animate-in")
    expect(css).toContain(".animate-out")
    expect(css).toMatch(/\.fade-in-0\b/)
    expect(css).toMatch(/zoom-in-95/)
  })

  it("defines the colours of both themes and their utilities without an app", () => {
    for (const token of ["background", "primary", "success", "warning", "sidebar"]) {
      expect(css).toMatch(new RegExp(`--${token}:\\s*oklch`))
    }
    expect(css).toMatch(/\.dark\s*\{/)
    expect(css).toMatch(/\.bg-sidebar\s*\{[^}]*var\(--sidebar\)/)
    expect(css).toMatch(/\.text-success\s*\{[^}]*var\(--success\)/)
  })
})
