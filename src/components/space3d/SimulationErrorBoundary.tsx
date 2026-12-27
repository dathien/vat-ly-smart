import React from 'react';
import { AlertTriangle, FlaskConical, Loader2, RefreshCw } from 'lucide-react';

interface ErrorBoundaryProps {
  resetKey?: string | number;
  onOpen2DFallback?: () => void;
  children: React.ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class SimulationErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Đã xảy ra lỗi không xác định trong bộ dựng 3D.',
    };
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, errorMessage: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <WebGLFallback
          message={`Không thể hiển thị mô phỏng 3D: ${this.state.errorMessage}`}
          onReload={() => this.setState({ hasError: false, errorMessage: '' })}
          onOpen2DFallback={this.props.onOpen2DFallback}
        />
      );
    }
    return this.props.children;
  }
}

interface WebGLFallbackProps {
  message: string;
  onReload?: () => void;
  onOpen2DFallback?: () => void;
}

export const WebGLFallback: React.FC<WebGLFallbackProps> = ({
  message,
  onReload,
  onOpen2DFallback,
}) => (
  <div className="w-full h-full min-h-[340px] flex items-center justify-center bg-slate-900 text-slate-100 p-6">
    <div className="max-w-md w-full bg-slate-800 border border-slate-700 rounded-xl p-5 text-center space-y-4">
      <div className="mx-auto w-12 h-12 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
        <AlertTriangle className="w-6 h-6 text-amber-300" />
      </div>
      <div className="space-y-1.5">
        <h3 className="text-base font-bold text-white">Không thể khởi tạo mô phỏng 3D WebGL</h3>
        <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{message}</p>
        <p className="text-[11px] text-slate-400">
          Hãy kiểm tra tính năng tăng tốc phần cứng (Hardware Acceleration) trong trình duyệt, thử tải lại mô phỏng hoặc chuyển sang phòng thí nghiệm 2D.
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
        {onReload && (
          <button
            type="button"
            onClick={onReload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tải lại mô phỏng 3D
          </button>
        )}
        {onOpen2DFallback && (
          <button
            type="button"
            onClick={onOpen2DFallback}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Chuyển sang mô phỏng 2D
          </button>
        )}
      </div>
    </div>
  </div>
);

export const SimulationLoading: React.FC<{ label?: string }> = ({
  label = 'Đang khởi tạo mô hình 3D WebGL...',
}) => (
  <div className="w-full h-full min-h-[340px] flex flex-col items-center justify-center gap-2.5 bg-slate-900 text-sky-200">
    <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
    <span className="text-xs sm:text-sm font-medium">{label}</span>
  </div>
);
