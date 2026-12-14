
"use client";

import { supabase } from "@/lib/supabase";
import { useCallback, useEffect, useMemo, useState, Fragment } from "react";
import Link from "next/link";
import {
  Home,
  Search,
  Download,
  RefreshCw,
  ClipboardList,
  CheckCircle2,
  Clock3,
  AlertCircle,
  Award,
  X,
  CalendarDays,
  ShieldCheck,
  ChartNoAxesCombined,
  Monitor,
  ChevronDown,
  ChevronUp,
  TrendingUp,
} from "lucide-react";
import * as XLSX from "xlsx";

type RawItem = {
  id: string;
  ten: string | null;
  nam: number | null;
  quy: number | null;
  thang: number | null;
  loai_nhiem_vu: string | null;
  can_bo: string | null;
  can_bo_tham_muu: string | null;
  can_bo_phu_trach: string | null;
  tien_do: string | null;
  ngay_giao: string | null;
  han_hoan_thanh: string | null;
  ngay_hoan_thanh: string | null;
};

type ThongKe = {
  can_bo_tham_muu: string;
  tong: number;
  dungHan: number;
  vuotTienDo: number;
  quaHan: number;
  chuaHT: number;
  diem: number;
  tyLeVuot: number;
  xepLoai: string;
};

type CheDo = "nam" | "quy" | "thang";
type NhomDanhGia = "thuc_hien" | "phu_trach";

const getQuarter = (month: number | null) => {
  if (!month || month < 1 || month > 12) return null;
  return Math.ceil(month / 3);
};

const chuanHoaNgay = (value: string | null) =>
  value ? value.slice(0, 10) : "";

const laVuotTienDo = (item: RawItem) => {
  const ngayHoanThanh = chuanHoaNgay(item.ngay_hoan_thanh);
  const hanHoanThanh = chuanHoaNgay(item.han_hoan_thanh);

  return Boolean(
    ngayHoanThanh &&
    hanHoanThanh &&
    ngayHoanThanh < hanHoanThanh
  );
};

const laQuaHan = (item: RawItem) => {
  const ngayHoanThanh = chuanHoaNgay(item.ngay_hoan_thanh);
  const hanHoanThanh = chuanHoaNgay(item.han_hoan_thanh);

  if (ngayHoanThanh && hanHoanThanh) {
    return ngayHoanThanh > hanHoanThanh;
  }

  if (ngayHoanThanh) return false;

  return (item.tien_do || "").toLocaleLowerCase("vi").includes("quá hạn");
};

const laHoanThanh = (item: RawItem) => {
  if (item.ngay_hoan_thanh) return true;

  const status = (item.tien_do || "").toLocaleLowerCase("vi").trim();

  return (
    status.includes("hoàn thành đúng hạn") ||
    status.includes("hoàn thành quá hạn") ||
    (status.includes("đã hoàn thành") && !status.includes("chưa hoàn thành"))
  );
};

const laDungHan = (item: RawItem) => {
  if (!laHoanThanh(item)) return false;
  if (laVuotTienDo(item) || laQuaHan(item)) return false;

  return true;
};

const getColor = (xepLoai: string) => {
  const value = xepLoai.trim().toUpperCase();

  if (value === "HTSXNV") return "bg-emerald-100 text-emerald-800";
  if (value === "HTTNV") return "bg-lime-100 text-lime-800";
  if (value === "HTNV") return "bg-amber-100 text-amber-800";
  return "bg-rose-100 text-rose-800";
};

const tinhXepLoai = (
  tong: number,
  dungHan: number,
  vuotTienDo: number,
  quaHan: number,
  chuaHT: number
) => {
  const diem =
    tong > 0
      ? Math.round(
          ((dungHan + vuotTienDo + quaHan * 0.5) / tong) * 100
        )
      : 0;

  const tyLeVuot = tong > 0 ? (vuotTienDo / tong) * 100 : 0;

  let xepLoai = "Không HTNV";

  if (tong > 0 && chuaHT === 0) {
    if (diem >= 90 && tyLeVuot >= 30) {
      xepLoai = "HTSXNV";
    } else if (diem >= 75) {
      xepLoai = "HTTNV";
    } else if (diem >= 50) {
      xepLoai = "HTNV";
    }
  }

  return {
    diem,
    tyLeVuot: Math.round(tyLeVuot * 10) / 10,
    xepLoai,
  };
};

const formatDate = (value: string | null) => {
  if (!value) return "Chưa cập nhật";

  const date = new Date(`${value}T00:00:00`);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("vi-VN");
};

export default function ThongKePage() {
  const today = new Date();
  const namThongKe = today.getFullYear();
  const thangHienTai = today.getMonth() + 1;
  const quyHienTai = Math.ceil(thangHienTai / 3);

  // Mặc định hiển thị thống kê tháng hiện tại
  const [mode, setMode] = useState<CheDo>("thang");
  const [showPeriodPicker, setShowPeriodPicker] = useState(true);

  const [thang, setThang] = useState(String(thangHienTai));
  const [quy, setQuy] = useState(String(quyHienTai));

  const [nhomDanhGia, setNhomDanhGia] =
    useState<NhomDanhGia>("thuc_hien");

  const [rawData, setRawData] = useState<RawItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [selectedCanBo, setSelectedCanBo] = useState("");
  const [expandedCanBo, setExpandedCanBo] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data, error: queryError } = await supabase
        .from("nhiem_vu")
        .select(
          "id, ten, nam, quy, thang, loai_nhiem_vu, can_bo, can_bo_tham_muu, can_bo_phu_trach, tien_do, ngay_giao, han_hoan_thanh, ngay_hoan_thanh"
        )
        .eq("nam", namThongKe)
        .limit(5000);

      if (queryError) {
        setError("Không tải được dữ liệu: " + queryError.message);
        setRawData([]);
      } else {
        setRawData((data || []) as RawItem[]);
      }
    } catch (err) {
      setError(
        "Có lỗi khi tải dữ liệu: " +
          (err instanceof Error ? err.message : "Vui lòng thử lại.")
      );
      setRawData([]);
    } finally {
      setLoading(false);
    }
  }, [namThongKe]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    const reload = () => loadData();

    window.addEventListener("nhiem_vu_updated", reload);

    return () => {
      window.removeEventListener("nhiem_vu_updated", reload);
    };
  }, [loadData]);

  // LỌC NHIỆM VỤ THEO KỲ
  const periodData = useMemo(() => {
    if (mode === "nam") {
      return rawData;
    }

    return rawData.filter((item) => {
      if (mode === "thang") {
        return Number(item.thang) === Number(thang);
      }

      const taskQuarter = item.quy || getQuarter(item.thang);
      return Number(taskQuarter) === Number(quy);
    });
  }, [rawData, mode, thang, quy]);

  // XÁC ĐỊNH CÁN BỘ THEO NHÓM ĐÁNH GIÁ
  const getCanBo = useCallback(
    (item: RawItem) => {
      return nhomDanhGia === "thuc_hien"
        ? item.can_bo?.trim() || item.can_bo_tham_muu?.trim() || ""
        : item.can_bo_phu_trach?.trim() || "";
    },
    [nhomDanhGia]
  );

  // TỔNG HỢP VÀ XẾP LOẠI
  const data = useMemo(() => {
    const map: Record<
      string,
      {
        can_bo_tham_muu: string;
        tong: number;
        dungHan: number;
        vuotTienDo: number;
        quaHan: number;
        chuaHT: number;
      }
    > = {};

    periodData.forEach((item) => {
      const ten = getCanBo(item);

      if (!ten) return;

      if (!map[ten]) {
        map[ten] = {
          can_bo_tham_muu: ten,
          tong: 0,
          dungHan: 0,
          vuotTienDo: 0,
          quaHan: 0,
          chuaHT: 0,
        };
      }

      const cb = map[ten];
      cb.tong++;

      if (!laHoanThanh(item)) {
        cb.chuaHT++;
      } else if (laVuotTienDo(item)) {
        cb.vuotTienDo++;
      } else if (laQuaHan(item)) {
        cb.quaHan++;
      } else if (laDungHan(item)) {
        cb.dungHan++;
      } else {
        cb.chuaHT++;
      }
    });

    const result: ThongKe[] = Object.values(map).map((cb) => {
      const { diem, tyLeVuot, xepLoai } = tinhXepLoai(
        cb.tong,
        cb.dungHan,
        cb.vuotTienDo,
        cb.quaHan,
        cb.chuaHT
      );

      return {
        ...cb,
        diem,
        tyLeVuot,
        xepLoai,
      };
    });

    result.sort(
      (a, b) =>
        b.diem - a.diem ||
        b.tyLeVuot - a.tyLeVuot ||
        a.can_bo_tham_muu.localeCompare(
          b.can_bo_tham_muu,
          "vi"
        )
    );

    return result;
  }, [periodData, getCanBo]);

  const allCanBo = useMemo(
    () => data.map((item) => item.can_bo_tham_muu),
    [data]
  );

  const suggestedNames = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase("vi");

    if (!keyword || selectedCanBo) return [];

    return allCanBo.filter((name) =>
      name.toLocaleLowerCase("vi").includes(keyword)
    );
  }, [search, allCanBo, selectedCanBo]);

  const filteredData = useMemo(() => {
    if (selectedCanBo) {
      return data.filter(
        (item) => item.can_bo_tham_muu === selectedCanBo
      );
    }

    const keyword = search.trim().toLocaleLowerCase("vi");

    if (!keyword) return data;

    return data.filter((item) =>
      item.can_bo_tham_muu.toLocaleLowerCase("vi").includes(keyword)
    );
  }, [data, search, selectedCanBo]);

  // CHI TIẾT NHIỆM VỤ CỦA CÁN BỘ
  const getTasksForCanBo = useCallback(
    (name: string) => {
      return periodData.filter(
        (item) => getCanBo(item) === name
      );
    },
    [periodData, getCanBo]
  );

  const totals = useMemo(() => {
    return filteredData.reduce(
      (acc, item) => ({
        tong: acc.tong + item.tong,
        dungHan: acc.dungHan + item.dungHan,
        vuotTienDo: acc.vuotTienDo + item.vuotTienDo,
        quaHan: acc.quaHan + item.quaHan,
        chuaHT: acc.chuaHT + item.chuaHT,
      }),
      {
        tong: 0,
        dungHan: 0,
        vuotTienDo: 0,
        quaHan: 0,
        chuaHT: 0,
      }
    );
  }, [filteredData]);

  const tongTyLeVuot =
    totals.tong > 0
      ? Math.round((totals.vuotTienDo / totals.tong) * 1000) / 10
      : 0;

  const tongDiem =
    totals.tong > 0
      ? Math.round(
          ((totals.dungHan +
            totals.vuotTienDo +
            totals.quaHan * 0.5) /
            totals.tong) *
            100
        )
      : 0;

  // TÊN KỲ THỐNG KÊ
  const tenKy =
    mode === "nam"
      ? `Cả năm ${namThongKe}`
      : mode === "quy"
        ? `Quý ${quy}/${namThongKe}`
        : `Tháng ${thang}/${namThongKe}`;

  // XUẤT EXCEL
  const handleDownload = () => {
    if (filteredData.length === 0) {
      alert("Không có dữ liệu để tải xuống.");
      return;
    }

    const tenNhom =
      nhomDanhGia === "thuc_hien"
        ? "Can-bo-thuc-hien"
        : "Thuong-truc-phu-trach";

    const exportData = filteredData.map((item, index) => ({
      STT: index + 1,
      [nhomDanhGia === "thuc_hien"
        ? "Cán bộ thực hiện"
        : "Thường trực phụ trách"]: item.can_bo_tham_muu,
      "Tổng nhiệm vụ": item.tong,
      "Hoàn thành đúng hạn": item.dungHan,
      "Hoàn thành vượt tiến độ": item.vuotTienDo,
      "Tỷ lệ vượt tiến độ (%)": item.tyLeVuot,
      "Hoàn thành quá hạn": item.quaHan,
      "Chưa hoàn thành": item.chuaHT,
      "Điểm đánh giá": item.diem,
      "Xếp loại": item.xepLoai,
    }));

    const worksheet = XLSX.utils.json_to_sheet(exportData);

    worksheet["!cols"] = [
      { wch: 7 },
      { wch: 30 },
      { wch: 16 },
      { wch: 22 },
      { wch: 25 },
      { wch: 20 },
      { wch: 22 },
      { wch: 20 },
      { wch: 16 },
      { wch: 18 },
    ];

    const workbook = XLSX.utils.book_new();

    const tenKyExcel =
      mode === "nam"
        ? `Nam_${namThongKe}`
        : mode === "quy"
          ? `Quy_${quy}`
          : `Thang_${thang}`;

    XLSX.utils.book_append_sheet(workbook, worksheet, tenKyExcel);

    const tenFile = selectedCanBo
      ? `Thong-ke-${tenNhom}-${selectedCanBo}-${tenKyExcel}-${namThongKe}.xlsx`
      : `Thong-ke-${tenNhom}-${tenKyExcel}-${namThongKe}.xlsx`;

    XLSX.writeFile(workbook, tenFile);
  };

  const resetFilter = () => {
    setSearch("");
    setSelectedCanBo("");
    setExpandedCanBo("");
  };

  const changeMode = (value: CheDo) => {
    setMode(value);
    setShowPeriodPicker(true);
    resetFilter();
  };

  const toggleCanBo = (name: string) => {
    setExpandedCanBo((current) => current === name ? "" : name);
  };

  const tenNhom =
    nhomDanhGia === "thuc_hien"
      ? "Cán bộ thực hiện"
      : "Thường trực phụ trách";

  // CHI TIẾT NHIỆM VỤ
  const renderTaskDetails = (name: string) => {
    const tasks = getTasksForCanBo(name);

    const vuotTienDo = tasks.filter(laVuotTienDo);
    const quaHan = tasks.filter(
      (item) => laHoanThanh(item) && laQuaHan(item)
    );
    const dungHan = tasks.filter(
      (item) => laHoanThanh(item) && laDungHan(item)
    );
    const chuaHT = tasks.filter((item) => !laHoanThanh(item));

    const renderGroup = (
      title: string,
      items: RawItem[],
      color: string,
      icon: React.ReactNode,
      emptyText: string
    ) => (
      <div className="mb-4 last:mb-0">
        <div className={`mb-2 flex items-center gap-2 text-sm font-bold ${color}`}>
          {icon}
          <span>{title}</span>
          <span className="rounded-full bg-white/80 px-2 py-0.5 text-xs">
            {items.length}
          </span>
        </div>

        {items.length === 0 ? (
          <p className="pl-6 text-xs italic text-slate-400">
            {emptyText}
          </p>
        ) : (
          <div className="space-y-2">
            {items.map((task, index) => (
              <div
                key={task.id}
                className="rounded-lg border border-slate-200 bg-white p-3"
              >
                <div className="flex items-start gap-2">
                  <span className="mt-0.5 shrink-0 text-xs font-bold text-slate-400">
                    {index + 1}.
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="break-words text-sm font-semibold text-slate-800">
                      {task.ten || "Chưa có tên nhiệm vụ"}
                    </div>

                    {task.tien_do && (
                      <div className="mt-1 text-xs text-slate-500">
                        Tiến độ: {task.tien_do}
                      </div>
                    )}

                    <div className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-slate-500 sm:grid-cols-3">
                      <div>
                        <span className="font-medium text-slate-600">
                          Ngày giao:{" "}
                        </span>
                        {formatDate(task.ngay_giao)}
                      </div>

                      <div>
                        <span className="font-medium text-slate-600">
                          Hạn hoàn thành:{" "}
                        </span>
                        {formatDate(task.han_hoan_thanh)}
                      </div>

                      <div>
                        <span className="font-medium text-slate-600">
                          Ngày hoàn thành:{" "}
                        </span>
                        {formatDate(task.ngay_hoan_thanh)}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );

    return (
      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 sm:p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-emerald-900">
            <ClipboardList size={16} className="mr-2 inline" />
            DANH SÁCH NHIỆM VỤ: {name}
          </div>

          <span className="text-xs text-emerald-700">
            {tenKy} · {tasks.length} nhiệm vụ
          </span>
        </div>

        {renderGroup(
          "HOÀN THÀNH VƯỢT TIẾN ĐỘ",
          vuotTienDo,
          "text-teal-700",
          <TrendingUp size={16} />,
          "Không có nhiệm vụ hoàn thành vượt tiến độ."
        )}

        {renderGroup(
          "HOÀN THÀNH ĐÚNG HẠN",
          dungHan,
          "text-emerald-700",
          <CheckCircle2 size={16} />,
          "Không có nhiệm vụ hoàn thành đúng hạn."
        )}

        {renderGroup(
          "HOÀN THÀNH QUÁ HẠN",
          quaHan,
          "text-amber-700",
          <Clock3 size={16} />,
          "Không có nhiệm vụ hoàn thành quá hạn."
        )}

        {renderGroup(
          "CHƯA HOÀN THÀNH",
          chuaHT,
          "text-rose-700",
          <AlertCircle size={16} />,
          "Không có nhiệm vụ chưa hoàn thành."
        )}
      </div>
    );
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-700">
      {/* HEADER */}
      <header className="sticky top-0 z-30 border-b border-emerald-900 bg-emerald-800 text-white shadow-md">
        <div className="mx-auto flex max-w-[1500px] items-center justify-between gap-3 px-3 py-3 sm:px-5 lg:px-7">
          <Link href="/" className="flex min-w-0 items-center gap-3">
            <img
              src="/logo-doan.png"
              alt="Logo Đoàn"
              className="h-10 w-10 shrink-0 object-contain sm:h-11 sm:w-11"
            />

            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-white sm:text-base">
                TỈNH ĐOÀN LÂM ĐỒNG
              </div>
              <div className="text-xs text-emerald-100">
                Thống kê và đánh giá kết quả công việc
              </div>
            </div>
          </Link>

          <nav className="flex shrink-0 items-center gap-1 sm:gap-2">
            <Link
              href="/"
              title="Trang chủ"
              className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold text-emerald-50 transition hover:bg-white/15 hover:text-white sm:px-3 sm:text-sm"
            >
              <Home size={17} strokeWidth={2} />
              <span className="hidden lg:inline">Trang chủ</span>
            </Link>

            <Link
              href="/tien-do"
              title="Tiến độ công việc"
              className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold text-emerald-50 transition hover:bg-white/15 hover:text-white sm:px-3 sm:text-sm"
            >
              <ClipboardList size={17} strokeWidth={2} />
              <span className="hidden lg:inline">Tiến độ công việc</span>
            </Link>

            <Link
              href="/thong-ke"
              title="Thống kê và đánh giá"
              className="flex items-center gap-1.5 rounded-lg bg-white/15 px-2 py-2 text-xs font-semibold text-white sm:px-3 sm:text-sm"
            >
              <ChartNoAxesCombined size={17} strokeWidth={2} />
              <span className="hidden lg:inline">
                Thống kê và đánh giá
              </span>
            </Link>

            <a
              href="https://hopkhonggiaytd.vercel.app"
              target="_blank"
              rel="noopener noreferrer"
              title="Phòng họp không giấy"
              className="flex items-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold text-emerald-50 transition hover:bg-white/15 hover:text-white sm:px-3 sm:text-sm"
            >
              <Monitor size={17} strokeWidth={2} />
              <span className="hidden lg:inline">
                Phòng họp không giấy
              </span>
            </a>

            <Link
              href="/login"
              title="Đăng nhập quản trị"
              className="flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-bold text-emerald-800 shadow-sm transition hover:bg-emerald-50 sm:px-4 sm:text-sm"
            >
              <ShieldCheck size={17} strokeWidth={2} />
              <span>Đăng nhập</span>
            </Link>
          </nav>
        </div>
      </header>

      {/* MAIN */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-3 md:p-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm md:p-6">
          {/* TITLE */}
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-lg font-bold text-emerald-900">
                Thống kê, đánh giá kết quả thực hiện nhiệm vụ cá nhân
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Kết quả quý là căn cứ đánh giá chính thức; kết quả tháng dùng để theo dõi, tham khảo.
              </p>
            </div>

            <div className="flex gap-2">
              <button
                onClick={loadData}
                disabled={loading}
                className="flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-sm font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
              >
                <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
                Làm mới
              </button>

              <button
                onClick={handleDownload}
                disabled={loading || filteredData.length === 0}
                className="flex h-10 items-center gap-2 rounded-lg bg-emerald-700 px-3 text-sm font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <Download size={16} />
                Xuất Excel
              </button>
            </div>
          </div>

          {/* CHỌN NHÓM ĐÁNH GIÁ */}
          <div className="mb-5 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 md:p-4">
            <div className="mb-3 flex items-center gap-2">
              <Award size={18} className="text-emerald-700" />
              <h3 className="font-bold text-emerald-900">
                Chọn nhóm đánh giá
              </h3>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                onClick={() => {
                  setNhomDanhGia("thuc_hien");
                  resetFilter();
                }}
                className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${
                  nhomDanhGia === "thuc_hien"
                    ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                    : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                }`}
              >
                <span className="flex items-center justify-center gap-2">
                  <ClipboardList size={17} />
                  Cán bộ thực hiện
                </span>
                <span className={`mt-1 block text-xs font-normal ${
                  nhomDanhGia === "thuc_hien" ? "text-emerald-100" : "text-slate-400"
                }`}>
                  Đánh giá kết quả tham mưu, triển khai
                </span>
              </button>

              <button
                onClick={() => {
                  setNhomDanhGia("phu_trach");
                  resetFilter();
                }}
                className={`rounded-xl border px-3 py-3 text-sm font-bold transition ${
                  nhomDanhGia === "phu_trach"
                    ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                    : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                }`}
              >
                <span className="flex items-center justify-center gap-2">
                  <Award size={17} />
                  Thường trực phụ trách
                </span>
                <span className={`mt-1 block text-xs font-normal ${
                  nhomDanhGia === "phu_trach" ? "text-emerald-100" : "text-slate-400"
                }`}>
                  Đánh giá trách nhiệm theo dõi, chỉ đạo
                </span>
              </button>
            </div>
          </div>

          {/* CHỌN KỲ */}
          <div className="mb-5 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 md:p-4">
            <div className="mb-3 flex items-center gap-2">
              <CalendarDays size={18} className="text-emerald-700" />
              <h3 className="font-bold text-emerald-900">
                Chọn kỳ thống kê
              </h3>
              <span className="ml-auto rounded-lg border border-emerald-200 bg-white px-3 py-1 text-sm font-bold text-emerald-800">
                Năm {namThongKe}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => changeMode("nam")}
                className={`rounded-lg border px-5 py-2 text-sm font-semibold transition ${
                  mode === "nam"
                    ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                    : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                }`}
              >
                Thống kê theo năm
              </button>

              <button
                onClick={() => changeMode("quy")}
                className={`rounded-lg border px-5 py-2 text-sm font-semibold transition ${
                  mode === "quy"
                    ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                    : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                }`}
              >
                Thống kê theo quý
              </button>

              <button
                onClick={() => changeMode("thang")}
                className={`rounded-lg border px-5 py-2 text-sm font-semibold transition ${
                  mode === "thang"
                    ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                    : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                }`}
              >
                Thống kê theo tháng
              </button>
            </div>

            {showPeriodPicker && mode === "quy" && (
              <div className="mt-4 border-t border-emerald-100 pt-4">
                <label className="mb-2 block text-xs font-semibold text-slate-600">
                  Chọn quý đánh giá
                </label>

                <div className="grid grid-cols-4 gap-2">
                  {[1, 2, 3, 4].map((value) => (
                    <button
                      key={value}
                      onClick={() => {
                        setQuy(String(value));
                        resetFilter();
                      }}
                      className={`h-10 rounded-lg border text-sm font-semibold transition ${
                        quy === String(value)
                          ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                          : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                      }`}
                    >
                      Quý {value}
                    </button>
                  ))}
                </div>

                <p className="mt-2 text-xs text-emerald-800">
                  Kết quả được tổng hợp trên toàn bộ nhiệm vụ thuộc Quý {quy}, không lấy riêng tháng cuối quý.
                </p>
              </div>
            )}

            {showPeriodPicker && mode === "thang" && (
              <div className="mt-4 border-t border-emerald-100 pt-4">
                <label className="mb-2 block text-xs font-semibold text-slate-600">
                  Chọn tháng theo dõi
                </label>

                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-12">
                  {Array.from({ length: 12 }, (_, i) => (
                    <button
                      key={i + 1}
                      type="button"
                      onClick={() => {
                        setThang(String(i + 1));
                        resetFilter();
                      }}
                      className={`h-10 rounded-lg border text-sm font-semibold transition ${
                        thang === String(i + 1)
                          ? "border-emerald-700 !bg-emerald-700 !text-white shadow-sm"
                          : "border-slate-200 !bg-white text-slate-600 hover:border-emerald-500 hover:text-emerald-700"
                      }`}
                    >
                      T{i + 1}
                    </button>
                  ))}
                </div>

                <p className="mt-2 text-xs text-slate-500">
                  Số liệu tháng chỉ phục vụ theo dõi tiến độ, không thay thế kết quả đánh giá quý.
                </p>
              </div>
            )}

            {mode === "nam" && (
              <p className="mt-3 border-t border-emerald-100 pt-3 text-xs text-emerald-800">
                Kết quả được tổng hợp trên toàn bộ nhiệm vụ thuộc năm {namThongKe}.
              </p>
            )}
          </div>

          {/* TÌM KIẾM */}
          <div className="mb-5 grid grid-cols-1 gap-3 md:grid-cols-2">
            <div className="relative">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Tìm {nhomDanhGia === "thuc_hien" ? "cán bộ thực hiện" : "Thường trực phụ trách"}
              </label>

              <div className="relative">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="text"
                  placeholder="Nhập tên cá nhân..."
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setSelectedCanBo("");
                    setExpandedCanBo("");
                  }}
                  className="h-11 w-full rounded-lg border border-slate-300 pl-10 pr-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />

                {search && !selectedCanBo && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                    {suggestedNames.length > 0 ? (
                      suggestedNames.map((name) => (
                        <button
                          key={name}
                          type="button"
                          onClick={() => {
                            setSelectedCanBo(name);
                            setSearch(name);
                            setExpandedCanBo("");
                          }}
                          className="w-full px-3 py-2.5 text-left text-sm hover:bg-emerald-50"
                        >
                          {name}
                        </button>
                      ))
                    ) : (
                      <div className="px-3 py-3 text-sm text-slate-500">
                        Không tìm thấy cá nhân phù hợp.
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-col">
              <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                Kỳ đang thống kê
              </label>
              <div className="flex h-11 items-center rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-emerald-800">
                {tenKy}
              </div>
            </div>
          </div>

          {selectedCanBo && (
            <div className="mb-4 flex items-center gap-2 text-sm">
              <span className="text-slate-500">Đang lọc:</span>
              <span className="rounded-full bg-emerald-50 px-3 py-1 font-semibold text-emerald-800">
                {selectedCanBo}
              </span>
              <button
                onClick={resetFilter}
                className="flex items-center gap-1 text-slate-500 hover:text-rose-600"
              >
                <X size={15} />
                Bỏ lọc
              </button>
            </div>
          )}

          {/* TỔNG HỢP */}
          <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <ClipboardList size={16} />
                Tổng nhiệm vụ
              </div>
              <div className="mt-2 text-2xl font-bold text-slate-800">
                {totals.tong}
              </div>
            </div>

            <div className="rounded-xl border border-teal-100 bg-teal-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
                <TrendingUp size={16} />
                Vượt tiến độ
              </div>
              <div className="mt-2 text-2xl font-bold text-teal-700">
                {totals.vuotTienDo}
              </div>
              <div className="mt-1 text-xs text-teal-700">
                Tỷ lệ {tongTyLeVuot}%
              </div>
            </div>

            <div className="rounded-xl border border-emerald-100 bg-emerald-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-700">
                <CheckCircle2 size={16} />
                Đúng hạn
              </div>
              <div className="mt-2 text-2xl font-bold text-emerald-700">
                {totals.dungHan}
              </div>
            </div>

            <div className="rounded-xl border border-amber-100 bg-amber-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-700">
                <Clock3 size={16} />
                Quá hạn
              </div>
              <div className="mt-2 text-2xl font-bold text-amber-700">
                {totals.quaHan}
              </div>
            </div>

            <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-rose-700">
                <AlertCircle size={16} />
                Chưa hoàn thành
              </div>
              <div className="mt-2 text-2xl font-bold text-rose-700">
                {totals.chuaHT}
              </div>
            </div>
          </div>

          {/* BẢNG KẾT QUẢ */}
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <h3 className="font-bold text-slate-800">
                {nhomDanhGia === "thuc_hien"
                  ? "Kết quả đánh giá cán bộ thực hiện"
                  : "Kết quả đánh giá Thường trực phụ trách"}
                {" "}— {mode === "nam" ? "theo năm" : mode === "quy" ? "theo quý" : "theo tháng"}
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                {tenKy} · {filteredData.length} cá nhân
              </p>
            </div>
            <div className="text-xs text-slate-500">
              Điểm tổng hợp: {tongDiem}/100
            </div>
          </div>

          {error ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {error}
            </div>
          ) : loading ? (
            <div className="py-12 text-center text-slate-500">
              Đang tải dữ liệu...
            </div>
          ) : filteredData.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 py-12 text-center">
              <ClipboardList
                className="mx-auto mb-2 text-slate-300"
                size={32}
              />
              <p className="font-medium text-slate-600">
                Chưa có dữ liệu đánh giá
              </p>
              <p className="mt-1 text-sm text-slate-400">
                {tenKy} chưa có nhiệm vụ được phân công cho nhóm {tenNhom.toLowerCase()}.
              </p>
            </div>
          ) : (
            <>
              {/* MOBILE */}
              <div className="block md:hidden">
                {filteredData.map((cb, index) => {
                  const isExpanded = expandedCanBo === cb.can_bo_tham_muu;

                  return (
                    <div
                      key={cb.can_bo_tham_muu}
                      className={`mb-3 rounded-xl border p-3 transition ${
                        isExpanded
                          ? "border-emerald-400 bg-emerald-50"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleCanBo(cb.can_bo_tham_muu)}
                        aria-expanded={isExpanded}
                        className="w-full text-left"
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2">
                            <span className="shrink-0 text-sm font-bold text-emerald-700">
                              {index + 1}.
                            </span>
                            <div className="break-words text-sm font-bold text-slate-800">
                              {cb.can_bo_tham_muu}
                            </div>
                          </div>

                          <div className="shrink-0 text-emerald-700">
                            {isExpanded ? <ChevronUp size={19} /> : <ChevronDown size={19} />}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                          <div>
                            <div className="text-[11px] text-slate-500">Tổng nhiệm vụ</div>
                            <div className="mt-0.5 text-sm font-bold text-slate-800">{cb.tong}</div>
                          </div>

                          <div>
                            <div className="text-[11px] text-teal-700">Vượt tiến độ</div>
                            <div className="mt-0.5 text-sm font-bold text-teal-700">
                              {cb.vuotTienDo} ({cb.tyLeVuot}%)
                            </div>
                          </div>

                          <div>
                            <div className="text-[11px] text-slate-500">Hoàn thành đúng hạn</div>
                            <div className="mt-0.5 text-sm font-bold text-emerald-700">{cb.dungHan}</div>
                          </div>

                          <div>
                            <div className="text-[11px] text-slate-500">Hoàn thành quá hạn</div>
                            <div className="mt-0.5 text-sm font-bold text-amber-700">{cb.quaHan}</div>
                          </div>

                          <div>
                            <div className="text-[11px] text-slate-500">Chưa hoàn thành</div>
                            <div className="mt-0.5 text-sm font-bold text-rose-700">{cb.chuaHT}</div>
                          </div>

                          <div>
                            <div className="text-[11px] text-slate-500">Điểm</div>
                            <div className="mt-0.5 text-sm font-bold text-slate-800">{cb.diem}/100</div>
                          </div>

                          <div className="col-span-2">
                            <div className="mb-1 text-[11px] text-slate-500">Đánh giá</div>
                            <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${getColor(cb.xepLoai)}`}>
                              {cb.xepLoai}
                            </span>
                          </div>
                        </div>

                        <div className="mt-3 flex items-center justify-center gap-1 border-t border-emerald-100 pt-2 text-xs font-semibold text-emerald-700">
                          <ClipboardList size={14} />
                          {isExpanded ? "Thu gọn nhiệm vụ" : "Nhấn để xem nhiệm vụ"}
                        </div>
                      </button>

                      {isExpanded && renderTaskDetails(cb.can_bo_tham_muu)}
                    </div>
                  );
                })}

                {/* TỔNG CỘNG MOBILE */}
                <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <div className="mb-3 text-sm font-bold text-slate-800">
                    TỔNG CỘNG
                  </div>

                  <div className="grid grid-cols-2 gap-x-4 gap-y-3">
                    <div>
                      <div className="text-[11px] text-slate-500">Tổng nhiệm vụ</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-800">{totals.tong}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-teal-700">Vượt tiến độ</div>
                      <div className="mt-0.5 text-sm font-bold text-teal-700">
                        {totals.vuotTienDo} ({tongTyLeVuot}%)
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Hoàn thành đúng hạn</div>
                      <div className="mt-0.5 text-sm font-bold text-emerald-700">{totals.dungHan}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Hoàn thành quá hạn</div>
                      <div className="mt-0.5 text-sm font-bold text-amber-700">{totals.quaHan}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Chưa hoàn thành</div>
                      <div className="mt-0.5 text-sm font-bold text-rose-700">{totals.chuaHT}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-500">Điểm tổng hợp</div>
                      <div className="mt-0.5 text-sm font-bold text-slate-800">{tongDiem}/100</div>
                    </div>
                  </div>
                </div>
              </div>

              {/* DESKTOP */}
              <div className="hidden overflow-x-auto rounded-lg border border-slate-200 md:block">
                <table className="w-full min-w-[1100px] text-sm">
                  <thead>
                    <tr className="bg-emerald-50 text-emerald-900">
                      <th className="w-12 border-b border-slate-200 px-3 py-3 text-center">STT</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-left">
                        {nhomDanhGia === "thuc_hien" ? "Cán bộ thực hiện" : "Thường trực phụ trách"}
                      </th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Tổng NV</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Vượt tiến độ</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Đúng hạn</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Quá hạn</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Chưa HT</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Điểm</th>
                      <th className="border-b border-slate-200 px-3 py-3 text-center">Đánh giá</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredData.map((cb, index) => {
                      const isExpanded = expandedCanBo === cb.can_bo_tham_muu;

                      return (
                        <Fragment key={`can-bo-${cb.can_bo_tham_muu}`}>
                          <tr
                            onClick={() => toggleCanBo(cb.can_bo_tham_muu)}
                            aria-expanded={isExpanded}
                            className={`cursor-pointer transition ${
                              isExpanded ? "bg-emerald-100" : "hover:bg-emerald-50/70"
                            }`}
                          >
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-bold text-emerald-700">
                              {index + 1}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 font-medium text-slate-800">
                              <span className="flex items-center gap-2">
                                {cb.can_bo_tham_muu}
                                {isExpanded
                                  ? <ChevronUp size={16} className="text-emerald-700" />
                                  : <ChevronDown size={16} className="text-slate-400" />}
                              </span>
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-semibold">
                              {cb.tong}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-bold text-teal-700">
                              {cb.vuotTienDo}
                              <div className="text-[11px] font-normal">
                                {cb.tyLeVuot}%
                              </div>
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-semibold text-emerald-700">
                              {cb.dungHan}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-semibold text-amber-700">
                              {cb.quaHan}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-semibold text-rose-700">
                              {cb.chuaHT}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center font-bold text-emerald-800">
                              {cb.diem}
                            </td>
                            <td className="border-b border-slate-100 px-3 py-3 text-center">
                              <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${getColor(cb.xepLoai)}`}>
                                {cb.xepLoai}
                              </span>
                            </td>
                          </tr>

                          {isExpanded && (
                            <tr>
                              <td
                                colSpan={9}
                                className="border-b border-emerald-200 bg-emerald-50/50 px-4 py-3"
                              >
                                {renderTaskDetails(cb.can_bo_tham_muu)}
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>

                  <tfoot>
                    <tr className="bg-slate-50 font-bold text-slate-800">
                      <td colSpan={2} className="border-t border-slate-200 px-3 py-3 text-right">
                        Tổng cộng
                      </td>
                      <td className="border-t border-slate-200 px-3 py-3 text-center">
                        {totals.tong}
                      </td>
                      <td className="border-t border-slate-200 px-3 py-3 text-center text-teal-700">
                        {totals.vuotTienDo}
                        <div className="text-[11px] font-normal">{tongTyLeVuot}%</div>
                      </td>
                      <td className="border-t border-slate-200 px-3 py-3 text-center text-emerald-700">
                        {totals.dungHan}
                      </td>
                      <td className="border-t border-slate-200 px-3 py-3 text-center text-amber-700">
                        {totals.quaHan}
                      </td>
                      <td className="border-t border-slate-200 px-3 py-3 text-center text-rose-700">
                        {totals.chuaHT}
                      </td>
                      <td colSpan={2} className="border-t border-slate-200 px-3 py-3 text-center">
                        {tongDiem}/100
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}

          {/* GIẢI THÍCH CÁCH TÍNH */}
          <div className="mt-5 rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 text-xs text-slate-600 sm:p-4">
            <div className="mb-2 flex items-center gap-2 font-bold text-emerald-900">
              <Award size={16} className="text-emerald-700" />
              NGUYÊN TẮC TÍNH ĐIỂM VÀ XẾP LOẠI
            </div>

            <ul className="space-y-1.5">
              <li>
                • Hoàn thành vượt tiến độ (ngày hoàn thành trước hạn): 1 điểm.
              </li>
              <li>
                • Hoàn thành đúng hạn: 1 điểm.
              </li>
              <li>
                • Hoàn thành quá hạn: 0,5 điểm.
              </li>
              <li>
                • Chưa hoàn thành: 0 điểm.
              </li>
              <li>
                • Điểm đánh giá = (số nhiệm vụ vượt tiến độ + số nhiệm vụ đúng hạn + 0,5 × số nhiệm vụ quá hạn) / tổng nhiệm vụ × 100.
              </li>
              <li>
                • Tỷ lệ vượt tiến độ = số nhiệm vụ vượt tiến độ / tổng số nhiệm vụ được giao × 100.
              </li>
              <li className="font-semibold text-emerald-900">
                • HTXSNV: hoàn thành 100% nhiệm vụ, điểm từ 90 trở lên và có ít nhất 30% tổng số nhiệm vụ hoàn thành vượt tiến độ.
              </li>
              <li>
                • Nếu không đạt điều kiện HTXSNV, xếp loại theo điểm: từ 75 đến dưới 90 là HTTNV; từ 50 đến dưới 75 là HTNV; dưới 50 hoặc còn nhiệm vụ chưa hoàn thành là Không HTNV.
              </li>
            </ul>

            <p className="mt-2 border-t border-emerald-100 pt-2 text-slate-500">
              Lưu ý: Nhiệm vụ chỉ được xác định vượt tiến độ khi có đủ ngày hoàn thành và hạn hoàn thành, đồng thời ngày hoàn thành thực tế sớm hơn hạn hoàn thành. Kết quả này là tổng hợp tiến độ nhiệm vụ, chưa thay thế việc đánh giá toàn diện theo tiêu chí riêng của từng nhóm.
            </p>
          </div>
        </div>
      </main>

      <footer className="border-t border-emerald-100 bg-white py-3 text-center text-xs text-slate-500">
        © {namThongKe} Tỉnh đoàn Lâm Đồng
      </footer>
    </div>
  );
}
