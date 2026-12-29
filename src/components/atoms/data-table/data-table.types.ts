import type * as React from "react"
import type { RowData } from "@tanstack/react-table"

import type { DataTablePaginationState } from "./data-table-pagination.types"

/** A row: an object or an array. */
export type DataTableRow = RowData

export interface DataTableColumn<TData extends DataTableRow> {
  /** Stable id of the column; the id that sorting reports. */
  id: string
  /** Content of the header cell. */
  header: React.ReactNode
  /** Value of a row in this column: sorted on the client, and shown when there is no `cell`. */
  accessor?: (row: TData) => unknown
  /** Content of a body cell. Default: the accessor value, when it is text, a number or a boolean. */
  cell?: (row: TData) => React.ReactNode
  /** The header is a button that changes the sorting. */
  sortable?: boolean
  align?: "start" | "end"
  /** Class of the header and the body cells of the column. */
  className?: string
}

export interface DataTableSorting {
  /** Id of the sorted column. */
  id: string
  desc: boolean
}

export interface DataTableProps<TData extends DataTableRow> {
  columns: DataTableColumn<TData>[]
  /** The rows. With `manualSorting` they are shown in this order. */
  data: TData[]
  getRowId: (row: TData) => string
  /** Class added to a row of the body. `undefined`: the default classes only. */
  rowClassName?: (row: TData) => string | undefined

  /** Sorting in use (controlled). `null`: none. Leave out for sorting kept by the table. */
  sorting?: DataTableSorting | null
  defaultSorting?: DataTableSorting | null
  onSortingChange?: (sorting: DataTableSorting | null) => void
  /** The caller sorts (server side): the table reports the sorting and never reorders the rows. */
  manualSorting?: boolean
  /**
   * The third click on a header clears the sorting. With `false` a click on the sorted column
   * only toggles between ascending and descending. Default: true.
   */
  enableSortingRemoval?: boolean

  /** Adds a column of checkboxes. */
  selectable?: boolean
  /**
   * Ids of the selected rows (controlled). Leave out for a selection kept by the table.
   * An id stays selected while its row is not in `data` (another page, or a deleted row):
   * the caller drops the ids it no longer wants.
   */
  selectedIds?: string[]
  onSelectionChange?: (selectedIds: string[]) => void
  /** Accessible name of the checkbox of a row. Default: "Select row". */
  selectRowLabel?: (row: TData) => string
  /** Accessible name of the checkbox in the header. Default: "Select all". */
  selectAllLabel?: string

  /**
   * Page in view (controlled). With it, or with `defaultPagination`, the table has pages and
   * shows the pagination under the rows.
   */
  pagination?: DataTablePaginationState
  defaultPagination?: DataTablePaginationState
  /** Called with the new page; a new page size comes with page 1. */
  onPaginationChange?: (pagination: DataTablePaginationState) => void
  /** The caller pages (server side): `data` is one page and is shown whole. Needs `rowCount`. */
  manualPagination?: boolean
  /** Number of rows over all pages, with `manualPagination`. */
  rowCount?: number
  /** Choices of the page size. Default: 10, 20, 50. */
  pageSizeOptions?: number[]

  /** Shows placeholder rows in place of the data. */
  loading?: boolean
  /** Number of placeholder rows. Default: 5. */
  loadingRows?: number
  /** Shown when there is no row and the table is not loading. Default: "No results." */
  empty?: React.ReactNode

  className?: string
}
