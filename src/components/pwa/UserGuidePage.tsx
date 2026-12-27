import React from 'react';
import {
  BookOpen,
  Download,
  HardDrive,
  Laptop,
  Monitor,
  MousePointerClick,
  RefreshCw,
  ShieldAlert,
  WifiOff,
} from 'lucide-react';
import { NavSectionId } from '../../types/physics';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import { PWAInstallButton } from './PWAInstallButton';

interface UserGuidePageProps {
  onNavigate: (sec: NavSectionId) => void;
}

const OFFLINE_GUIDE_STEPS = [
  {
    step: 1,
    title: 'Mở ứng dụng bằng trình duyệt tương thích (Windows hoặc macOS)',
    detail:
      'Mở địa chỉ https://vat-ly-smart.vercel.app/ bằng Google Chrome hoặc Microsoft Edge trên Windows/macOS, hoặc bằng Safari trên macOS Sonoma 14 trở lên. Không cần tải file .exe hay .dmg.',
  },
  {
    step: 2,
    title: 'Nhấn nút "Cài đặt ứng dụng" (hoặc File → Add to Dock trên Safari)',
    detail:
      'Trên Chrome/Edge, nhấn nút "Cài đặt ứng dụng" ở thanh tiêu đề hoặc thẻ cài đặt phía trên. Trên Safari macOS Sonoma 14+, chọn thanh menu File → Add to Dock (Tệp → Thêm vào Dock).',
  },
  {
    step: 3,
    title: 'Xác nhận cài đặt theo hộp thoại gốc của trình duyệt',
    detail:
      'Kiểm tra tên ứng dụng PHYSICS LAB SMART 2026 và bấm "Cài đặt" (Install) trên Chrome/Edge hoặc "Thêm" (Add) trên Safari. Ứng dụng không giả lập hộp thoại cài đặt của Safari.',
  },
  {
    step: 4,
    title: 'Tạo lối tắt theo hệ điều hành đang sử dụng',
    detail:
      'Trên Windows: tạo lối tắt Desktop hoặc Ghim vào Taskbar/Start Menu. Trên macOS: ứng dụng xuất hiện trên Dock và/hoặc Launchpad; có thể tạo Alias (⌘ + L) từ ~/Applications ra Desktop nếu cần.',
  },
  {
    step: 5,
    title: 'Mở ứng dụng ở cửa sổ độc lập (standalone)',
    detail:
      'Khởi chạy PHYSICS LAB SMART 2026 từ biểu tượng Desktop/Start Menu (Windows) hoặc Dock/Launchpad (macOS) để học tập gọn gàng, không vướng thanh địa chỉ trình duyệt.',
  },
  {
    step: 6,
    title: 'Truy cập "Quản lý dữ liệu ngoại tuyến"',
    detail:
      'Ở thanh menu bên trái, chọn mục "Quản lý dữ liệu ngoại tuyến" để xem dung lượng bộ nhớ khả dụng và danh sách các gói học liệu công khai có thể tải về máy.',
  },
  {
    step: 7,
    title: 'Tải bài học hoặc phòng Lab cần sử dụng',
    detail:
      'Chọn tải riêng theo nhu cầu (Vật lý 10, Vật lý 11, Vật lý 12, Bộ mô phỏng 3D WebGL hoặc Thư viện công thức công khai) để tiết kiệm dung lượng thiết bị.',
  },
  {
    step: 8,
    title: 'Kiểm tra trạng thái đã tải hợp lệ',
    detail:
      'Chờ thanh tiến độ đạt 100% và xác nhận thẻ hiển thị nhãn xanh "Đã tải đầy đủ". Nếu còn thiếu tài nguyên hoặc bộ nhớ không đủ, hệ thống sẽ báo lỗi rõ ràng để tải lại.',
  },
  {
    step: 9,
    title: 'Ngắt Internet để thử sử dụng ngoại tuyến',
    detail:
      'Tắt Wi-Fi hoặc rút cáp mạng, mở lại ứng dụng và vào các gói Phòng Lab 2D, Mô phỏng 3D hoặc Thư viện công thức đã tải. Bạn có thể thay đổi thông số, quan sát đồ thị và lưu bài thực hành cục bộ.',
  },
  {
    step: 10,
    title: 'Kết nối Internet trở lại',
    detail:
      'Khi máy tính có mạng trở lại, biểu tượng kết nối trên thanh tiêu đề sẽ xác minh máy chủ (/api/health) và chuyển sang trạng thái "Trực tuyến", đồng thời báo số bản ghi chờ đồng bộ (nếu có).',
  },
  {
    step: 11,
    title: 'Đồng bộ dữ liệu thực hành khi có tài khoản hợp lệ',
    detail:
      'Đăng nhập bằng tài khoản Giáo viên hoặc Học sinh hợp lệ, vào "Quản lý dữ liệu ngoại tuyến" và nhấn "Đồng bộ lên tài khoản". Hệ thống chống gửi trùng và không tự động nộp bài kiểm tra/thi đã hết hạn.',
  },
  {
    step: 12,
    title: 'Cập nhật phiên bản mới an toàn',
    detail:
      'Khi ứng dụng có phiên bản mới trên Vercel/GitHub, thanh thông báo cập nhật gọn sẽ xuất hiện ở góc dưới. Bạn chủ động chọn "Cập nhật ngay" sau khi làm xong; bài thực hành trong IndexedDB vẫn được giữ nguyên.',
  },
];

export const UserGuidePage: React.FC<UserGuidePageProps> = ({ onNavigate }) => {
  const { environmentLabel, isMacOS, isWindows } = usePWAInstall();

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-2">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-sky-700">
          <BookOpen className="w-4 h-4" />
          Tài liệu hướng dẫn thực hành nhanh
        </div>
        <h1 className="pls-page-title text-slate-900">
          Hướng dẫn sử dụng PHYSICS LAB SMART 2026
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          Hướng dẫn giáo viên và học sinh khai thác Phòng thí nghiệm Vật lý ảo 2D/3D, hệ thống quản lý lớp học – kiểm tra trực tuyến, cũng như cài đặt ứng dụng PWA trên cả <strong>Windows</strong> và <strong>macOS</strong> (không cần tải file <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.exe</code> hay <code className="text-xs bg-slate-100 px-1 py-0.5 rounded">.dmg</code>) để sử dụng ngoại tuyến với các tài nguyên đã tải.
        </p>
        <div className="text-xs text-slate-500 pt-1">
          Môi trường đang truy cập được nhận diện tự động: <strong className="text-slate-800">{environmentLabel}</strong>
        </div>
      </div>

      {/* Embedded Install CTA Card */}
      <PWAInstallButton variant="card" />

      {/* Two Dedicated Sections: Windows & macOS */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Section A: Cài đặt trên Windows */}
        <section
          className={`bg-white rounded-2xl p-6 space-y-4 border ${
            isWindows ? 'border-sky-300 ring-1 ring-sky-100' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
                <Monitor className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  HỆ ĐIỀU HÀNH WINDOWS
                </div>
                <h2 className="text-base font-bold text-slate-900">Cài đặt trên Windows</h2>
              </div>
            </div>
            {isWindows && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 whitespace-nowrap">
                Thiết bị hiện tại
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Hỗ trợ trực tiếp qua trình duyệt <strong>Google Chrome</strong> và <strong>Microsoft Edge</strong> trên Windows 10/11. Không cần tải hay chạy tệp cài đặt <strong>.exe</strong>.
          </p>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <h3 className="text-xs font-bold text-slate-900">
                1. Với Microsoft Edge (Windows)
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                <li>Truy cập <strong>https://vat-ly-smart.vercel.app/</strong> bằng Microsoft Edge.</li>
                <li>Nhấn nút <strong>“Cài đặt ứng dụng”</strong> ở thanh tiêu đề trên cùng (khi Edge sẵn sàng lời nhắc PWA), hoặc nhấn biểu tượng màn hình có dấu cộng ở cuối thanh địa chỉ.</li>
                <li>Hoặc mở menu <strong>(…) → Ứng dụng (Apps) → Cài đặt trang này dưới dạng ứng dụng</strong>.</li>
                <li>Nhấn <strong>Cài đặt (Install)</strong> và đánh dấu chọn <em>Tạo lối tắt trên Desktop</em> hoặc <em>Ghim vào thanh tác vụ (Taskbar)</em> nếu muốn mở nhanh mỗi ngày.</li>
              </ol>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <h3 className="text-xs font-bold text-slate-900">
                2. Với Google Chrome (Windows)
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                <li>Truy cập <strong>https://vat-ly-smart.vercel.app/</strong> bằng Google Chrome phiên bản mới.</li>
                <li>Nhấn nút <strong>“Cài đặt ứng dụng”</strong> ở thanh tiêu đề hoặc biểu tượng Cài đặt (màn hình có mũi tên tải xuống) trên thanh địa chỉ.</li>
                <li>Hoặc vào menu <strong>(⋮) → Lưu và chia sẻ (Cast, save, and share) → Cài đặt trang thành ứng dụng</strong>.</li>
                <li>Nhấn <strong>Cài đặt</strong> để khởi chạy cửa sổ độc lập và mở lại từ biểu tượng Desktop hoặc Start Menu.</li>
              </ol>
            </div>
          </div>

          <div className="text-[11px] text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 leading-relaxed">
            <strong>Lưu ý Windows:</strong> Sau khi cài xong, mở mục <strong>Quản lý dữ liệu ngoại tuyến</strong> để tải trước gói lớp học (Vật lý 10/11/12) và 3D WebGL trước khi ngắt mạng.
          </div>
        </section>

        {/* Section B: Cài đặt trên macOS */}
        <section
          className={`bg-white rounded-2xl p-6 space-y-4 border ${
            isMacOS ? 'border-indigo-300 ring-1 ring-indigo-100' : 'border-slate-200'
          }`}
        >
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
                <Laptop className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700">
                  HỆ ĐIỀU HÀNH macOS
                </div>
                <h2 className="text-base font-bold text-slate-900">Cài đặt trên macOS</h2>
              </div>
            </div>
            {isMacOS && (
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 whitespace-nowrap">
                Thiết bị hiện tại
              </span>
            )}
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Hỗ trợ <strong>Google Chrome</strong>, <strong>Microsoft Edge</strong> và <strong>Safari (macOS Sonoma 14 trở lên)</strong>. Không yêu cầu tải tệp cài đặt <strong>.dmg</strong>.
          </p>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <h3 className="text-xs font-bold text-slate-900">
                1. Với Safari trên macOS Sonoma 14 trở lên (Safari 17+)
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                <li>Mở <strong>https://vat-ly-smart.vercel.app/</strong> bằng trình duyệt Safari.</li>
                <li>Trên thanh menu trên cùng của macOS, chọn <strong>File → Add to Dock</strong> (<em>Tệp → Thêm vào Dock</em>), hoặc nhấn nút <strong>Chia sẻ (Share) → Add to Dock</strong>.</li>
                <li>Kiểm tra tên <strong>PHYSICS LAB SMART 2026</strong> và nhấn <strong>Add (Thêm)</strong>.</li>
                <li>Mở ứng dụng trực tiếp từ <strong>Dock</strong> hoặc <strong>Launchpad</strong> ở cửa sổ độc lập.</li>
              </ol>
              <p className="text-[11px] text-slate-500 pt-0.5">
                Safari không hỗ trợ lời nhắc cài đặt tự động như Chrome/Edge nên luôn cài đặt qua menu <em>File → Add to Dock</em> gốc của macOS.
              </p>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
              <h3 className="text-xs font-bold text-slate-900">
                2. Với Google Chrome hoặc Microsoft Edge trên macOS
              </h3>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
                <li>Mở <strong>https://vat-ly-smart.vercel.app/</strong> bằng Google Chrome hoặc Microsoft Edge.</li>
                <li>Nhấn nút <strong>“Cài đặt ứng dụng”</strong> ở thanh tiêu đề (dùng lời nhắc PWA gốc khi trình duyệt hỗ trợ) hoặc nhấn biểu tượng Cài đặt trên thanh địa chỉ.</li>
                <li>Xác nhận <strong>Install (Cài đặt)</strong>. Ứng dụng xuất hiện trong <strong>Launchpad</strong> và thư mục <code>~/Applications/Chrome Apps</code> (hoặc <code>Edge Apps</code>).</li>
                <li>Để giữ trên Dock: mở ứng dụng, nhấp chuột phải (hoặc chạm hai ngón) vào biểu tượng trên Dock → <strong>Options → Keep in Dock</strong>.</li>
              </ol>
            </div>

            <div className="p-3.5 rounded-xl bg-indigo-50/60 border border-indigo-200 space-y-1.5">
              <h3 className="text-xs font-bold text-indigo-950">
                3. Mở từ Dock / Launchpad &amp; Cách tạo lối tắt ngoài Desktop (nếu cần)
              </h3>
              <ul className="list-disc list-inside space-y-1 text-xs text-indigo-950/90 leading-relaxed">
                <li>Mặc định trên macOS, ứng dụng web được mở nhanh từ <strong>Dock</strong>, <strong>Launchpad</strong> hoặc tìm bằng <strong>Spotlight (⌘ + Space)</strong>.</li>
                <li>Nếu muốn đặt lối tắt ngoài màn hình <strong>Desktop</strong>: mở <strong>Finder</strong> → vào <code>~/Applications</code> (hoặc <code>Chrome Apps</code> / <code>Edge Apps</code>) → chọn <strong>PHYSICS LAB SMART 2026</strong> → nhấn chuột phải chọn <strong>Make Alias (Tạo biệt hiệu)</strong> hoặc phím <strong>⌘ + L</strong> → kéo tệp Alias đó ra <strong>Desktop</strong>.</li>
              </ul>
            </div>
          </div>

          <div className="text-[11px] text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5 leading-relaxed space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-slate-800">
              <MousePointerClick className="w-3.5 h-3.5 text-indigo-600" />
              Điều khiển 2D/3D với chuột &amp; bàn di chuột (Trackpad) macOS
            </div>
            <p>
              Trong không gian 3D WebGL: kéo chuột trái hoặc kéo trên Trackpad để xoay mô hình; cuộn con lăn chuột hoặc vuốt hai ngón lên/xuống trên Trackpad để thu phóng; giữ chuột phải hoặc nhấn giữ <strong>Shift + kéo</strong> để dịch chuyển góc nhìn.
            </p>
          </div>
        </section>
      </div>

      {/* Main Dedicated 12-Step Chapter */}
      <section className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
              CHƯƠNG CHUYÊN ĐỀ PWA &amp; NGOẠI TUYẾN
            </div>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              Cài đặt ứng dụng và sử dụng không cần Internet (12 bước)
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('offline-manager')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold whitespace-nowrap"
          >
            <HardDrive className="w-4 h-4" />
            Mở Quản lý dữ liệu ngoại tuyến
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {OFFLINE_GUIDE_STEPS.map((item) => (
            <div
              key={item.step}
              className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
            >
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-lg bg-sky-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
                  {item.step}
                </span>
                <h3 className="text-sm font-bold text-slate-900">{item.title}</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed pl-8">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Tips Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <ShieldAlert className="w-4 h-4 text-sky-600" /> Phạm vi dùng ngoại tuyến
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Chỉ các gói học liệu và mô phỏng 2D/3D đã tải đầy đủ, lưu trữ hợp lệ trong Quản lý dữ liệu ngoại tuyến mới dùng được khi mất mạng. Đăng nhập Google, đồng bộ Firebase và kiểm tra trực tuyến bắt buộc có Internet.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <WifiOff className="w-4 h-4 text-amber-600" /> Bảo vệ dữ liệu lưu cục bộ
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Bài thực hành ngoại tuyến được lưu trong IndexedDB. Không xóa "Dữ liệu trang web / Website Data" trên Chrome, Edge hay Safari khi còn bản ghi chưa đồng bộ; trên Safari nên mở ứng dụng và đồng bộ định kỳ khi có mạng.
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <RefreshCw className="w-4 h-4 text-emerald-600" /> Kiểm tra &amp; cập nhật mới
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            Khi ứng dụng có bản phát hành mới trên Vercel, hãy nhấn cập nhật ở thanh thông báo gọn rồi kiểm tra mục Quản lý dữ liệu ngoại tuyến để làm mới các gói đã tải nếu có nhãn phiên bản mới.
          </p>
        </div>
      </section>

      {/* Phân tách rõ Hướng dẫn Dành cho Giáo viên & Dành cho Học sinh */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Dành cho Giáo viên</h2>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700 leading-relaxed">
            <li><strong>Tìm mô phỏng &amp; trình chiếu:</strong> Dùng thanh tìm kiếm nhanh trên cùng, lọc theo lớp 10–11–12 và bật chế độ toàn màn hình khi chiếu máy chiếu 16:9.</li>
            <li><strong>Thực hành &amp; phân tích thực nghiệm:</strong> Dùng <em>Thí nghiệm ảo 2D/3D</em>, <em>Dao động kí &amp; Âm</em>, <em>Cảm biến điện thoại</em> và <em>Phân tích video</em>.</li>
            <li><strong>Giảng dạy tương tác:</strong> Mở <em>Bảng giảng dạy</em> (có MathLive), <em>Trò chơi Vật lý</em> (5 chế độ từ ngân hàng câu hỏi) và <em>Thẻ ABCD xoay</em> (in khổ A4).</li>
            <li><strong>Khảo thí &amp; Trộn đề 2025:</strong> Thiết lập ma trận, bảng đặc tả, trộn nhiều mã đề Fisher–Yates theo seed, xuất DOCX/PDF/XLSX/ZIP.</li>
            <li><strong>Xuất học liệu SCORM 1.2:</strong> Ở mỗi bài học trong Vật lý 10–11–12, nhấn <em>Xuất SCORM 1.2</em> để đóng gói ZIP tích hợp Moodle/Canvas.</li>
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
          <h2 className="text-base font-bold text-slate-900">Dành cho Học sinh</h2>
          <ul className="list-disc list-inside space-y-1.5 text-xs text-slate-700 leading-relaxed">
            <li><strong>Tự học không cần chờ tài khoản:</strong> Khám phá ngay bài học Vật lý 10–11–12, Phòng Lab 2D/3D, Bộ giải từng bước và Đổi đơn vị SI.</li>
            <li><strong>Thao tác mô phỏng:</strong> Kéo thanh trượt, khóa biến, nhấn <em>Ghi số liệu</em>, đọc đồ thị thời gian thực và xuất CSV.</li>
            <li><strong>Tham gia lớp &amp; nộp bài:</strong> Đăng nhập ở góc trên để nhận bài tập, làm bài kiểm tra trực tuyến và gửi báo cáo thực hành.</li>
            <li><strong>Học ngoại tuyến:</strong> Tải sẵn các gói trong <em>Quản lý dữ liệu ngoại tuyến</em> để mở lại bài học và lưu tiến trình vào IndexedDB ngay cả khi mất mạng.</li>
          </ul>
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => onNavigate('lab-hub')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold"
        >
          <Download className="w-4 h-4" /> Bắt đầu thực hành Phòng Lab 2D
        </button>
        <button
          type="button"
          onClick={() => onNavigate('space-3d')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-semibold"
        >
          Mở Không gian Mô phỏng 3D
        </button>
        <button
          type="button"
          onClick={() => onNavigate('physics-benchmark')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold"
        >
          Kiểm chứng 10 bài toán chuẩn Vật lý
        </button>
      </div>
    </div>
  );
};
