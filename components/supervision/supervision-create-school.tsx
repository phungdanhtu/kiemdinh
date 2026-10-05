"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { useSupervisor } from "@/components/supervision/supervision-shell";
import { Alert } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";
import {
  CAP_HOC_THEO_LOAI_HINH,
  type CapHocValue,
  type LoaiHinh,
  validateSchoolCreation,
} from "@/lib/domain/school-metadata";
import { toUserMessage } from "@/lib/errors/user-message";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import { canProvisionSchools, levelLabels } from "@/lib/supervision/types";

type WardOption = { id: string; ten: string };

const NEW_WARD = "__moi__";

const schoolTypeOptions: Array<{ value: LoaiHinh; label: string }> = [
  { value: "mam_non", label: "Mầm non" },
  { value: "pho_thong", label: "Phổ thông (tiểu học, THCS, THPT)" },
  { value: "gdtx", label: "Giáo dục thường xuyên" },
];

const emailPattern = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

export function SupervisionCreateSchool() {
  const supervisor = useSupervisor();
  const supabase = useMemo(() => createBrowserSupabaseClient(), []);
  const [wards, setWards] = useState<WardOption[]>([]);
  const [tenCoSo, setTenCoSo] = useState("");
  const [maTruong, setMaTruong] = useState("");
  const [loaiHinh, setLoaiHinh] = useState<LoaiHinh>("mam_non");
  const [capHoc, setCapHoc] = useState<CapHocValue[]>(["mam_non"]);
  const [wardId, setWardId] = useState("");
  const [newWard, setNewWard] = useState("");
  const [tenNamHoc, setTenNamHoc] = useState("2026-2027");
  const [ngayBatDau, setNgayBatDau] = useState("2026-09-01");
  const [ngayKetThuc, setNgayKetThuc] = useState("2027-05-31");
  const [emailHieuTruong, setEmailHieuTruong] = useState("");
  const [hoTenHieuTruong, setHoTenHieuTruong] = useState("");
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"success" | "warning">("warning");

  useEffect(() => {
    let active = true;

    async function loadWards() {
      const { data } = await supabase.rpc("fn_giam_sat_danh_sach_xa_phuong");
      if (active) setWards((data ?? []) as WardOption[]);
    }

    void loadWards();
    return () => {
      active = false;
    };
  }, [supabase]);

  if (!canProvisionSchools(supervisor.vai_tro)) {
    return (
      <EmptyState
        title="Chức năng dành cho Sở Giáo dục và Đào tạo"
        description="Tài khoản cấp xã/phường chỉ có quyền xem."
        action={
          <Link className="button-secondary" href="/giam-sat">
            Quay lại danh sách trường
          </Link>
        }
      />
    );
  }

  function changeType(value: LoaiHinh) {
    setLoaiHinh(value);
    setCapHoc([CAP_HOC_THEO_LOAI_HINH[value][0]]);
  }

  function toggleLevel(value: CapHocValue) {
    setCapHoc((current) =>
      current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setTone("warning");

    const validationMessage = validateSchoolCreation({
      capHoc,
      loaiHinh,
      maTruong,
      ngayBatDau,
      ngayKetThuc,
      tenCoSo,
      tenNamHoc,
      tinhThanh: supervisor.tinh_thanh,
    });

    if (validationMessage) {
      setMessage(validationMessage);
      return;
    }

    if (!emailPattern.test(emailHieuTruong.trim())) {
      setMessage("Email Hiệu trưởng chưa hợp lệ.");
      return;
    }

    if (wardId === NEW_WARD && !newWard.trim()) {
      setMessage("Hãy nhập tên xã/phường/đặc khu mới.");
      return;
    }

    setWorking(true);

    let resolvedWardId: string | null = wardId && wardId !== NEW_WARD ? wardId : null;

    if (wardId === NEW_WARD) {
      const { data, error } = await supabase.rpc("fn_giam_sat_them_xa_phuong", { p_ten: newWard.trim() });

      if (error) {
        setMessage(toUserMessage(error, "Không thêm được xã/phường/đặc khu."));
        setWorking(false);
        return;
      }

      resolvedWardId = data as string;
    }

    const { error } = await supabase.rpc("fn_giam_sat_tao_co_so_va_moi_hieu_truong", {
      p_cap_hoc: capHoc,
      p_email_hieu_truong: emailHieuTruong.trim(),
      p_ho_ten_hieu_truong: hoTenHieuTruong.trim() || null,
      p_loai_hinh: loaiHinh,
      p_ma_truong: maTruong.trim(),
      p_nam_hoc_ten: tenNamHoc,
      p_ngay_bat_dau: ngayBatDau,
      p_ngay_ket_thuc: ngayKetThuc,
      p_ten_co_so: tenCoSo.trim(),
      p_xa_phuong_id: resolvedWardId,
    });

    setWorking(false);

    if (error) {
      setMessage(toUserMessage(error, "Không tạo được trường."));
      return;
    }

    const created = tenCoSo.trim();
    setTone("success");
    setMessage(
      `Đã tạo ${created} và gửi lời mời cho ${emailHieuTruong.trim()}. Hiệu trưởng cần đăng ký hoặc đăng nhập bằng đúng email này rồi chấp nhận lời mời.`,
    );
    setTenCoSo("");
    setMaTruong("");
    setEmailHieuTruong("");
    setHoTenHieuTruong("");
    setNewWard("");
    setWardId("");

    const refreshed = await supabase.rpc("fn_giam_sat_danh_sach_xa_phuong");
    setWards((refreshed.data ?? []) as WardOption[]);
  }

  return (
    <form className="admin-table-shell grid gap-5 p-5" onSubmit={submit}>
      {message ? <Alert tone={tone}>{message}</Alert> : null}

      <p className="text-sm text-[var(--color-graphite)]/72">
        Tỉnh/thành phố: <strong>{supervisor.tinh_thanh}</strong> (theo phạm vi tài khoản Sở).
      </p>

      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm font-medium">
          Tên cơ sở giáo dục
          <input className="form-control mt-2" value={tenCoSo} onChange={(event) => setTenCoSo(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Mã trường
          <input className="form-control mt-2" value={maTruong} onChange={(event) => setMaTruong(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Loại hình
          <select
            className="form-control mt-2"
            value={loaiHinh}
            onChange={(event) => changeType(event.target.value as LoaiHinh)}
          >
            {schoolTypeOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="text-sm font-medium">
          <legend>Cấp học</legend>
          <div className="mt-2 flex flex-wrap gap-4">
            {CAP_HOC_THEO_LOAI_HINH[loaiHinh].map((value) => (
              <label className="flex items-center gap-2 font-normal" key={value}>
                <input checked={capHoc.includes(value)} type="checkbox" onChange={() => toggleLevel(value)} />
                {levelLabels[value] ?? value}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="text-sm font-medium">
          Xã/phường/đặc khu
          <select className="form-control mt-2" value={wardId} onChange={(event) => setWardId(event.target.value)}>
            <option value="">Chưa xác định</option>
            {wards.map((ward) => (
              <option key={ward.id} value={ward.id}>
                {ward.ten}
              </option>
            ))}
            <option value={NEW_WARD}>Thêm xã/phường/đặc khu mới…</option>
          </select>
        </label>
        {wardId === NEW_WARD ? (
          <label className="text-sm font-medium">
            Tên xã/phường/đặc khu mới
            <input className="form-control mt-2" value={newWard} onChange={(event) => setNewWard(event.target.value)} />
          </label>
        ) : null}
        <label className="text-sm font-medium">
          Năm học đầu tiên
          <input className="form-control mt-2" value={tenNamHoc} onChange={(event) => setTenNamHoc(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Ngày bắt đầu
          <input className="form-control mt-2" type="date" value={ngayBatDau} onChange={(event) => setNgayBatDau(event.target.value)} />
        </label>
        <label className="text-sm font-medium">
          Ngày kết thúc
          <input className="form-control mt-2" type="date" value={ngayKetThuc} onChange={(event) => setNgayKetThuc(event.target.value)} />
        </label>
      </div>

      <div className="grid gap-4 border-t border-[var(--color-border)] pt-5 md:grid-cols-2">
        <label className="text-sm font-medium">
          Email Hiệu trưởng (nhận lời mời)
          <input
            autoComplete="off"
            className="form-control mt-2"
            type="email"
            value={emailHieuTruong}
            onChange={(event) => setEmailHieuTruong(event.target.value)}
          />
        </label>
        <label className="text-sm font-medium">
          Họ và tên Hiệu trưởng (không bắt buộc)
          <input className="form-control mt-2" value={hoTenHieuTruong} onChange={(event) => setHoTenHieuTruong(event.target.value)} />
        </label>
      </div>

      <div>
        <button className="button-primary" disabled={working} type="submit">
          {working ? "Đang tạo…" : "Tạo trường và gửi lời mời"}
        </button>
      </div>
    </form>
  );
}
