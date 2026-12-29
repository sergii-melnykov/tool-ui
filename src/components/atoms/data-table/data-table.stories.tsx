import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { DataTable } from "./data-table"
import { DataTableDesignSpec } from "./data-table-design-spec"
import { DataTableExample, paymentColumns, payments, type Payment } from "./data-table-example"
import { DataTablePagination } from "./data-table-pagination"
import type { DataTablePaginationState } from "./data-table-pagination.types"
import type { DataTableSorting } from "./data-table.types"

const meta: Meta<typeof DataTable<Payment>> = {
  title: "Atoms/DataTable",
  component: DataTable,
  tags: ["autodocs"],
  parameters: { layout: "centered" }
}

export default meta
type Story = StoryObj<typeof DataTable<Payment>>

export const DesignSpec: Story = {
  render: () => <DataTableDesignSpec />,
  parameters: {
    layout: "fullscreen",
    docs: {
      disable: true
    }
  }
}

export const Default: Story = {
  render: () => <DataTableExample className="w-[558px] max-w-full" />
}

/** The caller owns the order: here it sorts in the story, as a server would. */
function ServerSorted() {
  const [sorting, setSorting] = useState<DataTableSorting | null>({ id: "amount", desc: true })
  const rows = [...payments].sort((a, b) => {
    if (!sorting) return 0
    const order = sorting.id === "amount" ? a.amount - b.amount : a.email.localeCompare(b.email)
    return sorting.desc ? -order : order
  })

  return (
    <DataTable
      className="w-[558px] max-w-full"
      columns={paymentColumns}
      data={rows}
      getRowId={(row) => row.id}
      manualSorting
      sorting={sorting}
      onSortingChange={setSorting}
    />
  )
}

export const ManualSorting: Story = {
  name: "Manual sorting",
  render: () => <ServerSorted />
}

export const Loading: Story = {
  args: {
    className: "w-[558px] max-w-full",
    columns: paymentColumns,
    data: [],
    getRowId: (row) => row.id,
    selectable: true,
    loading: true
  }
}

export const Empty: Story = {
  args: {
    className: "w-[558px] max-w-full",
    columns: paymentColumns,
    data: [],
    getRowId: (row) => row.id,
    empty: "No payments yet."
  }
}

export const WithPages: Story = {
  name: "With pages",
  args: {
    className: "w-[558px] max-w-full",
    columns: paymentColumns,
    data: payments,
    getRowId: (row) => row.id,
    rowClassName: (row) => (row.status === "Processing" ? "text-muted-foreground" : undefined),
    enableSortingRemoval: false,
    selectable: true,
    defaultPagination: { page: 1, pageSize: 2 },
    pageSizeOptions: [2, 5]
  }
}

const SERVER_TOTAL = 23

/** The caller pages: the story builds the page in view, as a server would. */
function ServerPaged() {
  const [pagination, setPagination] = useState<DataTablePaginationState>({ page: 1, pageSize: 5 })
  const first = (pagination.page - 1) * pagination.pageSize
  const count = Math.min(pagination.pageSize, SERVER_TOTAL - first)
  const rows = Array.from({ length: count }, (_, index): Payment => {
    const source = payments[(first + index) % payments.length]
    return { ...source, id: `pay-${String(first + index + 1)}` }
  })

  return (
    <DataTable
      className="w-[558px] max-w-full"
      columns={paymentColumns}
      data={rows}
      getRowId={(row) => row.id}
      manualPagination
      rowCount={SERVER_TOTAL}
      pagination={pagination}
      onPaginationChange={setPagination}
      pageSizeOptions={[5, 10]}
    />
  )
}

export const ManualPagination: Story = {
  name: "Manual pagination",
  render: () => <ServerPaged />
}

function PaginationOnly() {
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  return (
    <DataTablePagination
      className="w-[558px] max-w-full"
      page={page}
      pageSize={pageSize}
      total={95}
      onPageChange={setPage}
      onPageSizeChange={(size) => {
        setPageSize(size)
        setPage(1)
      }}
    />
  )
}

export const PaginationAlone: Story = {
  name: "Pagination alone",
  render: () => <PaginationOnly />
}
