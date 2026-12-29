"use client"

import { useState } from "react"

import { Badge } from "@/components/atoms/badge/badge"

import { DataTable } from "./data-table"
import type { DataTableColumn } from "./data-table.types"

export type Payment = {
  id: string
  status: "Success" | "Processing" | "Failed"
  email: string
  amount: number
}

export const payments: Payment[] = [
  { id: "pay-1", status: "Success", email: "ken99@yahoo.com", amount: 316 },
  { id: "pay-2", status: "Success", email: "abe45@gmail.com", amount: 242 },
  { id: "pay-3", status: "Processing", email: "monserrat44@gmail.com", amount: 837 },
  { id: "pay-4", status: "Success", email: "silas22@gmail.com", amount: 874 },
  { id: "pay-5", status: "Failed", email: "carmella@hotmail.com", amount: 721 }
]

const STATUS_VARIANT = {
  Success: "success",
  Processing: "secondary",
  Failed: "destructive"
} as const

const amountFormat = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" })

export const paymentColumns: DataTableColumn<Payment>[] = [
  {
    id: "status",
    header: "Status",
    cell: (row) => <Badge variant={STATUS_VARIANT[row.status]}>{row.status}</Badge>
  },
  { id: "email", header: "Email", accessor: (row) => row.email, sortable: true },
  {
    id: "amount",
    header: "Amount",
    accessor: (row) => row.amount,
    cell: (row) => amountFormat.format(row.amount),
    sortable: true,
    align: "end"
  }
]

/** Story and design-spec example: sorting and selection kept by the table. */
export function DataTableExample({ className }: { className?: string }) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])

  return (
    <div className={className}>
      <DataTable
        columns={paymentColumns}
        data={payments}
        getRowId={(row) => row.id}
        selectable
        selectedIds={selectedIds}
        onSelectionChange={setSelectedIds}
        selectRowLabel={(row) => `Select ${row.email}`}
      />
      <p className="pt-2 text-sm text-muted-foreground">
        {selectedIds.length} of {payments.length} row(s) selected.
      </p>
    </div>
  )
}
