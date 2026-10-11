export type CoverageRow = {
  tieu_chuan_so: number;
  tieu_chuan_ten: string;
  tieu_chi_id: string;
  ma_tieu_chi: string;
  ten_tieu_chi: string;
  la_bat_buoc: boolean;
  nam_bat_dau: number;
  so_minh_chung: number;
  so_hop_le: number;
};

export type CoverageStatus = "thieu" | "chua_hop_le" | "du";

export type CoverageCell = {
  year: number;
  tong: number;
  hopLe: number;
  status: CoverageStatus;
};

export type CoverageCriterion = {
  id: string;
  ma: string;
  ten: string;
  batBuoc: boolean;
  cells: CoverageCell[];
};

export type CoverageStandard = {
  so: number;
  ten: string;
  criteria: CoverageCriterion[];
};

export function coverageStatus(tong: number, hopLe: number): CoverageStatus {
  if (tong <= 0) return "thieu";
  return hopLe > 0 ? "du" : "chua_hop_le";
}

// Gom các dòng (tiêu chí × năm học) thành bảng theo Tiêu chuẩn, năm học giảm dần.
export function buildCoverage(rows: CoverageRow[]) {
  const years = [...new Set(rows.map((row) => row.nam_bat_dau))].sort((left, right) => right - left);
  const standards = new Map<number, CoverageStandard>();
  const criteria = new Map<string, CoverageCriterion>();
  const missingByYear: Record<number, number> = {};

  for (const row of rows) {
    let standard = standards.get(row.tieu_chuan_so);

    if (!standard) {
      standard = { criteria: [], so: row.tieu_chuan_so, ten: row.tieu_chuan_ten };
      standards.set(row.tieu_chuan_so, standard);
    }

    let criterion = criteria.get(row.tieu_chi_id);

    if (!criterion) {
      criterion = { batBuoc: row.la_bat_buoc, cells: [], id: row.tieu_chi_id, ma: row.ma_tieu_chi, ten: row.ten_tieu_chi };
      criteria.set(row.tieu_chi_id, criterion);
      standard.criteria.push(criterion);
    }

    const status = coverageStatus(row.so_minh_chung, row.so_hop_le);
    criterion.cells.push({ hopLe: row.so_hop_le, status, tong: row.so_minh_chung, year: row.nam_bat_dau });

    if (status !== "du") {
      missingByYear[row.nam_bat_dau] = (missingByYear[row.nam_bat_dau] ?? 0) + 1;
    }
  }

  for (const criterion of criteria.values()) {
    criterion.cells.sort((left, right) => right.year - left.year);
  }

  return {
    criteriaCount: criteria.size,
    missingByYear,
    standards: [...standards.values()].sort((left, right) => left.so - right.so),
    years,
  };
}
