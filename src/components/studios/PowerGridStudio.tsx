import React, { useMemo, useState } from 'react';
import {
  BatteryCharging,
  Droplets,
  Flame,
  Info,
  Sun,
  Waves,
  Wind,
  Zap,
} from 'lucide-react';

type PlantId =
  | 'hydro'
  | 'thermal'
  | 'nuclear'
  | 'wind'
  | 'solar'
  | 'geothermal'
  | 'tidal'
  | 'bess';

interface PlantInfo {
  id: PlantId;
  name: string;
  principle: string;
  conversionChain: string;
  maxCapacityMW: number;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const PLANTS: PlantInfo[] = [
  {
    id: 'hydro',
    name: 'Nhà máy Thủy điện',
    principle: 'Chuyển hóa thế năng nước trong hồ chứa thành động năng làm quay tuabin – máy phát điện.',
    conversionChain: 'Thế năng nước → Động năng dòng nước → Cơ năng tuabin → Điện năng',
    maxCapacityMW: 1200,
    icon: Droplets,
    color: 'text-sky-600 bg-sky-50 border-sky-200',
  },
  {
    id: 'thermal',
    name: 'Nhà máy Nhiệt điện',
    principle: 'Đốt nhiên liệu hóa thạch (than/khí) đun sôi nước tạo hơi áp suất cao quay tuabin hơi.',
    conversionChain: 'Hóa năng → Nhiệt năng → Cơ năng tuabin hơi → Điện năng',
    maxCapacityMW: 1500,
    icon: Flame,
    color: 'text-orange-600 bg-orange-50 border-orange-200',
  },
  {
    id: 'nuclear',
    name: 'Nhà máy Điện hạt nhân',
    principle: 'Phản ứng phân hạch dây chuyền có kiểm soát (U-235) sinh nhiệt tạo hơi quay tuabin (mô hình giáo dục).',
    conversionChain: 'Năng lượng hạt nhân → Nhiệt năng → Cơ năng tuabin hơi → Điện năng',
    maxCapacityMW: 1000,
    icon: Zap,
    color: 'text-indigo-600 bg-indigo-50 border-indigo-200',
  },
  {
    id: 'wind',
    name: 'Trang trại Điện gió',
    principle: 'Dòng không khí chuyển động làm quay cánh quạt tuabin gió, truyền qua hộp số đến máy phát điện.',
    conversionChain: 'Động năng gió → Cơ năng rô-to → Điện năng',
    maxCapacityMW: 800,
    icon: Wind,
    color: 'text-teal-600 bg-teal-50 border-teal-200',
  },
  {
    id: 'solar',
    name: 'Điện Mặt trời (Quang điện)',
    principle: 'Tế bào quang điện chuyển trực tiếp bức xạ mặt trời thành dòng điện một chiều, qua inverter thành AC.',
    conversionChain: 'Quang năng Mặt Trời → Điện năng một chiều (DC) → Xoay chiều (AC)',
    maxCapacityMW: 900,
    icon: Sun,
    color: 'text-amber-600 bg-amber-50 border-amber-200',
  },
  {
    id: 'geothermal',
    name: 'Điện Địa nhiệt',
    principle: 'Khai thác nguồn nhiệt từ lòng đất để tạo hơi nước quay tuabin phát điện ổn định cả ngày đêm.',
    conversionChain: 'Nhiệt năng địa nhiệt → Cơ năng tuabin hơi → Điện năng',
    maxCapacityMW: 350,
    icon: Flame,
    color: 'text-rose-600 bg-rose-50 border-rose-200',
  },
  {
    id: 'tidal',
    name: 'Điện Thủy triều',
    principle: 'Tận dụng sự chênh lệch mực nước giữa triều lên và triều xuống để quay tuabin hai chiều.',
    conversionChain: 'Thế năng/Động năng thủy triều → Cơ năng tuabin → Điện năng',
    maxCapacityMW: 300,
    icon: Waves,
    color: 'text-cyan-600 bg-cyan-50 border-cyan-200',
  },
  {
    id: 'bess',
    name: 'Hệ thống Lưu trữ Pin (BESS)',
    principle: 'Tích trữ điện dư thừa khi nhu cầu thấp hoặc nắng/gió mạnh và xả bù khi phụ tải tăng cao.',
    conversionChain: 'Điện năng ↔ Hóa năng (nạp / xả pin công suất lớn)',
    maxCapacityMW: 500,
    icon: BatteryCharging,
    color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
  },
];

export const PowerGridStudio: React.FC = () => {
  const [hour, setHour] = useState(14);
  const [windSpeed, setWindSpeed] = useState(9); // m/s
  const [solarIrradiance, setSolarIrradiance] = useState(85); // %
  const [demandMW, setDemandMW] = useState(3200);
  const [hydroFactor, setHydroFactor] = useState(70); // %
  const [thermalFactor, setThermalFactor] = useState(65); // %
  const [nuclearEnabled, setNuclearEnabled] = useState(true);
  const [selectedPlantId, setSelectedPlantId] = useState<PlantId>('solar');

  const grid = useMemo(() => {
    const sunEnvelope = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
    const solarMW = Math.round(900 * sunEnvelope * (solarIrradiance / 100));
    const windMW = Math.round(800 * Math.min(1, Math.pow(windSpeed / 12, 3)));
    const hydroMW = Math.round(1200 * (hydroFactor / 100));
    const thermalMW = Math.round(1500 * (thermalFactor / 100));
    const nuclearMW = nuclearEnabled ? 850 : 0;
    const geothermalMW = 280;
    const tidalMW = Math.round(300 * Math.abs(Math.sin((hour / 6) * Math.PI)));

    const totalGenMW = solarMW + windMW + hydroMW + thermalMW + nuclearMW + geothermalMW + tidalMW;
    // Tổn thất truyền tải minh họa ~4.5% qua trạm biến áp và đường dây cao áp
    const lossMW = Math.round(totalGenMW * 0.045);
    const netAvailableMW = totalGenMW - lossMW;
    const balanceRaw = netAvailableMW - demandMW;

    // BESS nạp/xả tối đa 500 MW để cân bằng
    const bessChargeMW = balanceRaw > 0 ? Math.min(500, balanceRaw) : 0;
    const bessDischargeMW = balanceRaw < 0 ? Math.min(500, Math.abs(balanceRaw)) : 0;
    const deficitMW = balanceRaw < -500 ? Math.abs(balanceRaw) - 500 : 0;
    const curtailedMW = balanceRaw > 500 ? balanceRaw - 500 : 0;

    return {
      byPlant: {
        hydro: hydroMW,
        thermal: thermalMW,
        nuclear: nuclearMW,
        wind: windMW,
        solar: solarMW,
        geothermal: geothermalMW,
        tidal: tidalMW,
        bess: bessChargeMW > 0 ? -bessChargeMW : bessDischargeMW,
      } as Record<PlantId, number>,
      totalGenMW,
      lossMW,
      netAvailableMW,
      bessChargeMW,
      bessDischargeMW,
      deficitMW,
      curtailedMW,
    };
  }, [hour, windSpeed, solarIrradiance, demandMW, hydroFactor, thermalFactor, nuclearEnabled]);

  const activePlant = PLANTS.find((p) => p.id === selectedPlantId) || PLANTS[0];

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="text-xs font-bold uppercase tracking-wider text-sky-700">
            Mô phỏng hệ thống năng lượng · Chuyên đề ứng dụng Vật lý
          </div>
          <h1 className="pls-page-title text-slate-900 mt-0.5">
            Bản đồ tổ hợp nhà máy phát điện &amp; lưới điện
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Nhấn vào từng nhà máy để xem nguyên lí chuyển hóa năng lượng; điều chỉnh thời tiết, giờ trong ngày và phụ tải để khảo sát cân bằng cung – cầu lưới điện.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 shrink-0">
          <Info className="w-3.5 h-3.5 shrink-0" />
          Số liệu mô phỏng giáo dục (không phải số liệu vận hành thực tế)
        </span>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Tổng công suất phát</div>
          <div className="text-lg font-bold font-mono-tabular text-sky-700">{grid.totalGenMW} MW</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Tổn thất truyền tải (~4,5%)</div>
          <div className="text-lg font-bold font-mono-tabular text-slate-700">{grid.lossMW} MW</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Nhu cầu phụ tải</div>
          <div className="text-lg font-bold font-mono-tabular text-indigo-700">{demandMW} MW</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Pin lưu trữ BESS</div>
          <div className="text-sm font-bold font-mono-tabular text-emerald-700 mt-1">
            {grid.bessChargeMW > 0
              ? `Đang nạp ${grid.bessChargeMW} MW`
              : grid.bessDischargeMW > 0
              ? `Đang xả ${grid.bessDischargeMW} MW`
              : 'Cân bằng (0 MW)'}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-[11px] text-slate-500">Trạng thái lưới điện</div>
          <div
            className={`text-sm font-bold mt-1 ${
              grid.deficitMW > 0
                ? 'text-rose-700'
                : grid.curtailedMW > 0
                ? 'text-amber-700'
                : 'text-emerald-700'
            }`}
          >
            {grid.deficitMW > 0
              ? `Thiếu hụt ${grid.deficitMW} MW`
              : grid.curtailedMW > 0
              ? `Dư thừa ${grid.curtailedMW} MW`
              : 'Ổn định cung – cầu'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Plant Cards Grid */}
        <div className="xl:col-span-8 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {PLANTS.map((plant) => {
              const Icon = plant.icon;
              const val = grid.byPlant[plant.id];
              const isSelected = plant.id === selectedPlantId;
              return (
                <button
                  key={plant.id}
                  type="button"
                  onClick={() => setSelectedPlantId(plant.id)}
                  className={`p-3.5 rounded-2xl border text-left transition-all ${
                    isSelected
                      ? 'bg-sky-50 border-sky-400 ring-2 ring-sky-100'
                      : 'bg-white border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center ${plant.color}`}>
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="text-xs font-bold text-slate-900 mt-2 leading-snug">{plant.name}</div>
                  <div className="text-sm font-extrabold font-mono-tabular text-sky-700 mt-1">
                    {plant.id === 'bess'
                      ? val < 0
                        ? `Nạp ${Math.abs(val)} MW`
                        : val > 0
                        ? `Xả ${val} MW`
                        : '0 MW'
                      : `${val} MW`}
                  </div>
                  <div className="text-[10px] text-slate-500 font-mono-tabular">
                    Đặt: {plant.maxCapacityMW} MW
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Plant Details */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-indigo-700">
              Cấu tạo &amp; Nguyên lý hoạt động
            </div>
            <h2 className="text-base font-bold text-slate-900">{activePlant.name}</h2>
            <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">{activePlant.principle}</p>
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-sky-800">
              Chuỗi chuyển hóa: {activePlant.conversionChain}
            </div>
          </div>
        </div>

        {/* Interactive Dispatch Controls */}
        <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2">
            Điều độ lưới điện &amp; thời tiết
          </h2>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Thời gian trong ngày</span>
              <strong className="font-mono-tabular">{hour}:00</strong>
            </div>
            <input type="range" min={0} max={23} value={hour} onChange={(e) => setHour(Number(e.target.value))} className="w-full accent-amber-500" />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Nhu cầu tiêu thụ điện</span>
              <strong className="font-mono-tabular text-indigo-700">{demandMW} MW</strong>
            </div>
            <input type="range" min={1000} max={5500} step={100} value={demandMW} onChange={(e) => setDemandMW(Number(e.target.value))} className="w-full accent-indigo-600" />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Tốc độ gió</span>
              <strong className="font-mono-tabular">{windSpeed} m/s</strong>
            </div>
            <input type="range" min={0} max={16} step={1} value={windSpeed} onChange={(e) => setWindSpeed(Number(e.target.value))} className="w-full accent-teal-600" />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Độ quang mây / bức xạ mặt trời</span>
              <strong className="font-mono-tabular">{solarIrradiance}%</strong>
            </div>
            <input type="range" min={0} max={100} step={5} value={solarIrradiance} onChange={(e) => setSolarIrradiance(Number(e.target.value))} className="w-full accent-amber-500" />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Điều độ Thủy điện</span>
              <strong className="font-mono-tabular">{hydroFactor}%</strong>
            </div>
            <input type="range" min={0} max={100} step={5} value={hydroFactor} onChange={(e) => setHydroFactor(Number(e.target.value))} className="w-full accent-sky-600" />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span>Điều độ Nhiệt điện</span>
              <strong className="font-mono-tabular">{thermalFactor}%</strong>
            </div>
            <input type="range" min={0} max={100} step={5} value={thermalFactor} onChange={(e) => setThermalFactor(Number(e.target.value))} className="w-full accent-orange-600" />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-slate-800 pt-2 border-t border-slate-100 cursor-pointer">
            <input
              type="checkbox"
              checked={nuclearEnabled}
              onChange={(e) => setNuclearEnabled(e.target.checked)}
              className="accent-indigo-600"
            />
            Vận hành nhà máy điện hạt nhân nền (850 MW)
          </label>
        </div>
      </div>
    </div>
  );
};
