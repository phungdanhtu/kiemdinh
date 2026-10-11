"use client";

import { toUserMessage } from "@/lib/errors/user-message";
import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadingState } from "@/components/ui/loading-state";
import { useAppContext } from "@/components/shared/use-app-context";
import { useScopedRequest } from "@/components/shared/use-scoped-request";
import { MemberImport } from "@/components/council/member-import";
import {
  assignableCouncilRoles,
  councilRoleLabels,
  councilRoleOrder,
  isGroupRole,
  isLeadershipRole,
  representationLabels,
  REPRESENTATIONS,
} from "@/lib/council/roles";

type User = {
  id: string;
  ho_ten: string | null;
  email: string | null;
};

type Council = {
  id: string;
  nam_hoc_id: string;
  ten: string;
  so_quyet_dinh: string | null;
  ngay_quyet_dinh: string | null;
  trang_thai: string;
};

type CouncilMember = {
  id: string;
  chuc_vu: string | null;
  vai_tro_hoi_dong: string;
  thanh_phan_dai_dien: string | null;
  tieu_chuan_id: string | null;
  thu_tu: number;
  nguoi_dung?: (User & { id: string }) | (User & { id: string })[] | null;
};

type Standard = {
  id: string;
  so_thu_tu: number;
  ten: string;
};

function first<T>(value: T | T[] | null | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function CouncilWorkspace() {
  const { activeYear, loading, message, profile, setMessage, supabase, years } = useAppContext();
  const [selectedYearId, setSelectedYearId] = useState("");
  const [users, setUsers] = useState<User[]>([]);
  const [council, setCouncil] = useState<Council | null>(null);
  const [members, setMembers] = useState<CouncilMember[]>([]);
  const [ten, setTen] = useState("");
  const [soQuyetDinh, setSoQuyetDinh] = useState("");
  const [ngayQuyetDinh, setNgayQuyetDinh] = useState("");
  const [memberUserId, setMemberUserId] = useState("");
  const [memberRole, setMemberRole] = useState("uy_vien");
  const [memberRepresentation, setMemberRepresentation] = useState("");
  const [memberStandardId, setMemberStandardId] = useState("");
  const [editingMemberId, setEditingMemberId] = useState<string | null>(null);
  const [standards, setStandards] = useState<Standard[]>([]);
  const [canAssignLeadership, setCanAssignLeadership] = useState(false);
  const [memberTitle, setMemberTitle] = useState("");
  const [memberOrder, setMemberOrder] = useState("1");
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);

  const effectiveYearId = selectedYearId || activeYear?.id || "";
  const selectedYearName = years.find((year) => year.id === effectiveYearId)?.ten ?? "";
  const councilRequest = useScopedRequest(`${profile?.co_so_id ?? ""}:${effectiveYearId}`);

  const loadCouncil = useCallback(async () => {
    if (!supabase || !profile || !effectiveYearId) {
      return;
    }

    setLoadingData(true);
    setMessage("");
    setCouncil(null);
    setMembers([]);
    setTen(`Hội đồng tự đánh giá năm học ${selectedYearName}`);
    setSoQuyetDinh("");
    setNgayQuyetDinh("");
    const request = councilRequest.begin("council");

    const [
      { data: userData, error: userError },
      { data: councilData, error: councilError },
      { data: standardData },
      { data: roleData },
    ] =
      await Promise.all([
        supabase
          .from("nguoi_dung")
          .select("id, ho_ten, email")
          .eq("co_so_id", profile.co_so_id)
          .eq("trang_thai", "active")
          .order("ho_ten", { ascending: true }),
        supabase
          .from("hoi_dong_tu_danh_gia")
          .select("id, nam_hoc_id, ten, so_quyet_dinh, ngay_quyet_dinh, trang_thai")
          .eq("co_so_id", profile.co_so_id)
          .eq("nam_hoc_id", effectiveYearId)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
        supabase
          .from("v_tieu_chi_nam_hoc")
          .select("tieu_chuan_id, tieu_chuan_so_thu_tu, tieu_chuan_ten")
          .eq("nam_hoc_id", effectiveYearId),
        supabase.rpc("fn_user_role_labels"),
      ]);

    if (!councilRequest.isCurrent(request)) return;

    if (userError || councilError) {
      setMessage(toUserMessage(userError ?? councilError, "Không tải được dữ liệu hội đồng. Vui lòng thử lại."));
      setLoadingData(false);
      return;
    }

    const loadedCouncil = councilData as Council | null;
    const standardMap = new Map<string, Standard>();
    for (const row of (standardData ?? []) as Array<{
      tieu_chuan_id: string;
      tieu_chuan_so_thu_tu: number;
      tieu_chuan_ten: string;
    }>) {
      standardMap.set(row.tieu_chuan_id, {
        id: row.tieu_chuan_id,
        so_thu_tu: row.tieu_chuan_so_thu_tu,
        ten: row.tieu_chuan_ten,
      });
    }
    setStandards([...standardMap.values()].sort((left, right) => left.so_thu_tu - right.so_thu_tu));
    setCanAssignLeadership(
      ((roleData ?? []) as Array<{ ma: string }>).some((role) => role.ma === "PRINCIPAL" || role.ma === "SYSTEM_ADMIN"),
    );
    setUsers((userData ?? []) as User[]);
    setCouncil(loadedCouncil);
    setTen(loadedCouncil?.ten ?? `Hội đồng tự đánh giá năm học ${selectedYearName}`);
    setSoQuyetDinh(loadedCouncil?.so_quyet_dinh ?? "");
    setNgayQuyetDinh(loadedCouncil?.ngay_quyet_dinh ?? "");

    if (loadedCouncil) {
      const { data: memberData, error: memberError } = await supabase
        .from("thanh_vien_hoi_dong")
        .select("id, chuc_vu, vai_tro_hoi_dong, thanh_phan_dai_dien, tieu_chuan_id, thu_tu, nguoi_dung:nguoi_dung_id(id, ho_ten, email)")
        .eq("hoi_dong_id", loadedCouncil.id)
        .order("thu_tu", { ascending: true });

      if (!councilRequest.isCurrent(request)) return;

      if (memberError) {
        setMessage(toUserMessage(memberError, "Không tải được thành viên hội đồng. Vui lòng thử lại."));
        setLoadingData(false);
        return;
      }

      setMembers((memberData ?? []) as unknown as CouncilMember[]);
    } else {
      setMembers([]);
    }

    setLoadingData(false);
  }, [councilRequest, effectiveYearId, profile, selectedYearName, setMessage, supabase]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadCouncil();
    }, 0);

    return () => window.clearTimeout(timer);
  }, [loadCouncil]);

  async function saveCouncil() {
    if (!supabase || !profile || !effectiveYearId) {
      setMessage("Chưa đủ dữ liệu để lưu hội đồng.");
      return null;
    }

    setSaving(true);
    setMessage("");

    if (council?.nam_hoc_id === effectiveYearId) {
      const { error } = await supabase
        .from("hoi_dong_tu_danh_gia")
        .update({
          ten,
          so_quyet_dinh: soQuyetDinh || null,
          ngay_quyet_dinh: ngayQuyetDinh || null,
        })
        .eq("id", council.id);

      setSaving(false);

      if (error) {
        setMessage(toUserMessage(error));
        return null;
      }

      setMessage("Đã lưu thông tin hội đồng.");
      await loadCouncil();
      return council.id;
    }

    const { data, error } = await supabase
      .from("hoi_dong_tu_danh_gia")
      .insert({
        co_so_id: profile.co_so_id,
        nam_hoc_id: effectiveYearId,
        ten,
        so_quyet_dinh: soQuyetDinh || null,
        ngay_quyet_dinh: ngayQuyetDinh || null,
      })
      .select("id")
      .single();

    setSaving(false);

    if (error) {
      setMessage(toUserMessage(error));
      return null;
    }

    setMessage("Đã tạo hội đồng tự đánh giá.");
    await loadCouncil();
    return data.id as string;
  }

  async function handleCouncilSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await saveCouncil();
  }

  async function handleMemberSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!supabase) {
      setMessage("Chưa cấu hình Supabase.");
      return;
    }

    const councilId = council?.id ?? (await saveCouncil());

    if (!councilId || !memberUserId) {
      setMessage("Hãy chọn người dùng cần thêm vào hội đồng.");
      return;
    }

    const { error } = await supabase.rpc("fn_luu_thanh_vien_hoi_dong", {
      p_chuc_vu: memberTitle || null,
      p_nam_hoc_id: effectiveYearId,
      p_nguoi_dung_id: memberUserId,
      p_thanh_phan_dai_dien: memberRepresentation || null,
      p_thu_tu: Number(memberOrder) || null,
      p_tieu_chuan_id: memberStandardId || null,
      p_vai_tro_hoi_dong: memberRole,
    });

    if (error) {
      setMessage(toUserMessage(error));
      return;
    }

    resetMemberForm();
    setMemberOrder(String(members.length + 2));
    setMessage("Đã lưu thành viên hội đồng.");
    await loadCouncil();
  }

  function resetMemberForm() {
    setEditingMemberId(null);
    setMemberUserId("");
    setMemberTitle("");
    setMemberRole("uy_vien");
    setMemberRepresentation("");
    setMemberStandardId("");
  }

  function editMember(member: CouncilMember) {
    const user = first(member.nguoi_dung);
    setEditingMemberId(member.id);
    setMemberUserId(user?.id ?? "");
    setMemberRole(member.vai_tro_hoi_dong);
    setMemberRepresentation(member.thanh_phan_dai_dien ?? "");
    setMemberStandardId(member.tieu_chuan_id ?? "");
    setMemberTitle(member.chuc_vu ?? "");
    setMemberOrder(String(member.thu_tu));
    window.scrollTo({ behavior: "smooth", top: 0 });
  }

  async function removeMember(memberId: string) {
    if (!supabase) {
      setMessage("Chưa cấu hình Supabase.");
      return;
    }

    const { error } = await supabase.rpc("fn_go_thanh_vien_hoi_dong", { p_thanh_vien_id: memberId });

    if (error) {
      setMessage(toUserMessage(error));
      return;
    }

    setMessage("Đã bỏ thành viên khỏi hội đồng.");
    await loadCouncil();
  }

  if (loading || loadingData) {
    return <LoadingState label="Đang tải hội đồng tự đánh giá…" />;
  }

  if (!profile || !activeYear) {
    return (
      <EmptyState
        title="Chưa có năm học để lập hội đồng"
        description="Hãy thiết lập đơn vị và năm học trước khi nhập danh sách hội đồng tự đánh giá."
        action={<Link className="button-primary" href="/thiet-lap">Thiết lập ngay</Link>}
      />
    );
  }

  return (
    <div className="grid gap-6">
      {message ? <Alert tone={message.startsWith("Đã") ? "success" : "warning"}>{message}</Alert> : null}

      <section className="surface-card grid gap-3 p-5 md:grid-cols-[1fr_auto] md:items-end">
        <label className="text-sm font-medium">
          Năm học
          <select
            className="form-control mt-2"
            value={effectiveYearId}
            onChange={(event) => setSelectedYearId(event.target.value)}
          >
            {years.map((year) => (
              <option key={year.id} value={year.id}>
                {year.ten} {year.trang_thai === "dang_hoat_dong" ? "(đang hoạt động)" : ""}
              </option>
            ))}
          </select>
        </label>
        <Link className="button-secondary" href="/bao-cao">
          Xem Mẫu 1
        </Link>
      </section>

      <form className="surface-card grid gap-4 p-5" onSubmit={handleCouncilSubmit}>
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">Thông tin hội đồng</h2>
          <p className="mt-1 text-sm leading-6 text-[var(--color-graphite)]/70">
            Dữ liệu này được dùng ở bìa trong và phần chữ ký của Mẫu 1.
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <label className="text-sm font-medium lg:col-span-3">
            Tên hội đồng
            <input className="form-control mt-2" required value={ten} onChange={(event) => setTen(event.target.value)} />
          </label>
          <label className="text-sm font-medium">
            Số quyết định
            <input className="form-control mt-2" value={soQuyetDinh} onChange={(event) => setSoQuyetDinh(event.target.value)} />
          </label>
          <label className="text-sm font-medium">
            Ngày quyết định
            <input className="form-control mt-2" type="date" value={ngayQuyetDinh} onChange={(event) => setNgayQuyetDinh(event.target.value)} />
          </label>
          <div className="flex items-end">
            <button className="button-primary w-full" disabled={saving}>
              {saving ? "Đang lưu…" : council ? "Lưu hội đồng" : "Tạo hội đồng"}
            </button>
          </div>
        </div>
      </form>

      <form className="surface-card grid gap-4 p-5" onSubmit={handleMemberSubmit}>
        <div>
          <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">
            {editingMemberId ? "Điều chỉnh thành viên" : "Thêm thành viên"}
          </h2>
          <p className="mt-1 text-sm leading-6 text-[var(--color-graphite)]/70">
            Chức danh trong hội đồng quyết định quyền trong hệ thống: Chủ tịch, Phó Chủ tịch và Thư ký tổng hợp có vai trò
            tương ứng; Nhóm trưởng, Nhóm phó, Thư ký nhóm và Ủy viên làm việc trên các tiêu chí được phân công. Nhóm trưởng,
            Nhóm phó, Thư ký nhóm tự được phân công toàn bộ tiêu chí của Tiêu chuẩn phụ trách.
            {canAssignLeadership ? "" : " Chỉ Hiệu trưởng được chỉ định Chủ tịch và Phó Chủ tịch."}
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-3">
          <label className="text-sm font-medium">
            Người dùng
            <select
              className="form-control mt-2"
              disabled={Boolean(editingMemberId)}
              required
              value={memberUserId}
              onChange={(event) => setMemberUserId(event.target.value)}
            >
              <option value="">Chọn thành viên</option>
              {users.map((user) => (
                <option key={user.id} value={user.id}>
                  {user.ho_ten ?? user.email ?? "Người dùng"}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Chức danh trong hội đồng
            <select className="form-control mt-2" value={memberRole} onChange={(event) => setMemberRole(event.target.value)}>
              {assignableCouncilRoles(canAssignLeadership).map((role) => (
                <option key={role.code} value={role.code}>
                  {role.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Thành phần đại diện
            <select
              className="form-control mt-2"
              value={memberRepresentation}
              onChange={(event) => setMemberRepresentation(event.target.value)}
            >
              <option value="">Không xác định</option>
              {REPRESENTATIONS.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Nhóm phụ trách Tiêu chuẩn {isGroupRole(memberRole) ? "(bắt buộc)" : "(không bắt buộc)"}
            <select
              className="form-control mt-2"
              required={isGroupRole(memberRole)}
              value={memberStandardId}
              onChange={(event) => setMemberStandardId(event.target.value)}
            >
              <option value="">Không thuộc nhóm</option>
              {standards.map((standard) => (
                <option key={standard.id} value={standard.id}>
                  Tiêu chuẩn {standard.so_thu_tu} – {standard.ten}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm font-medium">
            Chức vụ / đơn vị công tác
            <input className="form-control mt-2" value={memberTitle} onChange={(event) => setMemberTitle(event.target.value)} />
          </label>
          <label className="text-sm font-medium">
            Thứ tự
            <input className="form-control mt-2" min="1" type="number" value={memberOrder} onChange={(event) => setMemberOrder(event.target.value)} />
          </label>
        </div>
        <div className="flex flex-wrap gap-3">
          <button className="button-primary">{editingMemberId ? "Lưu điều chỉnh" : "Thêm thành viên"}</button>
          {editingMemberId ? (
            <button className="button-secondary" type="button" onClick={resetMemberForm}>
              Hủy điều chỉnh
            </button>
          ) : null}
        </div>
      </form>

      <MemberImport
        schoolYearId={effectiveYearId}
        schoolYearName={selectedYearName}
        supabase={supabase}
        onImported={loadCouncil}
      />

      <section className="surface-card overflow-hidden">
        <div className="border-b border-[var(--color-border)] px-5 py-4">
          <h2 className="text-lg font-semibold text-[var(--color-ink-navy)]">Danh sách hội đồng</h2>
          <p className="mt-1 text-sm text-[var(--color-graphite)]/70">
            {members.length} thành viên. Sắp xếp theo chức danh, rồi theo nhóm Tiêu chuẩn.
          </p>
        </div>
        {members.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Chưa có thành viên hội đồng"
              description="Hãy chỉ định Chủ tịch, Phó Chủ tịch, Thư ký tổng hợp, các nhóm Tiêu chuẩn và Ủy viên để Mẫu 1 có đủ thông tin ký xác nhận."
            />
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border)]">
            {[...members]
              .sort(
                (left, right) =>
                  councilRoleOrder(left.vai_tro_hoi_dong) - councilRoleOrder(right.vai_tro_hoi_dong)
                  || left.thu_tu - right.thu_tu,
              )
              .map((member) => {
                const user = first(member.nguoi_dung);
                const standard = standards.find((item) => item.id === member.tieu_chuan_id);
                const protectedMember = isLeadershipRole(member.vai_tro_hoi_dong) && !canAssignLeadership;

                return (
                  <article className="grid gap-3 px-5 py-4 md:grid-cols-[60px_1fr_auto] md:items-center" key={member.id}>
                    <span className="font-semibold tabular-nums text-[var(--color-ink-navy)]">{member.thu_tu}</span>
                    <div>
                      <h3 className="text-base font-semibold text-[var(--color-ink-navy)]">
                        {user?.ho_ten ?? user?.email ?? "Người dùng"}
                      </h3>
                      <p className="mt-1 text-sm leading-6 text-[var(--color-graphite)]/70">
                        {member.chuc_vu || "Chưa nhập chức vụ"}
                        {member.thanh_phan_dai_dien
                          ? ` · ${representationLabels[member.thanh_phan_dai_dien] ?? member.thanh_phan_dai_dien}`
                          : ""}
                        {standard ? ` · Tiêu chuẩn ${standard.so_thu_tu}` : ""}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge>{councilRoleLabels[member.vai_tro_hoi_dong] ?? member.vai_tro_hoi_dong}</Badge>
                      <button
                        className="button-secondary"
                        disabled={protectedMember}
                        type="button"
                        onClick={() => editMember(member)}
                      >
                        Điều chỉnh
                      </button>
                      <button
                        className="button-secondary"
                        disabled={protectedMember}
                        type="button"
                        onClick={() => removeMember(member.id)}
                      >
                        Bỏ khỏi hội đồng
                      </button>
                    </div>
                  </article>
                );
              })}
          </div>
        )}
      </section>
    </div>
  );
}
