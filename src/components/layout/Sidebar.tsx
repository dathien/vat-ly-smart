import React, { useState } from 'react';
import {
  Activity,
  Atom,
  BarChart2,
  Bell,
  BookOpen,
  Box,
  Calculator,
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Eye,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  Gamepad2,
  GraduationCap,
  HardDrive,
  HelpCircle,
  Home,
  LayoutDashboard,
  Pen,
  PenTool,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Shuffle,
  Sigma,
  Smartphone,
  Users,
  Video,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import { LmsRole } from '../../types/lms';
import { NavSectionId } from '../../types/physics';

interface SidebarProps {
  activeSection: NavSectionId;
  role: LmsRole | 'visitor';
  unreadNotificationCount?: number;
  pendingSyncCount?: number;
  onNavigate: (id: NavSectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

type VisibleRole = 'teacher' | 'student' | 'visitor';

interface NavGroup {
  id: string;
  label: string;
  roles: VisibleRole[];
  items: {
    id: NavSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: VisibleRole[];
    badge?: number;
  }[];
}

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  role,
  unreadNotificationCount = 0,
  pendingSyncCount = 0,
  onNavigate,
  mobileOpen,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({
    materials: false,
    assessment: false,
  });

  const normalizedRole: VisibleRole =
    role === 'admin' || role === 'teacher'
      ? 'teacher'
      : role === 'student'
      ? 'student'
      : 'visitor';

  const navGroups: NavGroup[] = [
    {
      id: 'discover',
      label: 'KHÁM PHÁ & CHƯƠNG TRÌNH',
      roles: ['teacher', 'student', 'visitor'],
      items: [
        { id: 'home', label: 'Trang chủ', icon: Home, roles: ['teacher', 'student', 'visitor'] },
        { id: 'grade-10', label: 'Vật lý 10', icon: GraduationCap, roles: ['teacher', 'student', 'visitor'] },
        { id: 'grade-11', label: 'Vật lý 11', icon: GraduationCap, roles: ['teacher', 'student', 'visitor'] },
        { id: 'grade-12', label: 'Vật lý 12', icon: GraduationCap, roles: ['teacher', 'student', 'visitor'] },
      ],
    },
    {
      id: 'labs',
      label: 'PHÒNG LAB 2D & 3D',
      roles: ['teacher', 'student', 'visitor'],
      items: [
        { id: 'lab-hub', label: 'Thí nghiệm ảo 2D', icon: FlaskConical, roles: ['teacher', 'student', 'visitor'] },
        { id: 'space-3d', label: 'Mô phỏng 3D WebGL', icon: Box, roles: ['teacher', 'student', 'visitor'] },
        { id: 'circuit-studio', label: 'Mạch điện', icon: Activity, roles: ['teacher', 'student', 'visitor'] },
        { id: 'electric-field', label: 'Điện trường', icon: Zap, roles: ['teacher', 'student', 'visitor'] },
        { id: 'optical-bench', label: 'Quang học', icon: Eye, roles: ['teacher', 'student', 'visitor'] },
        { id: 'power-grid', label: 'Nhà máy phát điện', icon: Zap, roles: ['teacher', 'student', 'visitor'] },
        { id: 'measurement-lab', label: 'Đo số liệu', icon: BarChart2, roles: ['teacher', 'student', 'visitor'] },
        { id: 'oscilloscope', label: 'Dao động kí & Âm', icon: Waves, roles: ['teacher', 'student', 'visitor'] },
        { id: 'sensor-lab', label: 'Cảm biến điện thoại', icon: Smartphone, roles: ['teacher', 'student', 'visitor'] },
        { id: 'video-tracker', label: 'Phân tích video', icon: Video, roles: ['teacher', 'student', 'visitor'] },
      ],
    },
    {
      id: 'interactive-teaching',
      label: 'GIẢNG DẠY TƯƠNG TÁC',
      roles: ['teacher', 'student', 'visitor'],
      items: [
        { id: 'physics-games', label: 'Trò chơi Vật lý', icon: Gamepad2, roles: ['teacher', 'student', 'visitor'] },
        { id: 'abcd-cards', label: 'Thẻ ABCD xoay', icon: QrCode, roles: ['teacher', 'student', 'visitor'] },
        { id: 'physics-benchmark', label: 'Kiểm chứng chuẩn SI', icon: ShieldCheck, roles: ['teacher', 'student', 'visitor'] },
      ],
    },
    {
      id: 'learning',
      label: 'HỌC TẬP & TRA CỨU',
      roles: ['teacher', 'student', 'visitor'],
      items: [
        { id: 'encyclopedia', label: 'Bách khoa Vật lý', icon: BookOpen, roles: ['teacher', 'student', 'visitor'] },
        { id: 'formulas', label: 'Công thức', icon: Sigma, roles: ['teacher', 'student', 'visitor'] },
        { id: 'solver', label: 'Bộ giải từng bước', icon: Calculator, roles: ['teacher', 'student', 'visitor'] },
        { id: 'unit-converter', label: 'Đổi đơn vị SI', icon: Compass, roles: ['teacher', 'student', 'visitor'] },
        { id: 'practice', label: 'Luyện tập', icon: ClipboardCheck, roles: ['teacher', 'student', 'visitor'] },
      ],
    },
    {
      id: 'student-lms',
      label: 'GÓC HỌC SINH',
      roles: ['student'],
      items: [
        { id: 'student-overview', label: 'Tổng quan học tập', icon: LayoutDashboard, roles: ['student'] },
        { id: 'student-tasks', label: 'Bài tập & Kiểm tra', icon: ClipboardList, roles: ['student'] },
        { id: 'student-exam-room', label: 'Phòng thi trực tuyến', icon: ShieldAlert, roles: ['student'] },
        { id: 'student-lab-reports', label: 'Báo cáo thực hành', icon: FlaskConical, roles: ['student'] },
        { id: 'results', label: 'Kết quả & Lời giải', icon: BarChart2, roles: ['student'] },
        {
          id: 'student-notifications',
          label: 'Thông báo từ GV',
          icon: Bell,
          roles: ['student'],
          badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
        },
      ],
    },
    {
      id: 'teacher-lms',
      label: 'QUẢN LÝ LỚP & GIAO BÀI',
      roles: ['teacher'],
      items: [
        { id: 'teacher-overview', label: 'Tổng quan Giáo viên', icon: LayoutDashboard, roles: ['teacher'] },
        { id: 'classes', label: 'Lớp học & Mã lớp', icon: Users, roles: ['teacher'] },
        { id: 'students', label: 'Học sinh & Nhập Excel', icon: Users, roles: ['teacher'] },
        { id: 'assign-homework', label: 'Giao bài luyện tập', icon: ClipboardList, roles: ['teacher'] },
        { id: 'online-exam-admin', label: 'Tổ chức thi trực tuyến', icon: ShieldAlert, roles: ['teacher'] },
        { id: 'assign-lab', label: 'Giao thí nghiệm Lab', icon: FlaskConical, roles: ['teacher'] },
        { id: 'monitoring', label: 'Giám sát phòng thi', icon: Activity, roles: ['teacher'] },
        { id: 'grading', label: 'Chấm điểm & Rubric', icon: ClipboardCheck, roles: ['teacher'] },
        { id: 'reports', label: 'Thống kê & Báo cáo', icon: BarChart2, roles: ['teacher'] },
      ],
    },
    {
      id: 'materials',
      label: 'THIẾT KẾ HỌC LIỆU',
      roles: ['teacher'],
      items: [
        { id: 'drawing-studio', label: 'Vẽ hình Vật lý', icon: PenTool, roles: ['teacher'] },
        { id: 'formula-editor', label: 'Soạn công thức', icon: Sigma, roles: ['teacher'] },
        { id: 'whiteboard', label: 'Bảng giảng dạy', icon: Pen, roles: ['teacher'] },
        { id: 'worksheets', label: 'Phiếu học tập', icon: FileText, roles: ['teacher'] },
        { id: 'lab-sheets', label: 'Phiếu thực hành', icon: ClipboardList, roles: ['teacher'] },
      ],
    },
    {
      id: 'assessment',
      label: 'KHO ĐỀ & TRỘN ĐỀ 2025',
      roles: ['teacher'],
      items: [
        { id: 'question-bank', label: 'Ngân hàng câu hỏi', icon: BookOpen, roles: ['teacher'] },
        { id: 'exam-matrix', label: 'Ma trận đề', icon: FileSpreadsheet, roles: ['teacher'] },
        { id: 'exam-specs', label: 'Bảng đặc tả', icon: FileText, roles: ['teacher'] },
        { id: 'exam-builder', label: 'Soạn đề kiểm tra', icon: PenTool, roles: ['teacher'] },
        { id: 'exam-repo', label: 'Kho đề kiểm tra', icon: ClipboardList, roles: ['teacher'] },
        { id: 'exam-shuffle', label: 'Trộn nhiều mã đề', icon: Shuffle, roles: ['teacher'] },
        { id: 'answer-sheet', label: 'Phiếu trả lời', icon: ClipboardCheck, roles: ['teacher'] },
      ],
    },
    {
      id: 'offline-guide-group',
      label: 'PWA & HƯỚNG DẪN',
      roles: ['teacher', 'student', 'visitor'],
      items: [
        {
          id: 'offline-manager',
          label: 'Dữ liệu ngoại tuyến',
          icon: HardDrive,
          roles: ['teacher', 'student', 'visitor'],
          badge: pendingSyncCount > 0 ? pendingSyncCount : undefined,
        },
        {
          id: 'user-guide',
          label: 'Hướng dẫn sử dụng',
          icon: HelpCircle,
          roles: ['teacher', 'student', 'visitor'],
        },
      ],
    },
    {
      id: 'account-group',
      label: 'TÀI KHOẢN',
      roles: ['teacher', 'student', 'visitor'],
      items: [
        {
          id: 'account',
          label: normalizedRole === 'visitor' ? 'Đăng nhập / Đăng ký' : 'Tài khoản & Bảo mật',
          icon: ShieldCheck,
          roles: ['teacher', 'student', 'visitor'],
        },
      ],
    },
  ];

  const visibleGroups = navGroups.filter((g) => g.roles.includes(normalizedRole));

  const renderContent = (compact: boolean) => (
    <div
      className={`flex flex-col h-full bg-white border-r border-slate-200 select-none transition-[width] duration-200 ${
        compact ? 'w-14' : 'w-68'
      }`}
    >
      {/* App Identity */}
      <div className={`${compact ? 'px-2 py-3 justify-center' : 'px-4 py-4 justify-between'} border-b border-slate-200 flex items-center`}>
        {compact ? (
          <button
            onClick={() => onToggleCollapse?.()}
            title="Mở rộng menu chính"
            className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-indigo-600 flex items-center justify-center text-white shrink-0"
          >
            <PanelLeftOpen className="w-5 h-5" />
          </button>
        ) : (
          <>
            <button
              onClick={() => {
                onNavigate('home');
                onCloseMobile();
              }}
              className="flex items-center gap-2.5 text-left min-w-0"
            >
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-indigo-600 flex items-center justify-center text-white shrink-0">
                <Atom className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-extrabold tracking-tight text-slate-900 leading-tight truncate">
                  PHYSICS LAB SMART
                </div>
                <div className="text-xs font-semibold text-sky-700">2026 · GDPT 2018</div>
              </div>
            </button>
            {onToggleCollapse && (
              <button
                type="button"
                onClick={onToggleCollapse}
                title="Thu gọn menu chính"
                className="hidden lg:flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <PanelLeftClose className="w-4 h-4" />
              </button>
            )}
            <button
              onClick={onCloseMobile}
              className="lg:hidden min-h-[44px] min-w-[44px] p-2 text-slate-600 hover:text-slate-900 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </>
        )}
      </div>

      {/* Navigation Groups */}
      <nav className={`flex-1 overflow-y-auto ${compact ? 'px-1.5 py-2 space-y-2' : 'px-3 py-3 space-y-3'}`}>
        {visibleGroups.map((group) => {
          const items = group.items.filter((it) => it.roles.includes(normalizedRole));
          if (items.length === 0) return null;
          const groupCollapsed = !compact && !!collapsed[group.id];
          return (
            <div key={group.id} className={compact ? 'pb-1 border-b border-slate-100 last:border-b-0' : ''}>
              {!compact && (
                <button
                  onClick={() => setCollapsed((p) => ({ ...p, [group.id]: !p[group.id] }))}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 text-[11px] font-bold tracking-wider text-slate-500 hover:text-slate-800 uppercase"
                >
                  <span>{group.label}</span>
                  {groupCollapsed ? (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  )}
                </button>
              )}
              {!groupCollapsed && (
                <div className={compact ? 'space-y-1 flex flex-col items-center' : 'mt-1 space-y-1'}>
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        title={item.label}
                        onClick={() => {
                          onNavigate(item.id);
                          onCloseMobile();
                        }}
                        className={
                          compact
                            ? `relative w-10 h-10 flex items-center justify-center rounded-xl transition-colors ${
                                active
                                  ? 'bg-sky-50 text-sky-700 border border-sky-200'
                                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'
                              }`
                            : `w-full min-h-[40px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                                active
                                  ? 'bg-sky-50 text-sky-800 font-semibold border border-sky-200'
                                  : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                              }`
                        }
                      >
                        {compact ? (
                          <>
                            <Icon className="w-4 h-4 shrink-0" />
                            {item.badge !== undefined && (
                              <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center">
                                {item.badge}
                              </span>
                            )}
                          </>
                        ) : (
                          <>
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon
                                className={`w-4 h-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-500'}`}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            {item.badge !== undefined && (
                              <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold shrink-0">
                                {item.badge}
                              </span>
                            )}
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </nav>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 print:hidden">{renderContent(isCollapsed)}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{renderContent(false)}</div>
        </div>
      )}
    </>
  );
};
