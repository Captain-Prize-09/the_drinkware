import type { ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export interface Column<T> {
  key: string;
  header: string;
  render: (row: T) => ReactNode;
  className?: string;
  align?: 'left' | 'right';
}

/** Responsive data table: a real table on wide screens, stacked rows on phones. */
export function Table<T>({ columns, rows, rowKey, onRowClick, empty = 'Nothing to show yet.' }: { columns: Column<T>[]; rows: T[]; rowKey: (r: T) => string; onRowClick?: (r: T) => void; empty?: string }) {
  if (!rows.length) return <p className="rounded-sm border border-dashed border-line px-4 py-10 text-center text-sm text-ink-mute">{empty}</p>;
  return (
    <div className="overflow-x-auto rounded-sm border border-line bg-white">
      <table className="w-full text-sm">
        <thead className="hidden bg-cream/60 text-left text-xs text-ink-soft md:table-header-group">
          <tr>{columns.map((c) => <th key={c.key} scope="col" className={`px-4 py-2.5 font-semibold ${c.align === 'right' ? 'text-right' : ''}`}>{c.header}</th>)}</tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={rowKey(r)} onClick={onRowClick ? () => onRowClick(r) : undefined}
              className={`block px-4 py-3 md:table-row md:p-0 ${onRowClick ? 'cursor-pointer hover:bg-rice' : ''}`}>
              {columns.map((c) => (
                <td key={c.key} className={`flex justify-between gap-4 py-1 md:table-cell md:px-4 md:py-3 ${c.align === 'right' ? 'md:text-right' : ''} ${c.className ?? ''}`}>
                  <span className="text-ink-mute md:hidden">{c.header}</span>
                  <span className={`text-right ${c.align === 'right' ? '' : 'md:text-left'}`}>{c.render(r)}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <nav className="mt-6 flex items-center justify-center gap-3 text-sm" aria-label="Pagination">
      <button className="flex h-9 items-center gap-1 rounded-xs px-2 hover:bg-cream disabled:opacity-40" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        <ChevronLeft className="h-4 w-4" /> Previous
      </button>
      <span className="text-ink-soft">Page {page} of {totalPages}</span>
      <button className="flex h-9 items-center gap-1 rounded-xs px-2 hover:bg-cream disabled:opacity-40" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>
        Next <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}
