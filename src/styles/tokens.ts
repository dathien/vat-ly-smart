export type DisplayScaleMode = 'standard' | 'readable' | 'presentation';

export const DISPLAY_SCALE_OPTIONS: {
  id: DisplayScaleMode;
  label: string;
  percent: string;
  rootPx: number;
}[] = [
  { id: 'standard', label: 'Tiêu chuẩn', percent: '100%', rootPx: 16 },
  { id: 'readable', label: 'Dễ đọc', percent: '115%', rootPx: 18.4 },
  { id: 'presentation', label: 'Trình chiếu', percent: '135%', rootPx: 21.6 },
];

export const DESIGN_TOKENS = {
  typography: {
    pageTitle: 'text-2xl font-bold tracking-tight text-slate-900 leading-snug', // 24px
    sectionTitle: 'text-xl font-bold text-slate-900 leading-snug', // 20px
    featureTitle: 'text-lg font-bold text-slate-900 leading-snug', // 18px
    body: 'text-[15px] sm:text-base text-slate-700 leading-[1.6]', // 15-16px
    question: 'text-base font-semibold text-slate-900 leading-[1.6]', // 16px
    option: 'text-[15px] text-slate-800 leading-[1.55]', // 15px
    solution: 'text-[15px] text-slate-800 leading-[1.6]', // 15px
    math: 'text-[18px] sm:text-[20px] leading-[1.6]', // 18-20px
    sidebar: 'text-sm font-medium', // 14px
    button: 'text-sm font-semibold min-h-[44px]', // 14px + 44px touch height
    input: 'text-[15px] min-h-[44px] text-slate-900', // 15px + 44px touch height
    caption: 'text-[13px] text-slate-600 leading-[1.5]', // 13px
    calcResult: 'text-[28px] sm:text-[32px] font-extrabold tracking-tight', // 28-32px
    footer: 'text-[13px] text-slate-600', // 13px
  },
  colors: {
    primary: '#0284c7',
    indigo: '#4f46e5',
    surface: '#ffffff',
    surfaceMuted: '#f8fafc',
    border: '#cbd5e1',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#475569',
  },
  radius: {
    card: 'rounded-xl',
    control: 'rounded-lg',
  },
} as const;
