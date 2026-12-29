import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"

import { DataTable } from "./data-table"
import { DataTableDesignSpec } from "./data-table-design-spec"
import { DataTableExample, paymentColumns, payments, type Payment } from "./data-table-example"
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
