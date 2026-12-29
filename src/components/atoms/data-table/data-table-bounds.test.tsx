import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import { DataTablePagination } from "./data-table-pagination"
import type { DataTableColumn } from "./data-table.types"

type Fruit = { id: string; name: string }

const columns: DataTableColumn<Fruit>[] = [
  { id: "name", header: "Name", accessor: (row) => row.name }
]

const getRowId = (row: Fruit) => row.id

function names() {
  const [, body] = screen.getAllByRole("rowgroup")
  return within(body)
    .getAllByRole("row")
    .map((row) => within(row).getAllByRole("cell")[0]?.textContent)
}

describe("DataTablePagination outside its bounds", () => {
  it("shows the last page for a page after the last", () => {
    render(<DataTablePagination page={4} pageSize={10} total={25} onPageChange={() => {}} />)

    expect(screen.getByText("21–25 of 25")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "Previous page" })).toBeEnabled()
  })

  it("goes back from a page after the last to the page before the last", async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<DataTablePagination page={9} pageSize={10} total={25} onPageChange={onPageChange} />)

    await user.click(screen.getByRole("button", { name: "Previous page" }))

    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it("offers the page size in use when it is not among the choices", () => {
    render(
      <DataTablePagination
        page={1}
        pageSize={25}
        total={95}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
      />
    )
    const size = screen.getByRole("combobox", { name: "Rows per page" })

    expect(size).toHaveValue("25")
    expect(
      within(size)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual(["10", "20", "25", "50"])
  })
})

describe("DataTable with fewer rows than its page needs", () => {
  it("shows the last page that has rows", () => {
    render(
      <DataTable
        columns={columns}
        data={[{ id: "a", name: "Apple" }]}
        getRowId={getRowId}
        pagination={{ page: 2, pageSize: 2 }}
      />
    )

    expect(names()).toEqual(["Apple"])
    expect(screen.getByText("1–1 of 1")).toBeInTheDocument()
    expect(screen.queryByText("No results.")).not.toBeInTheDocument()
  })

  it("shows the given page as it is when the caller pages", () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        getRowId={getRowId}
        manualPagination
        rowCount={30}
        pagination={{ page: 2, pageSize: 10 }}
      />
    )

    expect(screen.getByText("No results.")).toBeInTheDocument()
    expect(screen.getByText("11–20 of 30")).toBeInTheDocument()
  })
})
