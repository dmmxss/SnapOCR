import { ScanText } from "lucide-react";
import type { ActiveView } from "../types/ocr";

interface TopBarProps {
  activeView: ActiveView;
  onChangeView: (view: ActiveView) => void;
  onCaptureScreen: () => void;
  isCapturing: boolean;
}

const NAV_ITEMS: { id: ActiveView; label: string }[] = [
  { id: "web", label: "网页识别" },
  { id: "windows", label: "Windows 本地版" },
  { id: "shortcuts", label: "快捷键与对比" },
];

export function TopBar({
  activeView,
  onChangeView,
  onCaptureScreen,
  isCapturing,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-sm border-b border-[#E4E4E7]">
      <div className="max-w-[1200px] h-full mx-auto px-4 sm:px-6 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView("web")}
          className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-md px-1 -ml-1"
          style={{ fontFamily: "var(--font-display)" }}
        >
          轻识 SnapOCR
        </button>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav
          aria-label="主导航"
          className="flex items-center gap-6 sm:gap-8 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeView(item.id)}
                className={`relative py-5 text-sm font-medium transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] rounded-sm ${
                  isActive
                    ? "text-[#111827]"
                    : "text-[#52525B] hover:text-[#111827]"
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-[#111827]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={onCaptureScreen}
            disabled={isCapturing}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#18181B] hover:bg-[#27272A] active:scale-[0.98] disabled:opacity-60 rounded-lg transition-all duration-150 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            <ScanText className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{isCapturing ? "正在捕获..." : "捕获屏幕选区"}</span>
          </button>
        </div>
      </div>
    </header>
  );
}
