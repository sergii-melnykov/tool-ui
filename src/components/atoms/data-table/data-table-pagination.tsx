"use client"

import { ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@/components/atoms/button/button"
import { NativeSelect, NativeSelectOption } from "@/components/atoms/native-select/native-select"
import { cn } from "@/utils/index"

import type { DataTablePaginationProps } from "./data-table-pagination.types"

const DEFAULT_PAGE_SIZES = [10, 20, 50]

function defaultRangeLabel(from: number, to: number, total: number) {
  return total === 0 ? "0 of 0" : `${String(from)}–${String(to)} of ${String(total)}`
}

/**
 * Range of the page in view, previous and next, and an optional page size control.
 * It holds no state. Works under a `DataTable` or under any list.
 *
 * @example
 * ```tsx
 * <DataTablePagination page={page} pageSize={20} total={total} onPageChange={setPage} />
 * ```
 */
export function DataTablePagination({
  page,
  pageSize,
  total,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_PAGE_SIZES,
  disabled = false,
  rangeLabel = defaultRangeLabel,
  previousLabel = "Previous page",
  nextLabel = "Next page",
  pageSizeLabel = "Rows per page",
  className
}: DataTablePaginationProps) {
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(page * pageSize, total)

  return (
    <div
      data-slot="data-table-pagination"
      className={cn("flex flex-wrap items-center justify-end gap-x-6 gap-y-2 text-sm", className)}
    >
      {onPageSizeChange && (
        <label className="flex items-center gap-2 text-muted-foreground">
          {pageSizeLabel}
          <NativeSelect
            size="sm"
            aria-label={pageSizeLabel}
            value={String(pageSize)}
            disabled={disabled}
            onChange={(event) => {
              onPageSizeChange(Number(event.target.value))
            }}
          >
            {pageSizeOptions.map((option) => (
              <NativeSelectOption key={option} value={String(option)}>
                {option}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
      )}
      <span className="text-muted-foreground tabular-nums" aria-live="polite">
        {rangeLabel(from, to, total)}
      </span>
      <div className="flex items-center gap-1">
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={previousLabel}
          disabled={disabled || page <= 1}
          onClick={() => {
            onPageChange(page - 1)
          }}
        >
          <ChevronLeft aria-hidden="true" className="rtl:rotate-180" />
        </Button>
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={nextLabel}
          disabled={disabled || to >= total}
          onClick={() => {
            onPageChange(page + 1)
          }}
        >
          <ChevronRight aria-hidden="true" className="rtl:rotate-180" />
        </Button>
      </div>
    </div>
  )
}
