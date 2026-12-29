import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumn } from "./data-table.types"

type Fruit = { id: string; name: string; price: number }

const fruits: Fruit[] = [
  { id: "b", name: "Banana", price: 3 },
  { id: "c", name: "Cherry", price: 1 },
  { id: "a", name: "Apple", price: 2 }
]

const columns: DataTableColumn<Fruit>[] = [
  { id: "name", header: "Name", accessor: (row) => row.name, sortable: true },
  {
    id: "price",
    header: "Price",
    accessor: (row) => row.price,
    cell: (row) => "$" + String(row.price),
    sortable: true,
    align: "end"
  },
  { id: "note", header: "Note", cell: (row) => `note-${row.id}` }
]

const getRowId = (row: Fruit) => row.id

/** First cell of every body row, top to bottom. */
function names() {
  const [, body] = screen.getAllByRole("rowgroup")
  return within(body)
    .getAllByRole("row")
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent)
}

const header = (name: string) => screen.getByRole("columnheader", { name })
const sortButton = (name: string) => within(header(name)).getByRole("button")

describe("DataTable", () => {
  it("shows a header per column and a row per item, in the given order", () => {
    render(<DataTable columns={columns} data={fruits} getRowId={getRowId} />)

    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Name",
      "Price",
      "Note"
    ])
    expect(names()).toEqual(["Banana", "Cherry", "Apple"])
    expect(screen.getByText("$3")).toBeInTheDocument()
    expect(screen.getByText("note-a")).toBeInTheDocument()
  })

  describe("sorting", () => {
    it("has a sort button only on a sortable column", () => {
      render(<DataTable columns={columns} data={fruits} getRowId={getRowId} />)

      expect(sortButton("Name")).toBeInTheDocument()
      expect(within(header("Note")).queryByRole("button")).not.toBeInTheDocument()
    })

    it("sorts ascending, then descending, then not at all", async () => {
      const user = userEvent.setup()
      const onSortingChange = vi.fn()
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          onSortingChange={onSortingChange}
        />
      )

      await user.click(sortButton("Name"))
      expect(onSortingChange).toHaveBeenLastCalledWith({ id: "name", desc: false })
      expect(names()).toEqual(["Apple", "Banana", "Cherry"])
      expect(header("Name")).toHaveAttribute("aria-sort", "ascending")

      await user.click(sortButton("Name"))
      expect(onSortingChange).toHaveBeenLastCalledWith({ id: "name", desc: true })
      expect(names()).toEqual(["Cherry", "Banana", "Apple"])
      expect(header("Name")).toHaveAttribute("aria-sort", "descending")

      await user.click(sortButton("Name"))
      expect(onSortingChange).toHaveBeenLastCalledWith(null)
      expect(names()).toEqual(["Banana", "Cherry", "Apple"])
      expect(header("Name")).toHaveAttribute("aria-sort", "none")
    })

    it("sorts numbers as numbers and by one column at a time", async () => {
      const user = userEvent.setup()
      render(<DataTable columns={columns} data={fruits} getRowId={getRowId} />)

      await user.click(sortButton("Name"))
      await user.click(sortButton("Price"))

      expect(names()).toEqual(["Cherry", "Apple", "Banana"])
      expect(header("Name")).toHaveAttribute("aria-sort", "none")
      expect(header("Price")).toHaveAttribute("aria-sort", "ascending")
    })

    it("starts from the default sorting", () => {
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          defaultSorting={{ id: "price", desc: true }}
        />
      )

      expect(names()).toEqual(["Banana", "Apple", "Cherry"])
    })

    it("reports the sorting and leaves the rows alone when the caller sorts", async () => {
      const user = userEvent.setup()
      const onSortingChange = vi.fn()
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          manualSorting
          sorting={{ id: "name", desc: false }}
          onSortingChange={onSortingChange}
        />
      )

      expect(names()).toEqual(["Banana", "Cherry", "Apple"])
      expect(header("Name")).toHaveAttribute("aria-sort", "ascending")

      await user.click(sortButton("Name"))

      expect(onSortingChange).toHaveBeenCalledTimes(1)
      expect(onSortingChange).toHaveBeenCalledWith({ id: "name", desc: true })
      // Controlled: the prop did not change, so neither does the table.
      expect(names()).toEqual(["Banana", "Cherry", "Apple"])
      expect(header("Name")).toHaveAttribute("aria-sort", "ascending")
    })
  })

  describe("selection", () => {
    it("has no checkbox unless it is selectable", () => {
      render(<DataTable columns={columns} data={fruits} getRowId={getRowId} />)

      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
    })

    it("reports the ids of the selected rows", async () => {
      const user = userEvent.setup()
      const onSelectionChange = vi.fn()
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          selectable
          selectRowLabel={(row) => `Select ${row.name}`}
          onSelectionChange={onSelectionChange}
        />
      )

      await user.click(screen.getByRole("checkbox", { name: "Select Cherry" }))
      expect(onSelectionChange).toHaveBeenLastCalledWith(["c"])

      await user.click(screen.getByRole("checkbox", { name: "Select Apple" }))
      expect(onSelectionChange).toHaveBeenLastCalledWith(["c", "a"])

      await user.click(screen.getByRole("checkbox", { name: "Select Cherry" }))
      expect(onSelectionChange).toHaveBeenLastCalledWith(["a"])
    })

    it("selects and clears every row with the header checkbox", async () => {
      const user = userEvent.setup()
      const onSelectionChange = vi.fn()
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          selectable
          onSelectionChange={onSelectionChange}
        />
      )
      const all = screen.getByRole("checkbox", { name: "Select all" })

      await user.click(all)
      expect(onSelectionChange).toHaveBeenLastCalledWith(["b", "c", "a"])
      expect(all).toBeChecked()

      await user.click(all)
      expect(onSelectionChange).toHaveBeenLastCalledWith([])
      expect(all).not.toBeChecked()
    })

    it("shows a partial selection in the header checkbox", () => {
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          selectable
          selectedIds={["c"]}
          selectRowLabel={(row) => `Select ${row.name}`}
        />
      )

      expect(screen.getByRole("checkbox", { name: "Select all" })).toHaveAttribute(
        "aria-checked",
        "mixed"
      )
      expect(screen.getByRole("checkbox", { name: "Select Cherry" })).toBeChecked()
      expect(screen.getByRole("checkbox", { name: "Select Apple" })).not.toBeChecked()
    })

    it("shows the selection it is given, not the one that was clicked", async () => {
      const user = userEvent.setup()
      const onSelectionChange = vi.fn()
      render(
        <DataTable
          columns={columns}
          data={fruits}
          getRowId={getRowId}
          selectable
          selectedIds={[]}
          selectRowLabel={(row) => `Select ${row.name}`}
          onSelectionChange={onSelectionChange}
        />
      )

      await user.click(screen.getByRole("checkbox", { name: "Select Apple" }))

      expect(onSelectionChange).toHaveBeenCalledWith(["a"])
      expect(screen.getByRole("checkbox", { name: "Select Apple" })).not.toBeChecked()
    })
  })

  describe("states", () => {
    it("shows placeholder rows while loading", () => {
      render(
        <DataTable columns={columns} data={fruits} getRowId={getRowId} loading loadingRows={4} />
      )

      expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true")
      expect(screen.queryByText("Banana")).not.toBeInTheDocument()
      const [, body] = screen.getAllByRole("rowgroup")
      expect(within(body).getAllByRole("row")).toHaveLength(4)
    })

    it("says that there are no rows", () => {
      render(<DataTable columns={columns} data={[]} getRowId={getRowId} />)

      expect(screen.getByText("No results.")).toBeInTheDocument()
      expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "false")
    })

    it("shows the empty content it is given, across every column", () => {
      render(
        <DataTable
          columns={columns}
          data={[]}
          getRowId={getRowId}
          selectable
          empty={<span>No fruit yet</span>}
        />
      )

      expect(screen.getByText("No fruit yet").closest("td")).toHaveAttribute("colspan", "4")
    })

    it("shows no empty text while loading", () => {
      render(<DataTable columns={columns} data={[]} getRowId={getRowId} loading />)

      expect(screen.queryByText("No results.")).not.toBeInTheDocument()
    })
  })
})
