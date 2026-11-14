import React, { useState } from 'react';
import {
  Activity,
  Atom,
  BarChart2,
  BookOpen,
  Box,
  Calculator,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  ClipboardList,
  Compass,
  Eye,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  GraduationCap,
  Home,
  Pen,
  PenTool,
  ShieldCheck,
  Shuffle,
  Sigma,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { NavSectionId, UserRole } from '../../types/physics';

interface SidebarProps {
  activeSection: NavSectionId;
  role: UserRole;
  onNavigate: (id: NavSectionId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavGroup {
  id: string;
  label: string;
  roles: UserRole[];
  items: {
    id: NavSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    roles: UserRole[];
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'discover',
    label: 'KHÁM PHÁ',
    roles: ['teacher', 'student', 'parent'],
    items: [
      { id: 'home', label: 'Trang chủ', icon: Home, roles: ['teacher', 'student', 'parent'] },
      { id: 'grade-10', label: 'Vật lý 10', icon: GraduationCap, roles: ['teacher', 'student'] },
      { id: 'grade-11', label: 'Vật lý 11', icon: GraduationCap, roles: ['teacher', 'student'] },
      { id: 'grade-12', label: 'Vật lý 12', icon: GraduationCap, roles: ['teacher', 'student'] },
    ],
  },
  {
    id: 'labs',
    label: 'PHÒNG LAB',
    roles: ['teacher', 'student'],
    items: [
      { id: 'lab-hub', label: 'Thí nghiệm ảo', icon: FlaskConical, roles: ['teacher', 'student'] },
      { id: 'space-3d', label: 'Mô phỏng 3D', icon: Box, roles: ['teacher', 'student'] },
      { id: 'circuit-studio', label: 'Mạch điện', icon: Activity, roles: ['teacher', 'student'] },
      { id: 'electric-field', label: 'Điện trường', icon: Zap, roles: ['teacher', 'student'] },
      { id: 'optical-bench', label: 'Quang học', icon: Eye, roles: ['teacher', 'student'] },
      { id: 'measurement-lab', label: 'Đo số liệu', icon: BarChart2, roles: ['teacher', 'student'] },
    ],
  },
  {
    id: 'learning',
    label: 'HỌC TẬP',
    roles: ['teacher', 'student'],
    items: [
      { id: 'encyclopedia', label: 'Bách khoa Vật lý', icon: BookOpen, roles: ['teacher', 'student'] },
      { id: 'formulas', label: 'Công thức', icon: Sigma, roles: ['teacher', 'student'] },
      { id: 'solver', label: 'Bộ giải', icon: Calculator, roles: ['teacher', 'student'] },
      { id: 'unit-converter', label: 'Đổi đơn vị', icon: Compass, roles: ['teacher', 'student'] },
      { id: 'practice', label: 'Luyện tập', icon: ClipboardCheck, roles: ['teacher', 'student'] },
    ],
  },
  {
    id: 'materials',
    label: 'THIẾT KẾ HỌC LIỆU',
    roles: ['teacher'],
    items: [
      { id: 'drawing-studio', label: 'Vẽ hình', icon: PenTool, roles: ['teacher'] },
      { id: 'formula-editor', label: 'Soạn công thức', icon: Sigma, roles: ['teacher'] },
      { id: 'whiteboard', label: 'Bảng giảng dạy', icon: Pen, roles: ['teacher'] },
      { id: 'worksheets', label: 'Phiếu học tập', icon: FileText, roles: ['teacher'] },
      { id: 'lab-sheets', label: 'Phiếu thực hành', icon: ClipboardList, roles: ['teacher'] },
    ],
  },
  {
    id: 'assessment',
    label: 'KIỂM TRA VÀ ĐÁNH GIÁ',
    roles: ['teacher', 'student', 'parent'],
    items: [
      { id: 'question-bank', label: 'Ngân hàng câu hỏi', icon: BookOpen, roles: ['teacher'] },
      { id: 'exam-matrix', label: 'Ma trận đề', icon: FileSpreadsheet, roles: ['teacher'] },
      { id: 'exam-specs', label: 'Bảng đặc tả', icon: FileText, roles: ['teacher'] },
      { id: 'exam-builder', label: 'Soạn đề', icon: PenTool, roles: ['teacher'] },
      { id: 'exam-repo', label: 'Kho đề', icon: ClipboardList, roles: ['teacher', 'student'] },
      { id: 'exam-shuffle', label: 'Trộn đề', icon: Shuffle, roles: ['teacher'] },
      { id: 'answer-sheet', label: 'Phiếu trả lời', icon: ClipboardCheck, roles: ['teacher', 'student'] },
      { id: 'results', label: 'Kết quả', icon: BarChart2, roles: ['teacher', 'student', 'parent'] },
    ],
  },
  {
    id: 'management',
    label: 'QUẢN LÝ',
    roles: ['teacher', 'student', 'parent'],
    items: [
      { id: 'classes', label: 'Lớp học', icon: Users, roles: ['teacher'] },
      { id: 'students', label: 'Học sinh', icon: Users, roles: ['teacher'] },
      { id: 'assignments', label: 'Giao nhiệm vụ', icon: ClipboardList, roles: ['teacher', 'student'] },
      { id: 'reports', label: 'Báo cáo', icon: BarChart2, roles: ['teacher'] },
      { id: 'account', label: 'Tài khoản', icon: ShieldCheck, roles: ['teacher', 'student', 'parent'] },
    ],
  },
];

export const Sidebar: React.FC<SidebarProps> = ({
  activeSection,
  role,
  onNavigate,
  mobileOpen,
  onCloseMobile,
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  const visibleGroups = NAV_GROUPS.filter((g) => g.roles.includes(role));

  const content = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-68 select-none">
      {/* App Identity */}
      <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between">
        <button
          onClick={() => {
            onNavigate('home');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-sky-600 to-indigo-600 flex items-center justify-center text-white shrink-0">
            <Atom className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-extrabold tracking-tight text-slate-900 leading-tight">
              PHYSICS LAB SMART
            </div>
            <div className="text-xs font-semibold text-sky-700">2026 · GDPT 2018</div>
          </div>
        </button>
        <button onClick={onCloseMobile} className="lg:hidden min-h-[44px] min-w-[44px] p-2 text-slate-600 hover:text-slate-900 flex items-center justify-center">
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Groups */}
      <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-3">
        {visibleGroups.map((group) => {
          const items = group.items.filter((it) => it.roles.includes(role));
          if (items.length === 0) return null;
          const isCollapsed = !!collapsed[group.id];
          return (
            <div key={group.id}>
              <button
                onClick={() => setCollapsed((p) => ({ ...p, [group.id]: !p[group.id] }))}
                className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs font-bold tracking-wider text-slate-500 hover:text-slate-800 uppercase"
              >
                <span>{group.label}</span>
                {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {!isCollapsed && (
                <div className="mt-1 space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeSection === item.id;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          onNavigate(item.id);
                          onCloseMobile();
                        }}
                        className={`w-full min-h-[44px] flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                          active
                            ? 'bg-sky-50 text-sky-800 font-semibold border border-sky-200'
                            : 'text-slate-700 hover:bg-slate-50 hover:text-slate-950'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-sky-600' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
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
      <aside className="hidden lg:block shrink-0 print:hidden">{content}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex print:hidden">
          <div className="fixed inset-0 bg-slate-900/40" onClick={onCloseMobile} />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
};
