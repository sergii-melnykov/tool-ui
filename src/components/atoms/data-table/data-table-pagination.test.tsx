import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { DataTable } from "./data-table"
import { DataTablePagination } from "./data-table-pagination"
import type { DataTableColumn } from "./data-table.types"

const previous = () => screen.getByRole("button", { name: "Previous page" })
const next = () => screen.getByRole("button", { name: "Next page" })

describe("DataTablePagination", () => {
  it("shows the range of the page and the total", () => {
    render(<DataTablePagination page={2} pageSize={10} total={25} onPageChange={() => {}} />)

    expect(screen.getByText("11–20 of 25")).toBeInTheDocument()
  })

  it("ends the range at the total on a short last page", () => {
    render(<DataTablePagination page={3} pageSize={10} total={25} onPageChange={() => {}} />)

    expect(screen.getByText("21–25 of 25")).toBeInTheDocument()
  })

  it("has nothing to page without rows", () => {
    render(<DataTablePagination page={1} pageSize={10} total={0} onPageChange={() => {}} />)

    expect(screen.getByText("0 of 0")).toBeInTheDocument()
    expect(previous()).toBeDisabled()
    expect(next()).toBeDisabled()
  })

  it("goes forward from the first page only", async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<DataTablePagination page={1} pageSize={10} total={25} onPageChange={onPageChange} />)

    expect(previous()).toBeDisabled()
    await user.click(next())

    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it("goes back from the last page only", async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    render(<DataTablePagination page={3} pageSize={10} total={25} onPageChange={onPageChange} />)

    expect(next()).toBeDisabled()
    await user.click(previous())

    expect(onPageChange).toHaveBeenCalledTimes(1)
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it("treats a full last page as the last", () => {
    render(<DataTablePagination page={2} pageSize={10} total={20} onPageChange={() => {}} />)

    expect(next()).toBeDisabled()
    expect(previous()).toBeEnabled()
  })

  it("reports a new page size", async () => {
    const user = userEvent.setup()
    const onPageChange = vi.fn()
    const onPageSizeChange = vi.fn()
    render(
      <DataTablePagination
        page={2}
        pageSize={10}
        total={95}
        onPageChange={onPageChange}
        onPageSizeChange={onPageSizeChange}
        pageSizeOptions={[10, 25, 100]}
      />
    )
    const size = screen.getByRole("combobox", { name: "Rows per page" })

    expect(size).toHaveValue("10")
    expect(
      within(size)
        .getAllByRole("option")
        .map((option) => option.textContent)
    ).toEqual(["10", "25", "100"])

    await user.selectOptions(size, "25")

    expect(onPageSizeChange).toHaveBeenCalledTimes(1)
    expect(onPageSizeChange).toHaveBeenCalledWith(25)
    expect(onPageChange).not.toHaveBeenCalled()
  })

  it("has no page size control when nobody listens", () => {
    render(<DataTablePagination page={1} pageSize={10} total={25} onPageChange={() => {}} />)

    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
  })

  it("disables every control", () => {
    render(
      <DataTablePagination
        page={2}
        pageSize={10}
        total={95}
        onPageChange={() => {}}
        onPageSizeChange={() => {}}
        disabled
      />
    )

    expect(previous()).toBeDisabled()
    expect(next()).toBeDisabled()
    expect(screen.getByRole("combobox", { name: "Rows per page" })).toBeDisabled()
  })

  it("uses the texts it is given", () => {
    render(
      <DataTablePagination
        page={1}
        pageSize={10}
        total={25}
        onPageChange={() => {}}
        rangeLabel={(from, to, total) => `${String(from)} to ${String(to)} / ${String(total)}`}
        previousLabel="Back"
        nextLabel="Forward"
      />
    )

    expect(screen.getByText("1 to 10 / 25")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Forward" })).toBeInTheDocument()
  })
})

type Fruit = { id: string; name: string }

const fruits: Fruit[] = [
  { id: "b", name: "Banana" },
  { id: "c", name: "Cherry" },
  { id: "a", name: "Apple" }
]

const columns: DataTableColumn<Fruit>[] = [
  { id: "name", header: "Name", accessor: (row) => row.name, sortable: true }
]

const getRowId = (row: Fruit) => row.id

function names() {
  const [, body] = screen.getAllByRole("rowgroup")
  return within(body)
    .getAllByRole("row")
    .map((row) => within(row).getAllByRole("cell").at(-1)?.textContent)
}

describe("DataTable with pages", () => {
  it("has no pagination unless it is asked for", () => {
    render(<DataTable columns={columns} data={fruits} getRowId={getRowId} />)

    expect(screen.queryByRole("button", { name: "Next page" })).not.toBeInTheDocument()
    expect(names()).toEqual(["Banana", "Cherry", "Apple"])
  })

  it("cuts the rows to the page and moves between pages", async () => {
    const user = userEvent.setup()
    const onPaginationChange = vi.fn()
    render(
      <DataTable
        columns={columns}
        data={fruits}
        getRowId={getRowId}
        defaultPagination={{ page: 1, pageSize: 2 }}
        onPaginationChange={onPaginationChange}
      />
    )

    expect(names()).toEqual(["Banana", "Cherry"])
    expect(screen.getByText("1–2 of 3")).toBeInTheDocument()

    await user.click(next())

    expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 2, pageSize: 2 })
    expect(names()).toEqual(["Apple"])
    expect(screen.getByText("3–3 of 3")).toBeInTheDocument()
    expect(next()).toBeDisabled()
  })

  it("shows the given page whole and reports the next one when the caller pages", async () => {
    const user = userEvent.setup()
    const onPaginationChange = vi.fn()
    render(
      <DataTable
        columns={columns}
        data={fruits}
        getRowId={getRowId}
        manualPagination
        rowCount={30}
        pagination={{ page: 2, pageSize: 2 }}
        onPaginationChange={onPaginationChange}
      />
    )

    expect(names()).toEqual(["Banana", "Cherry", "Apple"])
    expect(screen.getByText("3–4 of 30")).toBeInTheDocument()

    await user.click(next())

    expect(onPaginationChange).toHaveBeenCalledTimes(1)
    expect(onPaginationChange).toHaveBeenCalledWith({ page: 3, pageSize: 2 })
    // Controlled: the prop did not change, so neither does the table.
    expect(names()).toEqual(["Banana", "Cherry", "Apple"])
    expect(screen.getByText("3–4 of 30")).toBeInTheDocument()
  })

  it("returns to the first page with a new page size", async () => {
    const user = userEvent.setup()
    const onPaginationChange = vi.fn()
    render(
      <DataTable
        columns={columns}
        data={fruits}
        getRowId={getRowId}
        defaultPagination={{ page: 2, pageSize: 2 }}
        pageSizeOptions={[2, 3]}
        onPaginationChange={onPaginationChange}
      />
    )

    await user.selectOptions(screen.getByRole("combobox", { name: "Rows per page" }), "3")

    expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 1, pageSize: 3 })
    expect(names()).toEqual(["Banana", "Cherry", "Apple"])
  })

  it("returns to the first page when the table sorts", async () => {
    const user = userEvent.setup()
    const onPaginationChange = vi.fn()
    render(
      <DataTable
        columns={columns}
        data={fruits}
        getRowId={getRowId}
        defaultPagination={{ page: 2, pageSize: 2 }}
        onPaginationChange={onPaginationChange}
      />
    )

    await user.click(screen.getByRole("button", { name: "Name" }))

    expect(onPaginationChange).toHaveBeenLastCalledWith({ page: 1, pageSize: 2 })
    expect(names()).toEqual(["Apple", "Banana"])
  })

  it("selects with the header checkbox the rows of the page only", async () => {
    const user = userEvent.setup()
    const onSelectionChange = vi.fn()
    render(
      <DataTable
        columns={columns}
        data={fruits}
        getRowId={getRowId}
        selectable
        defaultPagination={{ page: 1, pageSize: 2 }}
        onSelectionChange={onSelectionChange}
      />
    )

    await user.click(screen.getByRole("checkbox", { name: "Select all" }))

    expect(onSelectionChange).toHaveBeenLastCalledWith(["b", "c"])
  })
})
