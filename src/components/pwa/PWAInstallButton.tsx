import React, { useState } from 'react';
import { CheckCircle2, Download, Laptop, Monitor, X } from 'lucide-react';
import { BrowserInstallPlatform, usePWAInstall } from '../../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'card';
  onOpenGuide?: () => void;
}

interface ManualInstructionData {
  title: string;
  steps: string[];
  desktopShortcutTip?: string;
  note: string;
}

function getManualInstructions(
  platform: BrowserInstallPlatform,
  safariMajorVersion: number | null
): ManualInstructionData {
  switch (platform) {
    case 'windows-edge':
      return {
        title: 'Cài đặt ứng dụng trên Microsoft Edge (Windows)',
        steps: [
          'Nhấn biểu tượng Cài đặt ứng dụng (hình màn hình có dấu cộng) ở góc phải thanh địa chỉ Edge.',
          'Hoặc mở menu dấu ba chấm (…) → Ứng dụng (Apps) → Cài đặt trang này dưới dạng ứng dụng.',
          'Nhấn "Cài đặt" (Install). Bạn có thể chọn tạo lối tắt trên Desktop hoặc Ghim vào Taskbar (thanh tác vụ).',
        ],
        note: 'Không cần tải tệp .exe. Khi trình duyệt sẵn sàng kích hoạt lời nhắc trực tiếp trên HTTPS, nút "Cài đặt ứng dụng" sẽ gọi hộp thoại cài đặt chính thức của Edge.',
      };
    case 'windows-chrome':
      return {
        title: 'Cài đặt ứng dụng trên Google Chrome (Windows)',
        steps: [
          'Nhấn biểu tượng Cài đặt (màn hình có mũi tên tải xuống) ở góc phải thanh địa chỉ Chrome.',
          'Hoặc mở menu dấu ba chấm (⋮) → Lưu và chia sẻ (Cast, save, and share) → Cài đặt trang thành ứng dụng.',
          'Nhấn "Cài đặt" để mở PHYSICS LAB SMART 2026 trong cửa sổ độc lập và tạo lối tắt Desktop / Start Menu tùy hệ điều hành.',
        ],
        note: 'Không cần tải tệp .exe. Khi Chrome kích hoạt sẵn lời nhắc PWA trên HTTPS, nút "Cài đặt ứng dụng" sẽ mở thẳng hộp thoại chính thức của trình duyệt.',
      };
    case 'macos-chrome':
      return {
        title: 'Cài đặt ứng dụng trên Google Chrome (macOS)',
        steps: [
          'Nhấn biểu tượng Cài đặt ở góc phải thanh địa chỉ Chrome (hoặc vào menu dấu ba chấm ⋮ → Lưu và chia sẻ → Cài đặt trang thành ứng dụng).',
          'Nhấn "Cài đặt" (Install). Ứng dụng sẽ được lưu trong thư mục Ứng dụng của Chrome (~/Applications/Chrome Apps) và mở ở cửa sổ độc lập.',
          'Mở lại ứng dụng bất cứ lúc nào từ Launchpad, Spotlight hoặc nhấp chuột phải vào biểu tượng đang mở trên Dock → Options → Keep in Dock.',
        ],
        desktopShortcutTip:
          'Nếu cần lối tắt ngoài Desktop: mở Finder → chọn thư mục Chrome Apps (~/Applications/Chrome Apps) → nhấn chuột phải vào PHYSICS LAB SMART 2026 → Make Alias (⌘ + L) rồi kéo ra Desktop.',
        note: 'Không cần tải tệp .dmg. Khi Chrome hỗ trợ lời nhắc trực tiếp, nút "Cài đặt ứng dụng" sẽ gọi hộp thoại cài đặt gốc của Chrome.',
      };
    case 'macos-edge':
      return {
        title: 'Cài đặt ứng dụng trên Microsoft Edge (macOS)',
        steps: [
          'Nhấn biểu tượng Cài đặt ứng dụng ở góc phải thanh địa chỉ Edge (hoặc menu … → Ứng dụng / Apps → Cài đặt trang này dưới dạng ứng dụng).',
          'Xác nhận "Cài đặt" để đưa PHYSICS LAB SMART 2026 vào Launchpad và thư mục Edge Apps (~/Applications/Edge Apps).',
          'Để mở nhanh mỗi ngày, giữ biểu tượng trên Dock (nhấp chuột phải trên Dock → Options → Keep in Dock) hoặc tìm bằng Spotlight.',
        ],
        desktopShortcutTip:
          'Nếu cần lối tắt ngoài Desktop: mở Finder → thư mục Edge Apps → nhấp chuột phải vào ứng dụng → Make Alias (⌘ + L) rồi kéo ra Desktop.',
        note: 'Không cần tải tệp .dmg. Edge trên macOS hỗ trợ lời nhắc cài đặt PWA gốc trên kết nối HTTPS.',
      };
    case 'macos-safari':
      return {
        title: 'Cài đặt ứng dụng trên Safari (macOS Sonoma 14 trở lên)',
        steps: [
          'Trên thanh menu Safari ở góc trên bên trái màn hình, chọn File → Add to Dock (Tệp → Thêm vào Dock).',
          'Hoặc nhấn nút Chia sẻ (Share) trên thanh công cụ Safari rồi chọn "Add to Dock" (Thêm vào Dock).',
          'Kiểm tra tên "PHYSICS LAB SMART 2026" và nhấn "Add" (Thêm).',
          'Mở ứng dụng trực tiếp từ Dock hoặc Launchpad ở chế độ cửa sổ độc lập.',
        ],
        desktopShortcutTip:
          'Nếu cần lối tắt ngoài Desktop: mở Finder → chọn thư mục ~/Applications → tìm PHYSICS LAB SMART 2026 → nhấn chuột phải chọn Make Alias (⌘ + L) rồi kéo ra Desktop.',
        note:
          safariMajorVersion !== null && safariMajorVersion < 17
            ? `Phát hiện Safari ${safariMajorVersion}. Tính năng File → Add to Dock yêu cầu macOS Sonoma 14 (Safari 17) trở lên. Trên phiên bản macOS cũ hơn, bạn có thể dùng Google Chrome hoặc Microsoft Edge để cài đặt PWA mà không cần tải .dmg.`
            : 'Safari không hỗ trợ lời nhắc cài đặt tự động (beforeinstallprompt) nên thao tác thực hiện qua menu File → Add to Dock của chính Safari. Không cần tải tệp .dmg.',
      };
    case 'ios-safari':
      return {
        title: 'Cài đặt trên iPhone / iPad (Safari)',
        steps: [
          'Mở ứng dụng bằng trình duyệt Safari.',
          'Nhấn nút Chia sẻ (biểu tượng ô vuông có mũi tên hướng lên) trên thanh công cụ.',
          'Cuộn xuống và chọn "Thêm vào Màn hình chính" (Add to Home Screen), sau đó nhấn "Thêm".',
        ],
        note: 'Safari trên iOS/iPadOS không hỗ trợ lời nhắc cài đặt tự động nên cần thêm vào Màn hình chính thủ công.',
      };
    case 'firefox':
      return {
        title: 'Hướng dẫn cài đặt khi đang dùng Firefox',
        steps: [
          'Firefox trên máy tính hiện không hỗ trợ đầy đủ cài đặt PWA dạng cửa sổ ứng dụng độc lập như Chrome/Edge/Safari.',
          'Trên Windows: khuyến nghị mở https://vat-ly-smart.vercel.app/ bằng Google Chrome hoặc Microsoft Edge.',
          'Trên macOS: khuyến nghị mở bằng Safari (macOS Sonoma 14+ qua File → Add to Dock), Google Chrome hoặc Microsoft Edge.',
        ],
        note: 'Bạn vẫn có thể dùng trực tiếp trên Firefox và không cần tải bất kỳ tệp .exe hay .dmg nào.',
      };
    default:
      return {
        title: 'Hướng dẫn cài đặt ứng dụng lên máy tính (Windows & macOS)',
        steps: [
          'Trên Windows: mở bằng Google Chrome hoặc Microsoft Edge rồi chọn cài đặt ứng dụng từ thanh địa chỉ.',
          'Trên macOS: mở bằng Google Chrome, Microsoft Edge hoặc Safari (macOS Sonoma 14+ chọn File → Add to Dock).',
        ],
        note: 'Không cần tải file .exe hay .dmg. Tính năng cài đặt PWA phụ thuộc vào phiên bản trình duyệt và hệ điều hành tương thích.',
      };
  }
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'header',
  onOpenGuide,
}) => {
  const {
    canPromptInstall,
    isInstalled,
    isMacOS,
    platform,
    safariMajorVersion,
    environmentLabel,
    install,
  } = usePWAInstall();
  const [showManualPanel, setShowManualPanel] = useState(false);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);

  const handleClick = async () => {
    setInstallFeedback(null);
    if (canPromptInstall) {
      const outcome = await install();
      if (outcome === 'accepted') {
        setInstallFeedback('Đã gửi yêu cầu cài đặt ứng dụng tới trình duyệt.');
      } else if (outcome === 'dismissed') {
        setInstallFeedback('Bạn đã hủy cài đặt. Có thể nhấn lại nút này bất cứ lúc nào.');
      }
      return;
    }
    setShowManualPanel((prev) => !prev);
  };

  const manualInfo = getManualInstructions(platform, safariMajorVersion);

  if (variant === 'card') {
    return (
      <div className="bg-white border border-sky-200 rounded-2xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
              {isMacOS ? <Laptop className="w-5 h-5" /> : <Monitor className="w-5 h-5" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Cài đặt PHYSICS LAB SMART 2026 lên máy tính (Windows &amp; macOS)
                </h3>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 border border-slate-200">
                  {environmentLabel}
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5">
                Cài đặt chuẩn PWA trực tiếp từ trình duyệt (không cần file .exe hay .dmg), mở ở cửa sổ độc lập và dùng ngoại tuyến với các gói dữ liệu đã tải.
              </p>
            </div>
          </div>

          {isInstalled ? (
            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
              <CheckCircle2 className="w-4 h-4" /> Đã cài đặt
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleClick()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold transition-colors whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {platform === 'macos-safari' ? 'Hướng dẫn thêm vào Dock' : 'Cài đặt ứng dụng'}
            </button>
          )}
        </div>

        {installFeedback && (
          <div className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-lg px-3 py-2">
            {installFeedback}
          </div>
        )}

        {!isInstalled && showManualPanel && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900">{manualInfo.title}</div>
              <button
                type="button"
                onClick={() => setShowManualPanel(false)}
                className="p-1 text-slate-500 hover:text-slate-800"
                aria-label="Đóng hướng dẫn"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-700 leading-relaxed">
              {manualInfo.steps.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>
            {manualInfo.desktopShortcutTip && (
              <p className="text-[11px] text-slate-700 bg-white border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
                <strong>Tạo lối tắt Desktop (tùy chọn):</strong> {manualInfo.desktopShortcutTip}
              </p>
            )}
            <p className="text-[11px] text-slate-500 leading-relaxed">{manualInfo.note}</p>
          </div>
        )}
      </div>
    );
  }

  // Header compact variant
  if (isInstalled) {
    return (
      <span
        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold whitespace-nowrap"
        title="Ứng dụng đang chạy ở chế độ PWA đã cài đặt"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Đã cài đặt</span>
      </span>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void handleClick()}
        className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-xs font-semibold transition-colors whitespace-nowrap"
        title={`Cài đặt PHYSICS LAB SMART 2026 (${environmentLabel})`}
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Cài đặt ứng dụng</span>
      </button>

      {showManualPanel && (
        <div className="absolute right-0 mt-2 w-80 sm:w-[410px] bg-white border border-slate-200 rounded-2xl shadow-xl p-4 z-50 space-y-2.5 text-left">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-sky-700">{environmentLabel}</div>
              <div className="text-xs font-bold text-slate-900 mt-0.5">{manualInfo.title}</div>
            </div>
            <button
              type="button"
              onClick={() => setShowManualPanel(false)}
              className="p-1 text-slate-400 hover:text-slate-700"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <ol className="list-decimal list-inside space-y-1.5 text-xs text-slate-700 leading-relaxed">
            {manualInfo.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          {manualInfo.desktopShortcutTip && (
            <p className="text-[11px] text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 leading-relaxed">
              <strong>Lối tắt Desktop:</strong> {manualInfo.desktopShortcutTip}
            </p>
          )}
          <p className="text-[11px] text-slate-500 leading-relaxed">{manualInfo.note}</p>
          {onOpenGuide && (
            <button
              type="button"
              onClick={() => {
                setShowManualPanel(false);
                onOpenGuide();
              }}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 underline"
            >
              Xem hướng dẫn cài đặt Windows &amp; macOS chi tiết
            </button>
          )}
        </div>
      )}
    </div>
  );
};
