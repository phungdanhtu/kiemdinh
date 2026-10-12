"use client";

import { useEffect, useState } from "react";
import { SOURCE_YEAR_WINDOW, startYearFromSchoolYearName } from "@/lib/evidence-source-year";
import type { createBrowserSupabaseClient } from "@/lib/supabase/client";

type Client = ReturnType<typeof createBrowserSupabaseClient>;

export type EvidenceWindow = {
  loaded: boolean;
  note: string | null;
  windowYears: number;
};

// Số năm học liền kề được dùng cho năm học đang đánh giá, đọc từ bảng quy định trên máy chủ.
export function useEvidenceWindow(supabase: Client | null, schoolYearName: string | null | undefined): EvidenceWindow {
  const [state, setState] = useState<{ key: string; note: string | null; windowYears: number } | null>(null);
  const start = startYearFromSchoolYearName(schoolYearName);
  const key = start === null ? "" : String(start);

  useEffect(() => {
    if (!supabase || start === null) return;

    let active = true;

    async function load() {
      const { data } = await supabase!.rpc("fn_quy_dinh_minh_chung_theo_nam", { p_nam_bat_dau: start });
      const row = (Array.isArray(data) ? data[0] : data) as { ghi_chu: string | null; so_nam_lien_ke: number } | undefined;

      if (active && row) {
        setState({ key: String(start), note: row.ghi_chu ?? null, windowYears: row.so_nam_lien_ke });
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [start, supabase]);

  if (state && state.key === key) {
    return { loaded: true, note: state.note, windowYears: state.windowYears };
  }

  return { loaded: false, note: null, windowYears: SOURCE_YEAR_WINDOW };
}
