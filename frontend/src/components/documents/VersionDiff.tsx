'use client';

import { useMemo } from 'react';
import { diffLines } from 'diff';

interface VersionDiffProps {
  /** Content of the older version */
  oldContent: string;
  /** Content of the newer version */
  newContent: string;
  /** Label shown for the older side, e.g. "v2" */
  oldLabel?: string;
  /** Label shown for the newer side, e.g. "v3" */
  newLabel?: string;
}

type DiffLineKind = 'added' | 'removed' | 'unchanged';

interface DiffLine {
  kind: DiffLineKind;
  text: string;
  oldLineNumber: number | null;
  newLineNumber: number | null;
}

/**
 * Flatten diffLines() change objects into per-line rows with
 * old/new line numbers for a unified diff rendering.
 */
function buildDiffRows(oldContent: string, newContent: string): DiffLine[] {
  const changes = diffLines(oldContent, newContent);
  const rows: DiffLine[] = [];
  let oldLine = 1;
  let newLine = 1;

  for (const change of changes) {
    // Split the change value into individual lines, dropping the
    // trailing empty string produced by a terminal newline.
    const lines = change.value.split('\n');
    if (lines.length > 0 && lines[lines.length - 1] === '') {
      lines.pop();
    }

    for (const text of lines) {
      if (change.added) {
        rows.push({
          kind: 'added',
          text,
          oldLineNumber: null,
          newLineNumber: newLine++,
        });
      } else if (change.removed) {
        rows.push({
          kind: 'removed',
          text,
          oldLineNumber: oldLine++,
          newLineNumber: null,
        });
      } else {
        rows.push({
          kind: 'unchanged',
          text,
          oldLineNumber: oldLine++,
          newLineNumber: newLine++,
        });
      }
    }
  }

  return rows;
}

const ROW_STYLES: Record<
  DiffLineKind,
  { background: string; color: string; marker: string }
> = {
  added: {
    background: 'var(--diff-add-bg)',
    color: 'var(--diff-add)',
    marker: '+',
  },
  removed: {
    background: 'var(--diff-remove-bg)',
    color: 'var(--diff-remove)',
    marker: '-',
  },
  unchanged: {
    background: 'transparent',
    color: 'var(--text-primary)',
    marker: ' ',
  },
};

export function VersionDiff({
  oldContent,
  newContent,
  oldLabel,
  newLabel,
}: VersionDiffProps) {
  const rows = useMemo(
    () => buildDiffRows(oldContent, newContent),
    [oldContent, newContent]
  );

  const addedCount = rows.filter((r) => r.kind === 'added').length;
  const removedCount = rows.filter((r) => r.kind === 'removed').length;

  return (
    <div
      style={{
        background: 'var(--surface)',
        borderRadius: 'var(--radius-md)',
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow)',
        overflow: 'hidden',
      }}
    >
      <div
        className="flex items-center justify-between px-4 py-3"
        style={{
          background: 'var(--surface-2)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <span
          className="text-sm font-semibold"
          style={{ color: 'var(--text-primary)' }}
        >
          {oldLabel && newLabel
            ? `${oldLabel} → ${newLabel}`
            : 'Changes'}
        </span>
        <span style={{ fontSize: '0.8125rem' }}>
          <span style={{ color: 'var(--diff-add)' }}>+{addedCount}</span>{' '}
          <span style={{ color: 'var(--diff-remove)' }}>-{removedCount}</span>
        </span>
      </div>

      {addedCount === 0 && removedCount === 0 ? (
        <p
          className="px-4 py-6 text-center"
          style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}
        >
          The selected versions have identical content.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table
            className="w-full"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.8125rem',
              borderCollapse: 'collapse',
            }}
          >
            <tbody>
              {rows.map((row, index) => {
                const style = ROW_STYLES[row.kind];
                return (
                  <tr key={index} style={{ background: style.background }}>
                    <td
                      className="px-2 py-0.5 text-right select-none align-top"
                      style={{
                        color: 'var(--text-secondary)',
                        width: '3rem',
                        borderRight: '1px solid var(--border)',
                      }}
                    >
                      {row.oldLineNumber ?? ''}
                    </td>
                    <td
                      className="px-2 py-0.5 text-right select-none align-top"
                      style={{
                        color: 'var(--text-secondary)',
                        width: '3rem',
                        borderRight: '1px solid var(--border)',
                      }}
                    >
                      {row.newLineNumber ?? ''}
                    </td>
                    <td
                      className="px-1 py-0.5 select-none align-top"
                      style={{ color: style.color, width: '1.25rem' }}
                    >
                      {style.marker}
                    </td>
                    <td
                      className="px-2 py-0.5 align-top"
                      style={{
                        color:
                          row.kind === 'unchanged'
                            ? 'var(--text-primary)'
                            : style.color,
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                      }}
                    >
                      {row.text || ' '}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
