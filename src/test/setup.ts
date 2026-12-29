import "@testing-library/jest-dom/vitest"
import { vi } from "vitest"

class ResizeObserverMock {
  observe() {}

  unobserve() {}

  disconnect() {}
}

vi.stubGlobal("ResizeObserver", ResizeObserverMock)

// A test may ask for the node environment (`// @vitest-environment node`): no DOM there.
if (typeof Element !== "undefined") {
  Element.prototype.scrollIntoView = vi.fn()

  // jsdom has no pointer capture; Radix calls it on pointer events.
  Element.prototype.hasPointerCapture = () => false
  Element.prototype.setPointerCapture = () => {}
  Element.prototype.releasePointerCapture = () => {}
}
