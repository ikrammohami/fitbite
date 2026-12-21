import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Reusable Pagination component
 * 
 * @param {number} currentPage - Active page (1-indexed)
 * @param {number} totalPages - Total number of pages
 * @param {number} totalItems - Total count of items
 * @param {number} pageSize - Number of items per page
 * @param {function} onPageChange - Callback when a page is selected (newPage) => void
 * @param {string} itemLabel - Label for items (default: "items")
 */
export default function Pagination({
  currentPage = 1,
  totalPages,
  totalItems = 0,
  pageSize = 10,
  onPageChange,
  itemLabel = 'items',
}) {
  const effectiveTotalPages = totalPages ?? Math.max(1, Math.ceil(totalItems / pageSize));
  if (effectiveTotalPages <= 1) return null;

  const startIdx = totalItems === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, totalItems);

  // Generate page numbers with ellipsis if needed
  const getPageNumbers = () => {
    const pages = [];
    const maxVisible = 5;

    if (effectiveTotalPages <= maxVisible) {
      for (let i = 1; i <= effectiveTotalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      let start = Math.max(2, currentPage - 1);
      let end = Math.min(effectiveTotalPages - 1, currentPage + 1);

      if (currentPage <= 3) {
        end = 4;
      } else if (currentPage >= effectiveTotalPages - 2) {
        start = effectiveTotalPages - 3;
      }

      if (start > 2) pages.push('...');
      for (let i = start; i <= end; i++) pages.push(i);
      if (end < effectiveTotalPages - 1) pages.push('...');
      pages.push(effectiveTotalPages);
    }

    return pages;
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0.75rem 1rem',
        borderTop: '1px solid var(--color-border)',
        flexWrap: 'wrap',
        gap: '0.75rem',
        fontSize: '0.85rem',
        color: 'var(--color-text-secondary)',
      }}
    >
      <div>
        Showing <strong style={{ color: 'var(--color-text)' }}>{startIdx}</strong> to{' '}
        <strong style={{ color: 'var(--color-text)' }}>{endIdx}</strong> of{' '}
        <strong style={{ color: 'var(--color-text)' }}>{totalItems}</strong> {itemLabel}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          style={{
            padding: '0.3rem 0.5rem',
            opacity: currentPage <= 1 ? 0.4 : 1,
            cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.2rem',
          }}
          title="Previous Page"
        >
          <ChevronLeft size={14} />
          <span>Prev</span>
        </button>

        {getPageNumbers().map((p, idx) =>
          p === '...' ? (
            <span key={`dots-${idx}`} style={{ padding: '0 0.35rem', color: 'var(--color-text-muted)' }}>
              ...
            </span>
          ) : (
            <button
              key={`page-${p}`}
              type="button"
              className={`btn btn-xs ${currentPage === p ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onPageChange(p)}
              style={{
                minWidth: '28px',
                height: '28px',
                padding: '0 0.4rem',
                borderRadius: '6px',
                fontWeight: currentPage === p ? 600 : 400,
              }}
            >
              {p}
            </button>
          )
        )}

        <button
          type="button"
          className="btn btn-ghost btn-xs"
          disabled={currentPage >= effectiveTotalPages}
          onClick={() => onPageChange(currentPage + 1)}
          style={{
            padding: '0.3rem 0.5rem',
            opacity: currentPage >= effectiveTotalPages ? 0.4 : 1,
            cursor: currentPage >= effectiveTotalPages ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.2rem',
          }}
          title="Next Page"
        >
          <span>Next</span>
          <ChevronRight size={14} />
        </button>
      </div>
    </div>
  );
}
