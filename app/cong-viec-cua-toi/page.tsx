
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Home, ClipboardList, CheckCircle2, Clock3, AlertCircle,
  CalendarDays, RefreshCw, Search, UserRound, ShieldCheck,
  X, Eye, ChevronRight, TrendingUp, Filter, CalendarClock,
  Users, BriefcaseBusiness, Target, ListChecks, RotateCcw,
  Pencil, Save,
} from "lucide-react";
import { supabase } from "@/lib/supabase";

type NhiemVu = {
  id: string;
  ten: string | null;
  linh_vuc_lon: string | null;
  linh_vuc_con: string | null;
  ngay_giao: string | null;
  han_hoan_thanh: string | null;
  ngay_hoan_thanh: string | null;
  tien_do: string | null;
  can_bo: string | null;
  can_bo_tham_muu: string | null;
  can_bo_phu_trach: string | null;
  thang: number | null;
  nam: number | null;
  quy: number | null;
  loai_nhiem_vu: string | null;
  ghi_chu: string | null;
  san_pham: string | null;
  ket_qua_thuc_hien: string | null;
  cap_nhat_tien_do_luc: string | null;
};

type Profile = {
  id: string;
  ho_ten: string | null;
  email: string | null;
  role: string | null;
  nhom_quyen: string | null;
  chuc_danh: string | null;
  linh_vuc_quan_ly: string | null;
};

type Status =
  | "completed"
  | "lateCompleted"
  | "overdue"
  | "dueSoon"
  | "inProgress";

type RoleKey = "lanh_dao" | "can_bo" | "tham_muu";

function normalizeName(value?: string | null) {
  return (value || "").toLocaleLowerCase("vi").replace(/\s+/g, "").trim();
}

function todayString() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function dateOnly(value?: string | null) {
  return value ? value.slice(0, 10) : "";
}

function formatDate(value?: string | null) {
  const date = dateOnly(value);
  if (!date) return "Chưa cập nhật";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

function daysRemaining(value?: string | null) {
  const deadline = dateOnly(value);
  if (!deadline) return null;

  const a = new Date(`${todayString()}T00:00:00`).getTime();
  const b = new Date(`${deadline}T00:00:00`).getTime();

  if (Number.isNaN(b)) return null;
  return Math.round((b - a) / 86400000);
}

function taskMonth(task: NhiemVu) {
  const month = Number(task.thang);
  if (Number.isInteger(month) && month >= 1 && month <= 12) return month;

  const date = dateOnly(task.ngay_giao);
  return date ? Number(date.slice(5, 7)) : 0;
}

function taskYear(task: NhiemVu) {
  const year = Number(task.nam);
  if (Number.isInteger(year) && year >= 2000 && year <= 2100) return year;

  const date = dateOnly(task.ngay_giao);
  return date ? Number(date.slice(0, 4)) : 0;
}

function taskQuarter(task: NhiemVu) {
  const month = taskMonth(task);
  return month >= 1 && month <= 12 ? Math.ceil(month / 3) : 0;
}

function taskCompleted(task: NhiemVu) {
  if (task.ngay_hoan_thanh) return true;

  const status = (task.tien_do || "").toLocaleLowerCase("vi");
  return (
    status.includes("hoàn thành đúng hạn") ||
    status.includes("hoàn thành quá hạn") ||
    (status.includes("đã hoàn thành") && !status.includes("chưa hoàn thành"))
  );
}

function taskStatus(task: NhiemVu): Status {
  if (taskCompleted(task)) {
    if (
      task.ngay_hoan_thanh &&
      task.han_hoan_thanh &&
      dateOnly(task.ngay_hoan_thanh) > dateOnly(task.han_hoan_thanh)
    ) {
      return "lateCompleted";
    }

    if (
      !task.ngay_hoan_thanh &&
      (task.tien_do || "").toLocaleLowerCase("vi").includes("quá hạn")
    ) {
      return "lateCompleted";
    }

    return "completed";
  }

  const remaining = daysRemaining(task.han_hoan_thanh);
  if (remaining !== null && remaining < 0) return "overdue";
  if (remaining !== null && remaining <= 7) return "dueSoon";
  return "inProgress";
}

function statusLabel(status: Status) {
  const labels: Record<Status, string> = {
    completed: "Hoàn thành đúng hạn",
    lateCompleted: "Hoàn thành quá hạn",
    overdue: "Quá hạn chưa hoàn thành",
    dueSoon: "Sắp đến hạn",
    inProgress: "Đang thực hiện",
  };
  return labels[status];
}

function statusClass(status: Status) {
  const styles: Record<Status, string> = {
    completed: "border-green-200 bg-green-100 text-green-800",
    lateCompleted: "border-orange-200 bg-orange-100 text-orange-800",
    overdue: "border-red-200 bg-red-100 text-red-800",
    dueSoon: "border-amber-200 bg-amber-100 text-amber-800",
    inProgress: "border-slate-200 bg-slate-100 text-slate-700",
  };
  return styles[status];
}

function rolesOf(task: NhiemVu, name: string) {
  const current = normalizeName(name);
  const roles: string[] = [];

  if (current && normalizeName(task.can_bo_phu_trach) === current) {
    roles.push("Lãnh đạo phụ trách");
  }
  if (current && normalizeName(task.can_bo) === current) {
    roles.push("Cán bộ phụ trách");
  }
  if (current && normalizeName(task.can_bo_tham_muu) === current) {
    roles.push("Cán bộ tham mưu");
  }

  return roles;
}

function canUpdateTask(task: NhiemVu, name: string) {
  const roles = rolesOf(task, name);
  return (
    roles.includes("Cán bộ phụ trách") ||
    roles.includes("Cán bộ tham mưu")
  );
}

function numberFormat(value: number) {
  return new Intl.NumberFormat("vi-VN").format(value);
}

const selectClass =
  "h-10 w-full rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-sm font-semibold text-gray-800 outline-none transition focus:border-emerald-600 focus:ring-2 focus:ring-emerald-200 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400";

const sectionClass =
  "rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5";

export default function CongViecCuaToiPage() {
  const router = useRouter();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [tasks, setTasks] = useState<NhiemVu[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1));
  const [quarter, setQuarter] = useState("all");
  const [roleFilter, setRoleFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [keyword, setKeyword] = useState("");
  const [pageSize, setPageSize] = useState(20);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedTask, setSelectedTask] = useState<NhiemVu | null>(null);
  const [editingTask, setEditingTask] = useState<NhiemVu | null>(null);
  const [editDate, setEditDate] = useState("");
  const [editResult, setEditResult] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      router.replace("/login");
      return;
    }

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("id, ho_ten, email, role, nhom_quyen, chuc_danh, linh_vuc_quan_ly")
      .eq("id", user.id)
      .single();

    if (profileError || !profileData) {
      setError("Không thể xác định hồ sơ người dùng. Vui lòng đăng nhập lại.");
      setLoading(false);
      return;
    }

    const currentProfile = profileData as Profile;
    setProfile(currentProfile);

    if (currentProfile.role === "admin") {
      router.replace("/admin");
      return;
    }

    if (!currentProfile.ho_ten?.trim()) {
      const legacyRoute: Record<string, string> = {
        pt_hoilhtn: "/user-phongtrao",
        vp_tg_xdd: "/user-vanphong",
        truonghoc_hsv: "/user-truonghoc",
      };
      router.replace(legacyRoute[currentProfile.linh_vuc_quan_ly || ""] || "/");
      return;
    }

    const { data, error: taskError } = await supabase
      .from("nhiem_vu")
      .select("*")
      .order("ngay_giao", { ascending: false })
      .limit(5000);

    if (taskError) {
      setError("Không thể tải danh sách nhiệm vụ. Vui lòng thử lại.");
      setTasks([]);
      setLoading(false);
      return;
    }

    setTasks((data || []) as NhiemVu[]);
    setLoading(false);
  }, [router]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    setCurrentPage(1);
  }, [year, month, quarter, roleFilter, statusFilter, keyword, pageSize]);

  const name = profile?.ho_ten || "";

  const personalTasks = useMemo(
    () => tasks.filter((task) => rolesOf(task, name).length > 0),
    [tasks, name]
  );

  const years = useMemo(() => {
    const values = new Set<number>([new Date().getFullYear(), 2026]);
    personalTasks.forEach((task) => {
      const value = taskYear(task);
      if (value) values.add(value);
    });
    return [...values].sort((a, b) => b - a);
  }, [personalTasks]);

  const visibleRoles = useMemo<RoleKey[]>(() => {
    const found = new Set<RoleKey>();

    personalTasks.forEach((task) => {
      const roles = rolesOf(task, name);
      if (roles.includes("Lãnh đạo phụ trách")) found.add("lanh_dao");
      if (roles.includes("Cán bộ phụ trách")) found.add("can_bo");
      if (roles.includes("Cán bộ tham mưu")) found.add("tham_muu");
    });

    const allowed: RoleKey[] =
      profile?.nhom_quyen === "chuyen_vien"
        ? ["tham_muu"]
        : ["lanh_dao", "can_bo", "tham_muu"];

    return allowed.filter((key) => found.has(key));
  }, [personalTasks, name, profile]);

  const periodTasks = useMemo(() => {
    return personalTasks.filter((task) => {
      const taskY = taskYear(task);
      const taskM = taskMonth(task);

      if (year !== "all" && taskY !== Number(year)) return false;
      if (month !== "all" && taskM !== Number(month)) return false;
      if (quarter !== "all" && taskQuarter(task) !== Number(quarter)) return false;

      return true;
    });
  }, [personalTasks, year, month, quarter]);

  const stats = useMemo(() => {
    const result = {
      total: periodTasks.length,
      completed: 0,
      incomplete: 0,
      overdue: 0,
      dueSoon: 0,
      ahead: 0,
      onTime: 0,
      lateCompleted: 0,
    };

    periodTasks.forEach((task) => {
      const status = taskStatus(task);

      if (taskCompleted(task)) {
        result.completed++;

        if (status === "lateCompleted") {
          result.lateCompleted++;
        } else {
          result.onTime++;
        }

        if (
          task.ngay_hoan_thanh &&
          task.han_hoan_thanh &&
          dateOnly(task.ngay_hoan_thanh) < dateOnly(task.han_hoan_thanh)
        ) {
          result.ahead++;
        }
      } else {
        result.incomplete++;
        if (status === "overdue") result.overdue++;
        if (status === "dueSoon") result.dueSoon++;
      }
    });

    return result;
  }, [periodTasks]);

  const completionRate = stats.total
    ? Math.round((stats.completed / stats.total) * 100)
    : 0;

  const aheadRate = stats.completed
    ? Math.round((stats.ahead / stats.completed) * 100)
    : 0;

  const roleStats = useMemo(() => {
    const result = {
      lanh_dao: { total: 0, completed: 0 },
      can_bo: { total: 0, completed: 0 },
      tham_muu: { total: 0, completed: 0 },
    };

    periodTasks.forEach((task) => {
      const roles = rolesOf(task, name);
      const completed = taskCompleted(task);

      if (roles.includes("Lãnh đạo phụ trách")) {
        result.lanh_dao.total++;
        if (completed) result.lanh_dao.completed++;
      }
      if (roles.includes("Cán bộ phụ trách")) {
        result.can_bo.total++;
        if (completed) result.can_bo.completed++;
      }
      if (roles.includes("Cán bộ tham mưu")) {
        result.tham_muu.total++;
        if (completed) result.tham_muu.completed++;
      }
    });

    return result;
  }, [periodTasks, name]);

  const filteredTasks = useMemo(() => {
    const search = keyword.trim().toLocaleLowerCase("vi");

    return periodTasks
      .filter((task) => {
        const roles = rolesOf(task, name);
        const status = taskStatus(task);

        if (roleFilter === "lanh_dao" && !roles.includes("Lãnh đạo phụ trách")) return false;
        if (roleFilter === "can_bo" && !roles.includes("Cán bộ phụ trách")) return false;
        if (roleFilter === "tham_muu" && !roles.includes("Cán bộ tham mưu")) return false;

        if (statusFilter === "completed" && !taskCompleted(task)) return false;
        if (statusFilter === "incomplete" && taskCompleted(task)) return false;
        if (statusFilter === "overdue" && status !== "overdue") return false;
        if (statusFilter === "dueSoon" && status !== "dueSoon") return false;

        if (statusFilter === "ahead") {
          if (
            !task.ngay_hoan_thanh ||
            !task.han_hoan_thanh ||
            dateOnly(task.ngay_hoan_thanh) >= dateOnly(task.han_hoan_thanh)
          ) return false;
        }

        if (search) {
          const content = [
            task.ten,
            task.linh_vuc_lon,
            task.linh_vuc_con,
            task.can_bo,
            task.can_bo_tham_muu,
            task.can_bo_phu_trach,
            task.ghi_chu,
            task.san_pham,
            task.ket_qua_thuc_hien,
          ].filter(Boolean).join(" ").toLocaleLowerCase("vi");

          if (!content.includes(search)) return false;
        }

        return true;
      })
      .sort((a, b) => {
        const priority: Record<Status, number> = {
          overdue: 0,
          dueSoon: 1,
          inProgress: 2,
          lateCompleted: 3,
          completed: 4,
        };

        const difference = priority[taskStatus(a)] - priority[taskStatus(b)];
        if (difference !== 0) return difference;

        const aDeadline = dateOnly(a.han_hoan_thanh) || "9999-12-31";
        const bDeadline = dateOnly(b.han_hoan_thanh) || "9999-12-31";
        return aDeadline.localeCompare(bDeadline);
      });
  }, [periodTasks, name, roleFilter, statusFilter, keyword]);

  const totalPages = Math.max(1, Math.ceil(filteredTasks.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, filteredTasks.length);
  const pageTasks = filteredTasks.slice(startIndex, endIndex);

  const periodLabel = [
    year === "all" ? "Tất cả năm" : `Năm ${year}`,
    month !== "all"
      ? `Tháng ${month}`
      : quarter !== "all"
        ? `Quý ${quarter}`
        : "Cả năm",
  ].join(" · ");

  function setQuickFilter(filter: string) {
    setStatusFilter(filter);
    setRoleFilter("all");
    setKeyword("");
    setCurrentPage(1);
    document.getElementById("tra-cuu-nhiem-vu")?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  }

  function clearFilters() {
    setYear(String(new Date().getFullYear()));
    setMonth(String(new Date().getMonth() + 1));
    setQuarter("all");
    setRoleFilter("all");
    setStatusFilter("all");
    setKeyword("");
    setCurrentPage(1);
  }

  function openUpdate(task: NhiemVu) {
    setEditingTask(task);
    setEditDate(dateOnly(task.ngay_hoan_thanh));
    setEditResult(task.ket_qua_thuc_hien || "");
    setSaveError("");
    setSaveSuccess("");
  }

  async function saveProgress() {
    if (!editingTask) return;

    if (!editDate && !editResult.trim()) {
      setSaveError("Vui lòng nhập ngày hoàn thành hoặc kết quả thực hiện.");
      return;
    }

    setSaving(true);
    setSaveError("");
    setSaveSuccess("");

    const { error: updateError } = await supabase.rpc(
      "cap_nhat_tien_do_ca_nhan",
      {
        p_nhiem_vu_id: editingTask.id,
        p_ngay_hoan_thanh: editDate || null,
        p_ket_qua_thuc_hien: editResult.trim() || null,
      }
    );

    if (updateError) {
      setSaveError(
        updateError.message ||
        "Không cập nhật được tiến độ. Vui lòng kiểm tra quyền cập nhật và thử lại."
      );
      setSaving(false);
      return;
    }

    setSaveSuccess("Đã cập nhật tiến độ nhiệm vụ.");

    await loadData();

    setEditingTask(null);
    setSelectedTask(null);
    setSaving(false);
  }

  const roleItems: { key: RoleKey; label: string }[] = [
    { key: "lanh_dao", label: "Lãnh đạo phụ trách" },
    { key: "can_bo", label: "Cán bộ phụ trách" },
    { key: "tham_muu", label: "Cán bộ tham mưu" },
  ];

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#EAF3EC] text-gray-800">
      <header className="sticky top-0 z-30 border-b border-emerald-950 bg-[#12643D] text-white shadow-md">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/logo-doan.png"
              alt="Logo Đoàn"
              className="h-10 w-10 shrink-0 object-contain"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-wide sm:text-base">
                TỈNH ĐOÀN LÂM ĐỒNG
              </p>
              <p className="text-xs text-emerald-100">Theo dõi tiến độ công việc</p>
            </div>
          </div>

          <button
  type="button"
  onClick={async () => {
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }}
  className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-white/30 bg-white px-3 text-xs font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-50 sm:text-sm"
>
  <Home size={15} />
  Trang chủ
</button>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        {/* Tiêu đề trang */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#105B37] via-[#167447] to-[#238A55] px-5 py-5 text-white shadow-lg sm:px-7">
          <div className="pointer-events-none absolute -right-12 -top-20 h-64 w-64 rounded-full border-[32px] border-white/10" />
          <div className="relative z-10">
            <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3 py-1 text-[11px] font-semibold">
              <UserRound size={13} />
              KHÔNG GIAN CÔNG VIỆC CÁ NHÂN
            </div>

            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
              <div>
                <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                  Công việc của tôi
                </h1>
                <p className="mt-1 text-sm text-emerald-50">
                  Tra cứu, theo dõi và cập nhật nhiệm vụ được phân công.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/15 px-3 py-2 text-xs font-semibold">
                  <UserRound size={14} />
                  {profile?.ho_ten || "Đang xác định người dùng"}
                </span>
                {profile?.nhom_quyen && (
                  <span className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/15 px-3 py-2 text-xs font-semibold">
                    <ShieldCheck size={14} />
                    {profile.nhom_quyen === "thuong_truc"
                      ? "Thường trực"
                      : profile.nhom_quyen === "truong_ban"
                        ? "Trưởng ban"
                        : profile.nhom_quyen === "pho_truong_ban"
                          ? "Phó Trưởng ban"
                          : "Chuyên viên"}
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {/* TRA CỨU VÀ DANH SÁCH NHIỆM VỤ - ƯU TIÊN ĐẦU TRANG */}
        <section id="tra-cuu-nhiem-vu" className={sectionClass}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-extrabold text-gray-900">
                <ListChecks size={21} className="text-emerald-700" />
                Tra cứu nhiệm vụ
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Tìm kiếm, lọc và cập nhật các nhiệm vụ được giao.
              </p>
            </div>

            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:opacity-60"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              Làm mới dữ liệu
            </button>
          </div>

          {/* Bộ lọc */}
          <div className="rounded-xl border border-emerald-200 bg-[#F0F7F1] p-3 sm:p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-sm font-extrabold text-emerald-900">
                <Filter size={16} />
                Điều kiện tra cứu
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-300 bg-white px-3 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100"
              >
                <RotateCcw size={13} />
                Đặt lại
              </button>
            </div>

            <div className="mb-3">
              <label className="mb-1.5 block text-xs font-bold text-gray-700">
                Tìm theo tên nhiệm vụ, lĩnh vực hoặc nội dung
              </label>
              <div className="flex h-11 items-center gap-2 rounded-lg border border-emerald-300 bg-white px-3 shadow-sm focus-within:border-emerald-600 focus-within:ring-2 focus-within:ring-emerald-100">
                <Search size={17} className="shrink-0 text-emerald-700" />
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Nhập từ khóa cần tìm..."
                  className="w-full min-w-0 bg-transparent text-sm outline-none"
                />
                {keyword && (
                  <button
                    type="button"
                    onClick={() => setKeyword("")}
                    aria-label="Xóa từ khóa"
                    className="rounded-md bg-gray-100 p-1 text-gray-500 hover:bg-gray-200"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
              <div>
                <label className="mb-1.5 block text-xs font-bold text-gray-700">Năm</label>
                <select
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                  className={selectClass}
                >
                  <option value="all">Tất cả năm</option>
                  {years.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-gray-700">Tháng</label>
                <select
                  value={month}
                  disabled={quarter !== "all"}
                  onChange={(e) => {
                    setMonth(e.target.value);
                    setQuarter("all");
                  }}
                  className={selectClass}
                >
                  <option value="all">Tất cả tháng</option>
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>Tháng {m}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-gray-700">Quý</label>
                <select
                  value={quarter}
                  disabled={month !== "all"}
                  onChange={(e) => {
                    setQuarter(e.target.value);
                    setMonth("all");
                  }}
                  className={selectClass}
                >
                  <option value="all">Tất cả quý</option>
                  <option value="1">Quý I</option>
                  <option value="2">Quý II</option>
                  <option value="3">Quý III</option>
                  <option value="4">Quý IV</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-gray-700">Vai trò</label>
                <select
                  value={roleFilter}
                  onChange={(e) => setRoleFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="all">Tất cả vai trò</option>
                  {roleItems
                    .filter((item) => visibleRoles.includes(item.key))
                    .map((item) => (
                      <option key={item.key} value={item.key}>{item.label}</option>
                    ))}
                </select>
              </div>

              <div className="col-span-2 md:col-span-1">
                <label className="mb-1.5 block text-xs font-bold text-gray-700">Trạng thái</label>
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className={selectClass}
                >
                  <option value="all">Tất cả trạng thái</option>
                  <option value="completed">Đã hoàn thành</option>
                  <option value="incomplete">Chưa hoàn thành</option>
                  <option value="overdue">Quá hạn chưa hoàn thành</option>
                  <option value="dueSoon">Sắp đến hạn trong 7 ngày</option>
                  <option value="ahead">Vượt tiến độ</option>
                </select>
              </div>
            </div>
          </div>

          {/* Thanh thông tin danh sách */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3">
            <div>
              <p className="text-sm font-bold text-emerald-950">
                {numberFormat(filteredTasks.length)} nhiệm vụ
              </p>
              <p className="mt-0.5 text-[11px] text-emerald-800">
                {periodLabel}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="page-size" className="text-xs font-semibold text-gray-700">
                Hiển thị
              </label>
              <select
                id="page-size"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
                className="h-9 rounded-lg border border-emerald-300 bg-white px-2 text-xs font-semibold text-gray-800 outline-none"
              >
                {[10, 20, 50, 100, 200, 500].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
              <span className="text-xs text-gray-600">dòng/trang</span>
            </div>
          </div>

          {/* Danh sách nhiệm vụ */}
          {loading ? (
            <div className="py-14 text-center">
              <RefreshCw size={25} className="mx-auto animate-spin text-emerald-700" />
              <p className="mt-3 text-sm text-gray-500">Đang tải danh sách nhiệm vụ...</p>
            </div>
          ) : filteredTasks.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-gray-300 bg-gray-50 px-4 py-12 text-center">
              <ClipboardList size={34} className="mx-auto text-gray-300" />
              <p className="mt-3 font-bold text-gray-700">Không có nhiệm vụ phù hợp</p>
              <p className="mt-1 text-xs text-gray-500">
                Hãy điều chỉnh điều kiện lọc hoặc từ khóa tìm kiếm.
              </p>
            </div>
          ) : (
            <>
              <div className="mt-4 overflow-hidden rounded-xl border border-gray-200">
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[900px] border-collapse text-left">
                    <thead>
                      <tr className="bg-[#12643D] text-xs font-bold text-white">
                        <th className="w-12 px-3 py-3 text-center">STT</th>
                        <th className="px-3 py-3">Nội dung nhiệm vụ</th>
                        <th className="w-40 px-3 py-3">Vai trò</th>
                        <th className="w-28 px-3 py-3">Hạn hoàn thành</th>
                        <th className="w-44 px-3 py-3">Trạng thái</th>
                        <th className="w-44 px-3 py-3 text-center">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageTasks.map((task, index) => {
                        const status = taskStatus(task);
                        const roles = rolesOf(task, name);
                        const remaining = daysRemaining(task.han_hoan_thanh);
                        const isAhead =
                          !!task.ngay_hoan_thanh &&
                          !!task.han_hoan_thanh &&
                          dateOnly(task.ngay_hoan_thanh) < dateOnly(task.han_hoan_thanh);

                        return (
                          <tr
                            key={task.id}
                            className={`border-t border-gray-200 ${
                              status === "overdue"
                                ? "bg-red-50"
                                : status === "dueSoon"
                                  ? "bg-amber-50"
                                  : index % 2 === 0
                                    ? "bg-white"
                                    : "bg-[#F7FAF7]"
                            }`}
                          >
                            <td className="px-3 py-3 text-center text-xs font-bold text-gray-500">
                              {startIndex + index + 1}
                            </td>

                            <td className="px-3 py-3">
                              <p className="text-sm font-bold leading-5 text-gray-900">
                                {task.ten || "Nhiệm vụ chưa có tên"}
                              </p>
                              {task.linh_vuc_lon && (
                                <p className="mt-1 text-[11px] text-gray-500">
                                  {[
                                    task.linh_vuc_lon,
                                    task.linh_vuc_con,
                                  ].filter(Boolean).join(" / ")}
                                </p>
                              )}
                              {isAhead && (
                                <span className="mt-1 inline-flex rounded-md border border-purple-200 bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-800">
                                  Vượt tiến độ
                                </span>
                              )}
                            </td>

                            <td className="px-3 py-3">
                              <div className="flex flex-wrap gap-1">
                                {roles.map((role) => (
                                  <span
                                    key={role}
                                    className={`rounded-md px-2 py-1 text-[10px] font-bold ${
                                      role === "Lãnh đạo phụ trách"
                                        ? "border border-purple-200 bg-purple-100 text-purple-800"
                                        : role === "Cán bộ phụ trách"
                                          ? "border border-emerald-200 bg-emerald-100 text-emerald-800"
                                          : "border border-teal-200 bg-teal-100 text-teal-800"
                                    }`}
                                  >
                                    {role}
                                  </span>
                                ))}
                              </div>
                            </td>

                            <td className="px-3 py-3">
                              <p className="text-xs font-bold text-gray-800">
                                {formatDate(task.han_hoan_thanh)}
                              </p>
                              {status === "overdue" && remaining !== null && (
                                <p className="mt-1 text-[10px] font-bold text-red-700">
                                  Quá {Math.abs(remaining)} ngày
                                </p>
                              )}
                              {status === "dueSoon" && remaining !== null && (
                                <p className="mt-1 text-[10px] font-bold text-amber-800">
                                  {remaining === 0 ? "Đến hạn hôm nay" : `Còn ${remaining} ngày`}
                                </p>
                              )}
                            </td>

                            <td className="px-3 py-3">
                              <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-bold ${statusClass(status)}`}>
                                {statusLabel(status)}
                              </span>
                            </td>

                            <td className="px-3 py-3">
                              <div className="flex items-center justify-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => setSelectedTask(task)}
                                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-100 px-2.5 text-[11px] font-bold text-emerald-900 transition hover:bg-emerald-200"
                                >
                                  <Eye size={13} />
                                  Chi tiết
                                </button>
                                {canUpdateTask(task, name) && (
                                  <button
                                    type="button"
                                    onClick={() => openUpdate(task)}
                                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-700 px-2.5 text-[11px] font-bold text-white transition hover:bg-emerald-800"
                                  >
                                    <Pencil size={13} />
                                    Cập nhật
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Giao diện điện thoại */}
                <div className="divide-y divide-gray-200 md:hidden">
                  {pageTasks.map((task, index) => {
                    const status = taskStatus(task);
                    const roles = rolesOf(task, name);
                    const remaining = daysRemaining(task.han_hoan_thanh);

                    return (
                      <article
                        key={task.id}
                        className={`p-3 ${
                          status === "overdue"
                            ? "bg-red-50"
                            : status === "dueSoon"
                              ? "bg-amber-50"
                              : "bg-white"
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-100 text-xs font-extrabold text-emerald-900">
                            {startIndex + index + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-bold leading-5 text-gray-900">
                              {task.ten || "Nhiệm vụ chưa có tên"}
                            </p>
                            <div className="mt-2 flex flex-wrap gap-1">
                              {roles.map((role) => (
                                <span
                                  key={role}
                                  className="rounded-md border border-emerald-200 bg-emerald-100 px-2 py-1 text-[10px] font-bold text-emerald-800"
                                >
                                  {role}
                                </span>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-2">
                          <div className="rounded-lg border border-gray-200 bg-white p-2">
                            <p className="text-[10px] text-gray-500">Hạn hoàn thành</p>
                            <p className="mt-1 text-xs font-bold text-gray-800">
                              {formatDate(task.han_hoan_thanh)}
                            </p>
                          </div>
                          <div className="rounded-lg border border-gray-200 bg-white p-2">
                            <p className="text-[10px] text-gray-500">Tình trạng</p>
                            <span className={`mt-1 inline-flex rounded-full border px-2 py-1 text-[10px] font-bold ${statusClass(status)}`}>
                              {statusLabel(status)}
                            </span>
                          </div>
                        </div>

                        {status === "overdue" && remaining !== null && (
                          <p className="mt-2 text-xs font-bold text-red-700">
                            Đã quá hạn {Math.abs(remaining)} ngày.
                          </p>
                        )}
                        {status === "dueSoon" && remaining !== null && (
                          <p className="mt-2 text-xs font-bold text-amber-800">
                            {remaining === 0 ? "Đến hạn hôm nay." : `Còn ${remaining} ngày đến hạn.`}
                          </p>
                        )}

                        <div className="mt-3 flex gap-2 border-t border-gray-200 pt-3">
                          <button
                            type="button"
                            onClick={() => setSelectedTask(task)}
                            className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-300 bg-emerald-100 px-2 text-xs font-bold text-emerald-900"
                          >
                            <Eye size={14} />
                            Xem chi tiết
                          </button>
                          {canUpdateTask(task, name) && (
                            <button
                              type="button"
                              onClick={() => openUpdate(task)}
                              className="inline-flex h-9 flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-700 bg-emerald-700 px-2 text-xs font-bold text-white"
                            >
                              <Pencil size={14} />
                              Cập nhật tiến độ
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* Phân trang */}
              <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-gray-100 pt-4 sm:flex-row">
                <p className="text-xs text-gray-500">
                  Hiển thị{" "}
                  <strong>{numberFormat(startIndex + 1)}–{numberFormat(endIndex)}</strong>
                  {" / "}
                  <strong>{numberFormat(filteredTasks.length)}</strong> nhiệm vụ
                  {" · "}Trang {safePage}/{totalPages}
                </p>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(1)}
                    disabled={safePage === 1}
                    className="h-9 rounded-lg border border-gray-300 bg-gray-100 px-3 text-xs font-bold text-gray-700 hover:bg-gray-200 disabled:opacity-40"
                  >
                    Đầu
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    disabled={safePage === 1}
                    className="h-9 rounded-lg border border-emerald-300 bg-emerald-100 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-200 disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <span className="flex h-9 min-w-10 items-center justify-center rounded-lg border border-emerald-700 bg-emerald-700 px-3 text-xs font-extrabold text-white">
                    {safePage}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                    disabled={safePage >= totalPages}
                    className="h-9 rounded-lg border border-emerald-300 bg-emerald-100 px-3 text-xs font-bold text-emerald-900 hover:bg-emerald-200 disabled:opacity-40"
                  >
                    Sau
                  </button>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(totalPages)}
                    disabled={safePage >= totalPages}
                    className="h-9 rounded-lg border border-gray-300 bg-gray-100 px-3 text-xs font-bold text-gray-700 hover:bg-gray-200 disabled:opacity-40"
                  >
                    Cuối
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        {/* TỔNG QUAN - ĐƯA XUỐNG DƯỚI BẢNG TRA CỨU */}
        <section>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-gray-800">
                <ClipboardList size={19} className="text-emerald-700" />
                Tổng quan nhiệm vụ
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Số liệu theo khoảng thời gian đang chọn ở bộ lọc.
              </p>
            </div>
            <span className="rounded-lg border border-emerald-200 bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900">
              {periodLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Tổng nhiệm vụ",
                value: stats.total,
                note: "Nhiệm vụ được phân công",
                icon: ClipboardList,
                style: "border-gray-200 bg-white text-gray-800",
              },
              {
                label: "Đã hoàn thành",
                value: stats.completed,
                note: `${completionRate}% tổng nhiệm vụ`,
                icon: CheckCircle2,
                style: "border-green-200 bg-green-50 text-green-800",
              },
              {
                label: "Chưa hoàn thành",
                value: stats.incomplete,
                note: "Đang thực hiện hoặc chưa hoàn tất",
                icon: Clock3,
                style: "border-amber-200 bg-amber-50 text-amber-800",
              },
              {
                label: "Quá hạn",
                value: stats.overdue,
                note: "Cần ưu tiên theo dõi",
                icon: AlertCircle,
                style: "border-red-200 bg-red-50 text-red-800",
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className={`rounded-xl border p-4 shadow-sm ${item.style}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold">{item.label}</p>
                    <Icon size={19} />
                  </div>
                  <p className="mt-2 text-3xl font-extrabold">
                    {numberFormat(item.value)}
                  </p>
                  <p className="mt-1 text-[11px] opacity-80">{item.note}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Tỷ lệ hoàn thành và vượt tiến độ */}
        <section className="grid gap-3 lg:grid-cols-2">
          <div className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-gray-800">Tỷ lệ hoàn thành</h2>
                <p className="mt-1 text-xs text-gray-500">
                  Tính trên tổng số nhiệm vụ được giao.
                </p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800">
                <TrendingUp size={20} />
              </span>
            </div>

            <div className="mt-4 flex items-end justify-between gap-3">
              <p className="text-4xl font-extrabold text-emerald-800">{completionRate}%</p>
              <p className="pb-1 text-xs font-semibold text-gray-500">
                {numberFormat(stats.completed)} / {numberFormat(stats.total)} nhiệm vụ
              </p>
            </div>

            <div className="mt-3 h-3 overflow-hidden rounded-full bg-gray-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-700 to-green-500 transition-all"
                style={{ width: `${completionRate}%` }}
              />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-green-200 bg-green-50 p-3">
                <p className="text-xs font-semibold text-green-800">Hoàn thành đúng hạn</p>
                <p className="mt-1 text-2xl font-extrabold text-green-800">
                  {numberFormat(stats.onTime)}
                </p>
              </div>
              <div className="rounded-xl border border-orange-200 bg-orange-50 p-3">
                <p className="text-xs font-semibold text-orange-800">Hoàn thành quá hạn</p>
                <p className="mt-1 text-2xl font-extrabold text-orange-800">
                  {numberFormat(stats.lateCompleted)}
                </p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-purple-200 bg-white p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-extrabold text-gray-800">Kết quả vượt tiến độ</h2>
                <p className="mt-1 text-xs text-gray-500">
                  Hoàn thành trước thời hạn được giao.
                </p>
              </div>
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-100 text-purple-800">
                <Target size={20} />
              </span>
            </div>

            <p className="mt-4 text-4xl font-extrabold text-purple-800">{aheadRate}%</p>
            <p className="mt-1 text-xs text-gray-500">
              Tỷ lệ trên số nhiệm vụ đã hoàn thành.
            </p>

            <div className="mt-3 h-3 overflow-hidden rounded-full bg-purple-50">
              <div
                className="h-full rounded-full bg-purple-600 transition-all"
                style={{ width: `${aheadRate}%` }}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-purple-200 bg-purple-50 p-3">
              <div>
                <p className="text-xs font-semibold text-purple-800">
                  Số nhiệm vụ vượt tiến độ
                </p>
                <p className="mt-1 text-2xl font-extrabold text-purple-800">
                  {numberFormat(stats.ahead)}
                  <span className="ml-1 text-xs font-medium text-purple-700">
                    / {numberFormat(stats.completed)} đã hoàn thành
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQuickFilter("ahead")}
                className="inline-flex h-9 items-center gap-1 rounded-lg border border-purple-300 bg-white px-3 text-xs font-bold text-purple-800 transition hover:bg-purple-100"
              >
                Xem nhiệm vụ <ChevronRight size={14} />
              </button>
            </div>
          </div>
        </section>

        {/* Theo dõi thời hạn */}
        <section className={sectionClass}>
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h2 className="flex items-center gap-2 text-base font-extrabold text-gray-800">
                <CalendarClock size={19} className="text-emerald-700" />
                Theo dõi thời hạn
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Nhiệm vụ chưa hoàn thành cần ưu tiên.
              </p>
            </div>
            <span className="rounded-lg bg-emerald-100 px-3 py-2 text-xs font-bold text-emerald-900">
              {numberFormat(stats.overdue + stats.dueSoon)} cần lưu ý
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setQuickFilter("overdue")}
              className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 p-3 text-left transition hover:bg-red-100"
            >
              <div>
                <p className="text-sm font-bold text-red-800">Quá hạn chưa hoàn thành</p>
                <p className="mt-1 text-2xl font-extrabold text-red-800">
                  {numberFormat(stats.overdue)}
                </p>
              </div>
              <AlertCircle size={25} className="text-red-700" />
            </button>

            <button
              type="button"
              onClick={() => setQuickFilter("dueSoon")}
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-left transition hover:bg-amber-100"
            >
              <div>
                <p className="text-sm font-bold text-amber-800">Sắp đến hạn trong 7 ngày</p>
                <p className="mt-1 text-2xl font-extrabold text-amber-800">
                  {numberFormat(stats.dueSoon)}
                </p>
              </div>
              <CalendarClock size={25} className="text-amber-700" />
            </button>
          </div>
        </section>

        {/* Nhiệm vụ theo vai trò */}
        {visibleRoles.length > 0 && (
          <section className={sectionClass}>
            <div className="mb-3">
              <h2 className="flex items-center gap-2 text-base font-extrabold text-gray-800">
                <Users size={19} className="text-emerald-700" />
                Nhiệm vụ theo vai trò
              </h2>
              <p className="mt-1 text-xs text-gray-500">
                Một nhiệm vụ có thể thuộc nhiều vai trò nhưng chỉ tính một lần trong tổng nhiệm vụ cá nhân.
              </p>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {visibleRoles.map((key) => {
                const item = roleStats[key];
                const label = roleItems.find((role) => role.key === key)?.label || "";
                const percent = item.total
                  ? Math.round((item.completed / item.total) * 100)
                  : 0;

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setRoleFilter(key);
                      setStatusFilter("all");
                      document.getElementById("tra-cuu-nhiem-vu")?.scrollIntoView({
                        behavior: "smooth",
                        block: "start",
                      });
                    }}
                    className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-100"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-emerald-900">{label}</p>
                      <BriefcaseBusiness size={18} className="text-emerald-700" />
                    </div>
                    <div className="mt-3 flex items-end justify-between">
                      <p className="text-2xl font-extrabold text-emerald-800">{percent}%</p>
                      <p className="text-xs font-semibold text-emerald-800">
                        {item.completed}/{item.total} hoàn thành
                      </p>
                    </div>
                    <div className="mt-3 h-2 overflow-hidden rounded-full bg-white">
                      <div
                        className="h-full rounded-full bg-emerald-600"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[11px] font-semibold text-emerald-800">
                      Lọc theo vai trò <ChevronRight size={12} className="inline" />
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <footer className="border-t border-emerald-200 pt-4 text-center">
          <p className="text-xs font-extrabold tracking-wider text-emerald-800">
            TỈNH ĐOÀN LÂM ĐỒNG
          </p>
          <p className="mt-1 text-[11px] text-gray-500">
            Hệ thống theo dõi tiến độ thực hiện nhiệm vụ
          </p>
        </footer>
      </div>

      {/* CỬA SỔ XEM CHI TIẾT */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center bg-black/55 p-0 sm:items-center sm:p-5"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedTask(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[94dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#105B37] to-[#238A55] p-4 text-white sm:p-5">
              <div className="min-w-0">
                <p className="text-[10px] font-bold tracking-wider text-emerald-100">
                  THÔNG TIN NHIỆM VỤ
                </p>
                <h2 className="mt-1 break-words text-base font-extrabold leading-6 sm:text-lg">
                  {selectedTask.ten || "Nhiệm vụ chưa có tên"}
                </h2>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {rolesOf(selectedTask, name).map((role) => (
                    <span
                      key={role}
                      className="rounded-md border border-white/30 bg-white/15 px-2 py-1 text-[10px] font-semibold"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                aria-label="Đóng"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/15 text-white hover:bg-white/25"
              >
                <X size={18} />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Ngày giao</p>
                  <p className="mt-1 text-sm font-bold text-gray-800">
                    {formatDate(selectedTask.ngay_giao)}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Hạn hoàn thành</p>
                  <p className="mt-1 text-sm font-bold text-gray-800">
                    {formatDate(selectedTask.han_hoan_thanh)}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Ngày hoàn thành</p>
                  <p className="mt-1 text-sm font-bold text-gray-800">
                    {formatDate(selectedTask.ngay_hoan_thanh)}
                  </p>
                </div>
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Trạng thái</p>
                  <span className={`mt-1 inline-flex rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusClass(taskStatus(selectedTask))}`}>
                    {statusLabel(taskStatus(selectedTask))}
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <h3 className="mb-3 text-sm font-extrabold text-emerald-900">
                  Thành phần được phân công
                </h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <p className="text-xs text-gray-500">Lãnh đạo phụ trách</p>
                    <p className="mt-1 font-semibold text-gray-800">
                      {selectedTask.can_bo_phu_trach || "Chưa phân công"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Cán bộ phụ trách</p>
                    <p className="mt-1 font-semibold text-gray-800">
                      {selectedTask.can_bo || "Chưa phân công"}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Cán bộ tham mưu</p>
                    <p className="mt-1 font-semibold text-gray-800">
                      {selectedTask.can_bo_tham_muu || "Chưa phân công"}
                    </p>
                  </div>
                </div>
              </div>

              {selectedTask.linh_vuc_lon && (
                <div>
                  <h3 className="text-sm font-bold text-gray-700">Lĩnh vực</h3>
                  <p className="mt-1 rounded-lg border border-gray-200 bg-white p-3 text-sm leading-6 text-gray-700">
                    {[selectedTask.linh_vuc_lon, selectedTask.linh_vuc_con].filter(Boolean).join(" / ")}
                  </p>
                </div>
              )}

              {selectedTask.san_pham && (
                <div>
                  <h3 className="text-sm font-bold text-gray-700">Sản phẩm dự kiến</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-white p-3 text-sm leading-6 text-gray-700">
                    {selectedTask.san_pham}
                  </p>
                </div>
              )}

              {selectedTask.ghi_chu && (
                <div>
                  <h3 className="text-sm font-bold text-gray-700">Ghi chú nhiệm vụ</h3>
                  <p className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-gray-200 bg-white p-3 text-sm leading-6 text-gray-700">
                    {selectedTask.ghi_chu}
                  </p>
                </div>
              )}

              <div>
                <h3 className="text-sm font-bold text-gray-700">Kết quả thực hiện</h3>
                <p className="mt-1 whitespace-pre-wrap break-words rounded-lg border border-green-200 bg-green-50 p-3 text-sm leading-6 text-gray-700">
                  {selectedTask.ket_qua_thuc_hien || "Chưa có kết quả cập nhật."}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50 p-3 sm:p-4">
              {canUpdateTask(selectedTask, name) && (
                <button
                  type="button"
                  onClick={() => openUpdate(selectedTask)}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-4 text-sm font-bold text-white transition hover:bg-emerald-800"
                >
                  <Pencil size={15} />
                  Cập nhật tiến độ
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-gray-300 bg-white px-5 text-sm font-bold text-gray-700 transition hover:bg-gray-100"
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CỬA SỔ CẬP NHẬT TIẾN ĐỘ */}
      {editingTask && (
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-5"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !saving) setEditingTask(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            className="flex max-h-[92dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
          >
            <div className="flex items-start justify-between gap-3 bg-gradient-to-r from-[#105B37] to-[#238A55] p-4 text-white sm:p-5">
              <div>
                <p className="text-[10px] font-bold tracking-wider text-emerald-100">
                  CẬP NHẬT TIẾN ĐỘ
                </p>
                <h2 className="mt-1 text-lg font-extrabold">Cập nhật nhiệm vụ</h2>
                <p className="mt-1 text-xs leading-5 text-emerald-50">
                  {editingTask.ten || "Nhiệm vụ chưa có tên"}
                </p>
              </div>
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingTask(null)}
                aria-label="Đóng"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/15 text-white hover:bg-white/25 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto p-4 sm:p-5">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-gray-200 bg-gray-50 p-3">
                  <p className="text-xs text-gray-500">Ngày giao</p>
                  <p className="mt-1 text-sm font-bold text-gray-800">
                    {formatDate(editingTask.ngay_giao)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <p className="text-xs text-amber-800">Hạn hoàn thành</p>
                  <p className="mt-1 text-sm font-bold text-amber-900">
                    {formatDate(editingTask.han_hoan_thanh)}
                  </p>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-gray-800">
                  Ngày hoàn thành
                </label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="h-11 w-full rounded-lg border border-emerald-300 bg-emerald-50 px-3 text-sm font-medium text-gray-800 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                />
                <p className="mt-1 text-[11px] text-gray-500">
                  Chỉ nhập ngày hoàn thành khi nhiệm vụ đã hoàn tất.
                </p>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-bold text-gray-800">
                  Kết quả thực hiện
                </label>
                <textarea
                  value={editResult}
                  onChange={(e) => setEditResult(e.target.value)}
                  rows={5}
                  placeholder="Nhập kết quả thực hiện nhiệm vụ..."
                  className="w-full rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-3 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              {saveError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  {saveError}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-gray-200 bg-gray-50 p-3 sm:p-4">
              <button
                type="button"
                disabled={saving}
                onClick={() => setEditingTask(null)}
                className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 bg-white px-4 text-sm font-bold text-gray-700 transition hover:bg-gray-100 disabled:opacity-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={saveProgress}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-emerald-700 bg-emerald-700 px-5 text-sm font-bold text-white shadow-sm transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {saving ? (
                  <>
                    <RefreshCw size={15} className="animate-spin" />
                    Đang lưu...
                  </>
                ) : (
                  <>
                    <Save size={15} />
                    Lưu cập nhật
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {saveSuccess && !editingTask && (
        <div className="fixed bottom-5 right-5 z-[120] rounded-xl border border-green-300 bg-green-100 px-4 py-3 text-sm font-bold text-green-900 shadow-lg">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 size={17} />
            {saveSuccess}
          </span>
          <button
            type="button"
            onClick={() => setSaveSuccess("")}
            className="ml-3 rounded p-1 hover:bg-green-200"
            aria-label="Đóng thông báo"
          >
            <X size={14} />
          </button>
        </div>
      )}
    </main>
  );
}
