import { render, screen } from "@testing-library/react"
import { Avatar, AvatarImage, AvatarFallback } from "./avatar"

describe("Avatar", () => {
  it("renders avatar with image", () => {
    // jsdom never loads an image; Radix mounts the <img> only once a probe image is loaded.
    class LoadedImage {
      complete = true
      naturalWidth = 1
      src = ""
      crossOrigin: string | null = null
      referrerPolicy = ""
      addEventListener() {}
      removeEventListener() {}
    }
    const originalImage = window.Image
    window.Image = LoadedImage as unknown as typeof window.Image
    try {
      render(
        <Avatar>
          <AvatarImage
            src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7"
            alt="Test avatar"
          />
        </Avatar>
      )
      expect(screen.getByAltText("Test avatar")).toHaveAttribute("src")
    } finally {
      window.Image = originalImage
    }
  })

  it("renders avatar with fallback", () => {
    render(
      <Avatar>
        <AvatarFallback>JD</AvatarFallback>
      </Avatar>
    )
    expect(screen.getByText("JD")).toBeInTheDocument()
  })

  it("applies custom className", () => {
    render(
      <Avatar className="custom-class">
        <AvatarFallback>JD</AvatarFallback>
      </Avatar>
    )
    expect(screen.getByText("JD").closest(".custom-class")).toBeInTheDocument()
  })
})
