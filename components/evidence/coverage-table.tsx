"use client";

import { sourceYearLabel } from "@/lib/evidence-source-year";
import { buildCoverage } from "@/lib/evidence-coverage";

type Coverage = ReturnType<typeof buildCoverage>;

const cellBackground = {
  chua_hop_le: "rgba(217, 119, 6, 0.15)",
  du: "rgba(22, 163, 74, 0.12)",
  thieu: "rgba(220, 38, 38, 0.12)",
} as const;

export function CoverageTable({ coverage, onlyGaps }: { coverage: Coverage; onlyGaps: boolean }) {
  return (
    <>
      <section className="surface-card grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
        {coverage.years.map((year) => (
          <div key={year}>
            <p className="text-sm font-semibold text-[var(--color-ink-navy)]">{sourceYearLabel(year)}</p>
            <p className="mt-1 text-sm text-[var(--color-graphite)]/72">
              Thiếu {coverage.missingByYear[year] ?? 0} / {coverage.criteriaCount} tiêu chí
            </p>
          </div>
        ))}
      </section>

      {coverage.standards.map((standard) => {
        const criteria = onlyGaps
          ? standard.criteria.filter((criterion) => criterion.cells.some((cell) => cell.status !== "du"))
          : standard.criteria;

        if (criteria.length === 0) return null;

        return (
          <section className="surface-card overflow-hidden" key={standard.so}>
            <div className="border-b border-[var(--color-border)] px-5 py-4">
              <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">
                Tiêu chuẩn {standard.so} – {standard.ten}
              </h2>
            </div>
            <div className="overflow-x-auto" data-lenis-prevent>
              <table className="admin-table">
                <thead>
                  <tr>
                    <th scope="col">Tiêu chí</th>
                    {coverage.years.map((year) => (
                      <th key={year} scope="col">
                        {sourceYearLabel(year)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {criteria.map((criterion) => (
                    <tr key={criterion.id}>
                      <td>
                        <p className="admin-cell-title">
                          {criterion.ma}
                          {criterion.batBuoc ? " · bắt buộc" : ""}
                        </p>
                        <p className="admin-cell-meta">{criterion.ten}</p>
                      </td>
                      {criterion.cells.map((cell) => (
                        <td key={cell.year} style={{ background: cellBackground[cell.status] }}>
                          {cell.hopLe}/{cell.tong}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </>
  );
}
