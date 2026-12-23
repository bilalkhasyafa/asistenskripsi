import React, { useMemo, useState } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from "recharts";
import { BarChart3, ChevronDown, Flame } from "lucide-react";
import { ThesisProject } from "../types/thesis.ts";
import {
  BASE_CHAPTER_TARGETS,
  CoreChapterId,
  getDegreeWordMultiplier,
} from "../../shared/chapterTargets.ts";

interface ChapterProgressChartProps {
  project: ThesisProject;
  activeChapterId: string;
  onSelectChapter: (chapterId: string) => void;
}

interface ChapterChartDatum {
  id: CoreChapterId;
  short: string;
  chapterLabel: string;
  subtitle: string;
  actual: number;
  target: number;
  pct: number;
  isActive: boolean;
}

function countWords(text?: string): number {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: readonly { payload?: ChapterChartDatum }[];
}

const CustomChartTooltip: React.FC<CustomTooltipProps> = ({ active, payload }) => {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload;
  if (!item) return null;

  return (
    <div className="bg-slate-900 dark:bg-slate-950 text-white px-2.5 py-2 rounded-lg shadow-lg border border-slate-700 text-[11px] space-y-1 min-w-[148px]">
      <div className="font-bold text-emerald-300">
        {item.chapterLabel} · {item.subtitle}
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-300">Ditulis:</span>
        <span className="font-mono font-bold tabular-nums">
          {item.actual.toLocaleString("id-ID")} kata
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <span className="text-slate-400">Target:</span>
        <span className="font-mono tabular-nums text-slate-300">
          {item.target.toLocaleString("id-ID")} kata
        </span>
      </div>
      <div className="pt-1 border-t border-slate-700/80 flex items-center justify-between text-[10px]">
        <span className="text-slate-400">Capaian:</span>
        <span
          className={`font-bold tabular-nums ${
            item.pct >= 100 ? "text-emerald-400" : "text-amber-300"
          }`}
        >
          {item.pct}%
        </span>
      </div>
    </div>
  );
};

export const ChapterProgressChart: React.FC<ChapterProgressChartProps> = ({
  project,
  activeChapterId,
  onSelectChapter,
}) => {
  const [isExpanded, setIsExpanded] = useState(true);

  const { chartData, totalActual, totalTarget, overallPct, motivationText } = useMemo(() => {
    const multiplier = getDegreeWordMultiplier(project.degree);
    const keys: ChapterChartDatum["id"][] = ["bab1", "bab2", "bab3", "bab4", "bab5"];

    const data: ChapterChartDatum[] = keys.map((key) => {
      const base = BASE_CHAPTER_TARGETS[key];
      const chapter = project.chapters[key];
      const actual = countWords(chapter?.content);
      const target = Math.round((base.target * multiplier) / 100) * 100;
      const pct = target > 0 ? Math.min(100, Math.round((actual / target) * 100)) : 0;

      return {
        id: key,
        short: base.short,
        chapterLabel: base.label,
        subtitle: chapter?.subtitle || base.label,
        actual,
        target,
        pct,
        isActive: activeChapterId === key,
      };
    });

    const sumActual = data.reduce((acc, d) => acc + d.actual, 0);
    const sumTarget = data.reduce((acc, d) => acc + d.target, 0);
    const pct = sumTarget > 0 ? Math.min(100, Math.round((sumActual / sumTarget) * 100)) : 0;

    let motivation = "Mulai tulis atau generate BAB I untuk mengejar target.";
    if (pct >= 100) {
      motivation = "Target kata BAB I–V tercapai! Siap uji sidang.";
    } else if (pct >= 60) {
      motivation = "Progres mantap! Lebih dari separuh naskah tersusun.";
    } else if (pct >= 25) {
      motivation = "Ritme bagus — lanjutkan menyusun bab berikutnya.";
    } else if (sumActual > 0) {
      motivation = "Awal yang baik! Konsisten menulis setiap hari.";
    }

    return {
      chartData: data,
      totalActual: sumActual,
      totalTarget: sumTarget,
      overallPct: pct,
      motivationText: motivation,
    };
  }, [project.chapters, project.degree, activeChapterId]);

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-2.5 space-y-2">
      {/* Header Row */}
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 text-left"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          <BarChart3 className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
          <span className="text-[11px] font-bold text-slate-800 dark:text-slate-100 truncate">
            Progres Kata BAB I–V
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span className="text-[10px] font-mono font-bold text-emerald-800 dark:text-emerald-400 tabular-nums">
            {overallPct}%
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
              isExpanded ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {/* Compact Word Counter Summary */}
      <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span>Total tersusun</span>
        <span className="font-mono font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
          {totalActual.toLocaleString("id-ID")} / {totalTarget.toLocaleString("id-ID")} kata
        </span>
      </div>

      {isExpanded && (
        <div className="space-y-2 pt-0.5">
          {/* Recharts Grouped Bar Visualization */}
          <div className="w-full h-[126px] select-none">
            <ResponsiveContainer width="100%" height="100%" minWidth={180} minHeight={110}>
              <BarChart
                data={chartData}
                margin={{ top: 4, right: 4, left: -8, bottom: 0 }}
                barGap={2}
                barCategoryGap="22%"
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  vertical={false}
                  stroke="#94a3b8"
                  strokeOpacity={0.22}
                />
                <XAxis
                  dataKey="short"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 10, fill: "#64748b", fontWeight: 600 }}
                  dy={2}
                />
                <YAxis
                  width={34}
                  axisLine={false}
                  tickLine={false}
                  tick={{ fontSize: 9, fill: "#94a3b8" }}
                  tickFormatter={(value: number) =>
                    value >= 1000
                      ? `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`
                      : String(value)
                  }
                />
                <Tooltip
                  cursor={{ fill: "rgba(148, 163, 184, 0.12)" }}
                  content={(props) => (
                    <CustomChartTooltip
                      active={props.active}
                      payload={props.payload as readonly { payload?: ChapterChartDatum }[]}
                    />
                  )}
                />
                <Bar
                  dataKey="target"
                  name="Target"
                  fill="#94a3b8"
                  fillOpacity={0.32}
                  radius={[3, 3, 0, 0]}
                  barSize={9}
                  onClick={(entry) => {
                    const id = (entry as unknown as ChapterChartDatum)?.id;
                    if (id) onSelectChapter(id);
                  }}
                  className="cursor-pointer"
                />
                <Bar
                  dataKey="actual"
                  name="Ditulis"
                  radius={[3, 3, 0, 0]}
                  barSize={9}
                  onClick={(entry) => {
                    const id = (entry as unknown as ChapterChartDatum)?.id;
                    if (id) onSelectChapter(id);
                  }}
                  className="cursor-pointer"
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.id}
                      fill={
                        entry.pct >= 100
                          ? "#059669"
                          : entry.isActive
                          ? "#10b981"
                          : "#047857"
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Legend & Motivational Prompt */}
          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 px-0.5">
            <div className="flex items-center gap-2.5">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-emerald-600 inline-block" />
                <span>Kata</span>
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-xs bg-slate-400/50 inline-block" />
                <span>Target</span>
              </span>
            </div>
            <span className="text-[9px] text-slate-400 dark:text-slate-500">
              Klik bar buka bab
            </span>
          </div>

          <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 text-[10px] text-emerald-900 dark:text-emerald-200 leading-snug">
            <Flame className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <span>{motivationText}</span>
          </div>
        </div>
      )}
    </div>
  );
};
