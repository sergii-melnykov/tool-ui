export interface DataTablePaginationState {
  /** Page in view, from 1. */
  page: number
  /** Rows of one page. */
  pageSize: number
}

export interface DataTablePaginationProps extends DataTablePaginationState {
  /** Number of rows over all pages. */
  total: number
  onPageChange: (page: number) => void
  /**
   * Called with the page size the user picked; the caller decides the page that follows
   * (usually the first). Without it there is no page size control.
   */
  onPageSizeChange?: (pageSize: number) => void
  /** Choices of the page size control. Default: 10, 20, 50. */
  pageSizeOptions?: number[]
  /** Disables every control, for example while a page loads. */
  disabled?: boolean
  /** Text of the range. Default: "11–20 of 25", and "0 of 0" without rows. */
  rangeLabel?: (from: number, to: number, total: number) => string
  previousLabel?: string
  nextLabel?: string
  pageSizeLabel?: string
  className?: string
}
