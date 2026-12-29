"use client"

import * as React from "react"
import {
  createCoreRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  tableFeatures,
  useTable
} from "@tanstack/react-table"
import type { ColumnDef, RowSelectionState, SortingState, Updater } from "@tanstack/react-table"
import { ArrowDown, ArrowUp, ChevronsUpDown } from "lucide-react"

import { Button } from "@/components/atoms/button/button"
import { Checkbox } from "@/components/atoms/checkbox/checkbox"
import { Skeleton } from "@/components/atoms/skeleton/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from "@/components/atoms/table/table"
import { cn } from "@/utils/index"

import { DataTablePagination } from "./data-table-pagination"
import type { DataTablePaginationState } from "./data-table-pagination.types"
import type {
  DataTableColumn,
  DataTableProps,
  DataTableRow,
  DataTableSorting
} from "./data-table.types"

const features = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  rowPaginationFeature,
  coreRowModel: createCoreRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel()
})

type Features = typeof features

function resolve<T>(updater: Updater<T>, previous: T): T {
  return typeof updater === "function" ? (updater as (old: T) => T)(previous) : updater
}

function toSelectionState(ids: string[]): RowSelectionState {
  return Object.fromEntries(ids.map((id) => [id, true]))
}

function toSelectedIds(state: RowSelectionState): string[] {
  return Object.keys(state)
}

function cellText(value: unknown): React.ReactNode {
  if (typeof value === "string" || typeof value === "number") return value
  if (typeof value === "boolean" || typeof value === "bigint") return String(value)
  return null
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" })

/** A value that has no place in an order: such rows stay at the end in both directions. */
function sortValue(value: unknown): unknown {
  if (value === null || value === "" || (typeof value === "number" && Number.isNaN(value))) {
    return undefined
  }
  return value
}

/**
 * One order for every column: numbers, dates and booleans by value, anything else as text
 * by the rules of the language, without case and with numbers inside text by their value.
 */
function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "number" && typeof b === "number") return a - b
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime()
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b)
  return collator.compare(String(a), String(b))
}

const SORT_ICON = { asc: ArrowUp, desc: ArrowDown } as const
const ARIA_SORT = { asc: "ascending", desc: "descending" } as const

/**
 * Table of rows with optional sorting and row selection.
 *
 * Sorting and selection are kept by the table, or given by the caller with
 * `sorting` and `selectedIds`. With `manualSorting` the caller sorts the rows
 * (server side): the table reports the sorting and shows `data` as it is.
 *
 * With `pagination` or `defaultPagination` the table has pages and shows a
 * `DataTablePagination`. With `manualPagination` the caller pages: `data` is one
 * page, and `rowCount` is the number of rows over all pages.
 *
 * @example
 * ```tsx
 * <DataTable
 *   columns={[
 *     { id: "name", header: "Name", accessor: (row) => row.name, sortable: true },
 *     { id: "price", header: "Price", accessor: (row) => row.price, align: "end" }
 *   ]}
 *   data={rows}
 *   getRowId={(row) => row.id}
 *   selectable
 *   onSelectionChange={setSelectedIds}
 * />
 * ```
 */
export function DataTable<TData extends DataTableRow>({
  columns,
  data,
  getRowId,
  rowClassName,
  sorting,
  defaultSorting = null,
  onSortingChange,
  manualSorting = false,
  enableSortingRemoval = true,
  selectable = false,
  selectedIds,
  onSelectionChange,
  selectRowLabel,
  selectAllLabel = "Select all",
  pagination,
  defaultPagination,
  onPaginationChange,
  manualPagination = false,
  rowCount,
  pageSizeOptions,
  loading = false,
  loadingRows = 5,
  empty = "No results.",
  className
}: DataTableProps<TData>) {
  const [ownSorting, setOwnSorting] = React.useState<DataTableSorting | null>(defaultSorting)
  const [ownSelection, setOwnSelection] = React.useState<RowSelectionState>({})
  const [ownPagination, setOwnPagination] = React.useState(defaultPagination)

  const givenPagination = pagination ?? ownPagination
  const paged = givenPagination !== undefined
  const total = manualPagination ? (rowCount ?? data.length) : data.length
  // The table cuts the rows itself: a page after the last (the data shrank) is the last one.
  const currentPagination =
    givenPagination && !manualPagination
      ? {
          page: Math.min(
            Math.max(givenPagination.page, 1),
            Math.max(1, Math.ceil(total / givenPagination.pageSize))
          ),
          pageSize: givenPagination.pageSize
        }
      : givenPagination

  const changePagination = (next: DataTablePaginationState) => {
    if (pagination === undefined) setOwnPagination(next)
    onPaginationChange?.(next)
  }

  const currentSorting = sorting === undefined ? ownSorting : sorting
  const sortingState = React.useMemo<SortingState>(
    () => (currentSorting ? [{ id: currentSorting.id, desc: currentSorting.desc }] : []),
    [currentSorting]
  )
  const selectionState = React.useMemo<RowSelectionState>(
    () => (selectedIds === undefined ? ownSelection : toSelectionState(selectedIds)),
    [selectedIds, ownSelection]
  )

  const columnDefs = React.useMemo<ColumnDef<Features, TData>[]>(
    () =>
      columns.map((column) => ({
        id: column.id,
        accessorFn: (row: TData) => sortValue(column.accessor?.(row)),
        enableSorting: Boolean(column.sortable),
        sortFn: (rowA, rowB, columnId) =>
          compareValues(rowA.getValue(columnId), rowB.getValue(columnId)),
        sortUndefined: "last" as const
      })),
    [columns]
  )

  const table = useTable<Features, TData>({
    features,
    data,
    columns: columnDefs,
    getRowId,
    state: {
      sorting: sortingState,
      rowSelection: selectionState,
      pagination: {
        pageIndex: currentPagination ? currentPagination.page - 1 : 0,
        pageSize: currentPagination ? currentPagination.pageSize : Math.max(data.length, 1)
      }
    },
    manualSorting,
    enableSortingRemoval,
    // Without pages, and when the caller pages, every given row is shown.
    manualPagination: manualPagination || !paged,
    rowCount: total,
    autoResetPageIndex: false,
    enableMultiSort: false,
    sortDescFirst: false,
    enableRowSelection: selectable,
    onSortingChange: (updater) => {
      const state = resolve(updater, sortingState)
      const next = state.length > 0 ? { id: state[0].id, desc: state[0].desc } : null
      if (sorting === undefined) setOwnSorting(next)
      onSortingChange?.(next)
      // The table reordered the rows itself: the page in view no longer means anything.
      if (
        currentPagination &&
        !manualSorting &&
        !manualPagination &&
        currentPagination.page !== 1
      ) {
        changePagination({ page: 1, pageSize: currentPagination.pageSize })
      }
    },
    onRowSelectionChange: (updater) => {
      const next = resolve(updater, selectionState)
      if (selectedIds === undefined) setOwnSelection(next)
      onSelectionChange?.(toSelectedIds(next))
    }
  })

  const columnCount = columns.length + (selectable ? 1 : 0)
  const rows = table.getRowModel().rows
  const alignClass = (column: DataTableColumn<TData>) => column.align === "end" && "text-end"

  return (
    <div data-slot="data-table" className={cn("flex flex-col gap-3", className)}>
      <div className="rounded-md border border-border">
        <Table aria-busy={loading}>
          <TableHeader>
            <TableRow>
              {selectable && (
                <TableHead className="w-10">
                  <Checkbox
                    aria-label={selectAllLabel}
                    disabled={loading || rows.length === 0}
                    checked={
                      table.getIsAllPageRowsSelected()
                        ? true
                        : table.getIsSomePageRowsSelected()
                          ? "indeterminate"
                          : false
                    }
                    onCheckedChange={(value) => {
                      table.toggleAllPageRowsSelected(value === true)
                    }}
                  />
                </TableHead>
              )}
              {columns.map((column) => {
                if (!column.sortable) {
                  return (
                    <TableHead key={column.id} className={cn(alignClass(column), column.className)}>
                      {column.header}
                    </TableHead>
                  )
                }
                const direction = table.getColumn(column.id)?.getIsSorted() || undefined
                const Icon = direction ? SORT_ICON[direction] : ChevronsUpDown
                return (
                  <TableHead
                    key={column.id}
                    aria-sort={direction ? ARIA_SORT[direction] : "none"}
                    className={cn(alignClass(column), column.className)}
                  >
                    <Button
                      variant="ghost"
                      size="sm"
                      className={cn(
                        "h-8 text-sm font-medium text-foreground",
                        column.align === "end" ? "-me-2.5" : "-ms-2.5"
                      )}
                      onClick={() => {
                        table.getColumn(column.id)?.toggleSorting()
                      }}
                    >
                      {column.header}
                      <Icon
                        aria-hidden="true"
                        className={cn(!direction && "text-muted-foreground")}
                      />
                    </Button>
                  </TableHead>
                )
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading &&
              Array.from({ length: loadingRows }, (_, index) => (
                <TableRow key={index} data-slot="data-table-loading-row">
                  {Array.from({ length: columnCount }, (_, cell) => (
                    <TableCell key={cell}>
                      <Skeleton className="h-4 w-full" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!loading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={columnCount} className="h-24 text-center text-muted-foreground">
                  {empty}
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              rows.map((row) => (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? "selected" : undefined}
                  className={rowClassName?.(row.original)}
                >
                  {selectable && (
                    <TableCell className="w-10">
                      <Checkbox
                        aria-label={selectRowLabel?.(row.original) ?? "Select row"}
                        checked={row.getIsSelected()}
                        onCheckedChange={(value) => {
                          row.toggleSelected(value === true)
                        }}
                      />
                    </TableCell>
                  )}
                  {columns.map((column) => (
                    <TableCell key={column.id} className={cn(alignClass(column), column.className)}>
                      {column.cell
                        ? column.cell(row.original)
                        : cellText(column.accessor?.(row.original))}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </div>
      {currentPagination && (
        <DataTablePagination
          page={currentPagination.page}
          pageSize={currentPagination.pageSize}
          total={total}
          disabled={loading}
          pageSizeOptions={pageSizeOptions}
          onPageChange={(page) => {
            changePagination({ page, pageSize: currentPagination.pageSize })
          }}
          onPageSizeChange={(pageSize) => {
            changePagination({ page: 1, pageSize })
          }}
        />
      )}
    </div>
  )
}
