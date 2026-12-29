import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumn } from "./data-table.types"

type Item = { id: string; value: unknown }

const columns: DataTableColumn<Item>[] = [
  { id: "id", header: "Id", cell: (row) => row.id },
  { id: "value", header: "Value", accessor: (row) => row.value, cell: () => null, sortable: true }
]

const items = (values: unknown[]): Item[] =>
  values.map((value, index) => ({ id: String(index), value }))

/** Ids of the body rows, top to bottom: the index of each value in the given list. */
function order() {
  const [, body] = screen.getAllByRole("rowgroup")
  return within(body)
    .getAllByRole("row")
    .map((row) => Number(within(row).getAllByRole("cell")[0]?.textContent))
}

async function sorted(values: unknown[], clicks = 1) {
  const user = userEvent.setup()
  const view = render(
    <DataTable columns={columns} data={items(values)} getRowId={(row) => row.id} />
  )
  for (let click = 0; click < clicks; click++) {
    await user.click(screen.getByRole("button", { name: "Value" }))
  }
  const result = order().map((index) => values[index])
  view.unmount()
  return result
}

describe("DataTable sort order", () => {
  it("ignores the case of letters", async () => {
    expect(await sorted(["banana", "Zebra", "apple", "Cherry"])).toEqual([
      "apple",
      "banana",
      "Cherry",
      "Zebra"
    ])
  })

  it("orders numbers inside text by their value", async () => {
    expect(await sorted(["kw 10", "kw 9", "kw 2"])).toEqual(["kw 2", "kw 9", "kw 10"])
  })

  it("orders by one rule whatever the first rows hold", async () => {
    // Ten rows of plain words come first, the text with numbers after them.
    const words = ["m", "l", "j", "i", "h", "g", "f", "e", "d", "c"]

    expect(await sorted([...words, "kw 10", "kw 9"])).toEqual([
      "c",
      "d",
      "e",
      "f",
      "g",
      "h",
      "i",
      "j",
      "kw 9",
      "kw 10",
      "l",
      "m"
    ])
  })

  it("orders letters by the rules of the language, not by their code", async () => {
    expect(await sorted(["zebra", "Éclair", "apple"])).toEqual(["apple", "Éclair", "zebra"])
    expect(await sorted(["яблоко", "Банан", "арбуз"])).toEqual(["арбуз", "Банан", "яблоко"])
  })

  it("orders numbers by their value, with fractions and negatives", async () => {
    expect(await sorted([1.5, 10, -2, 1.25])).toEqual([-2, 1.25, 1.5, 10])
    expect(await sorted([1.5, 10, -2, 1.25], 2)).toEqual([10, 1.5, 1.25, -2])
  })

  it("orders dates by time", async () => {
    const march = new Date("2026-03-01")
    const january = new Date("2026-01-15")
    const december = new Date("2025-12-31")

    expect(await sorted([march, december, january])).toEqual([december, january, march])
  })

  it("keeps rows without a value at the end in both directions", async () => {
    const values = ["b", null, "a", undefined, ""]

    expect(await sorted(values)).toEqual(["a", "b", null, undefined, ""])
    expect(await sorted(values, 2)).toEqual(["b", "a", null, undefined, ""])
  })
})
