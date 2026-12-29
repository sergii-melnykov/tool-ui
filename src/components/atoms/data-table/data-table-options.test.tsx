import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import type { DataTableColumn, DataTableProps, DataTableSorting } from "./data-table.types"

type Fruit = { id: string; name: string }

const fruits: Fruit[] = [
  { id: "b", name: "Banana" },
  { id: "a", name: "Apple" }
]

const columns: DataTableColumn<Fruit>[] = [
  { id: "name", header: "Name", accessor: (row) => row.name, sortable: true }
]

const tableProps = { columns, data: fruits, getRowId: (row: Fruit) => row.id }

const bodyRow = (name: string) => screen.getByRole("row", { name })

/** A caller that keeps the sorting and gives it back to the table. */
function ControlledTable({ onSortingChange, ...props }: DataTableProps<Fruit>) {
  const [sorting, setSorting] = useState<DataTableSorting | null>(null)
  return (
    <DataTable
      {...props}
      sorting={sorting}
      onSortingChange={(next) => {
        setSorting(next)
        onSortingChange?.(next)
      }}
    />
  )
}

describe("DataTable options", () => {
  it("adds the class of rowClassName to its row and keeps the default classes", () => {
    const plain = render(<DataTable {...tableProps} />)
    const defaultClasses = bodyRow("Apple").className
    plain.unmount()

    render(
      <DataTable
        {...tableProps}
        rowClassName={(row) => (row.id === "b" ? "row-existing" : undefined)}
      />
    )

    expect(bodyRow("Banana")).toHaveClass(defaultClasses, "row-existing")
    expect(bodyRow("Apple")).toHaveAttribute("class", defaultClasses)
  })

  it.each([
    { name: "kept and sorted by the table", Table: DataTable<Fruit>, manualSorting: false },
    {
      name: "kept by the table, sorted by the caller",
      Table: DataTable<Fruit>,
      manualSorting: true
    },
    {
      name: "kept by the caller, sorted by the table",
      Table: ControlledTable,
      manualSorting: false
    },
    { name: "kept and sorted by the caller", Table: ControlledTable, manualSorting: true }
  ])(
    "toggles between ascending and descending without sorting removal: $name",
    async ({ Table, manualSorting }) => {
      const user = userEvent.setup()
      const onSortingChange = vi.fn()
      render(
        <Table
          {...tableProps}
          manualSorting={manualSorting}
          enableSortingRemoval={false}
          onSortingChange={onSortingChange}
        />
      )

      for (let click = 0; click < 4; click++) {
        await user.click(screen.getByRole("button", { name: "Name" }))
      }

      expect(onSortingChange.mock.calls).toEqual([
        [{ id: "name", desc: false }],
        [{ id: "name", desc: true }],
        [{ id: "name", desc: false }],
        [{ id: "name", desc: true }]
      ])
    }
  )
})
