import { ArrowRight } from "lucide-react";
import type { ActiveView } from "../types/ocr";
import { formatHotkeyDisplay } from "../utils/windowsScriptGenerator";

interface ShortcutsGuideProps {
  windowsHotkey: string;
  onNavigate: (view: ActiveView) => void;
}

const WEB_SHORTCUTS = [
  { keys: "Alt + S", action: "捕获屏幕画面并进入全屏十字框选" },
  { keys: "Ctrl + V", action: "粘贴剪贴板截图（支持 Win + Shift + S 截图后直接粘贴）" },
  { keys: "Ctrl + Shift + C", action: "立即复制当前右侧识别出的文字" },
  { keys: "Esc", action: "退出全屏框选或取消当前选区" },
];

const COMPARISON_ROWS = [
  {
    name: "轻识网页版（当前页面）",
    hotkey: "页面内 Alt + S / Ctrl + V",
    download: "0 MB（免安装）",
    accuracy: "极高（中英混排、模糊小字、自动断行重排）",
    offline: "需联网",
  },
  {
    name: "轻识 Windows 本地版 · RapidOCR",
    hotkey: "系统全局任意界面",
    download: "首次自动缓存 ~18 MB 模型",
    accuracy: "极高（与 PixPin 同源 PaddleOCR 精简模型）",
    offline: "完全离线",
  },
  {
    name: "轻识 Windows 本地版 · 系统原生",
    hotkey: "系统全局任意界面",
    download: "0 MB 额外模型",
    accuracy: "高（清晰屏幕文字快而准，复杂排版略弱）",
    offline: "完全离线",
  },
  {
    name: "PixPin（传统全能截图软件）",
    hotkey: "系统全局任意界面",
    download: "完整安装包（含录屏/贴图/标注等）",
    accuracy: "极高（内置轻量离线 OCR）",
    offline: "完全离线",
  },
];

export function ShortcutsGuide({
  windowsHotkey,
  onNavigate,
}: ShortcutsGuideProps) {
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
          快捷键与方案对比
        </h1>
        <p className="mt-1.5 text-sm text-[#52525B] max-w-2xl leading-relaxed">
          只保留框选识字与自动复制两件事。根据你是否需要系统全局热键与纯离线环境，选择最顺手的使用方式。
        </p>
      </div>

      {/* Shortcuts Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white border border-[#E4E4E7] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold text-[#111827]">
              网页版快捷键
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("web")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              <span>返回识别工作台</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-[#F4F4F5]">
            {WEB_SHORTCUTS.map((item) => (
              <div
                key={item.keys}
                className="py-3 flex items-center justify-between gap-4 text-sm"
              >
                <span className="text-[#3F3F46]">{item.action}</span>
                <kbd className="px-2 py-1 text-xs font-mono bg-[#FAFAFA] border border-[#E4E4E7] rounded text-[#111827] whitespace-nowrap shrink-0">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white border border-[#E4E4E7] rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-base font-semibold text-[#111827]">
              Windows 本地版快捷操作
            </h2>
            <button
              type="button"
              onClick={() => onNavigate("windows")}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline whitespace-nowrap"
            >
              <span>定制并导出脚本</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="divide-y divide-[#F4F4F5]">
            <div className="py-3 flex items-center justify-between gap-4 text-sm">
              <span className="text-[#3F3F46]">全局任意窗口冻结屏幕并框选识字</span>
              <kbd className="px-2 py-1 text-xs font-mono bg-[#FAFAFA] border border-[#E4E4E7] rounded text-[#111827] whitespace-nowrap shrink-0">
                {formatHotkeyDisplay(windowsHotkey)}
              </kbd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4 text-sm">
              <span className="text-[#3F3F46]">松开鼠标左键</span>
              <span className="text-xs font-medium text-[#111827] whitespace-nowrap shrink-0">
                自动识别并复制
              </span>
            </div>
            <div className="py-3 flex items-center justify-between gap-4 text-sm">
              <span className="text-[#3F3F46]">取消本次框选</span>
              <kbd className="px-2 py-1 text-xs font-mono bg-[#FAFAFA] border border-[#E4E4E7] rounded text-[#111827] whitespace-nowrap shrink-0">
                Esc / 鼠标右键
              </kbd>
            </div>
            <div className="py-3 flex items-center justify-between gap-4 text-sm">
              <span className="text-[#3F3F46]">切换合并换行、开机自启或退出常驻</span>
              <span className="text-xs font-medium text-[#111827] whitespace-nowrap shrink-0">
                右键托盘图标
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Engine & Mode Comparison Table */}
      <div className="bg-white border border-[#E4E4E7] rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E4E4E7]">
          <h2 className="text-base font-semibold text-[#111827]">
            识别准确度与模型体积对比
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#E4E4E7] bg-[#FAFAFA] text-xs font-medium text-[#52525B]">
                <th className="py-3 px-6 whitespace-nowrap">方案</th>
                <th className="py-3 px-4 whitespace-nowrap">快捷键范围</th>
                <th className="py-3 px-4 whitespace-nowrap">模型/工具下载</th>
                <th className="py-3 px-4 whitespace-nowrap">识别准确度</th>
                <th className="py-3 px-6 whitespace-nowrap">运行方式</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F4F4F5] text-[#27272A]">
              {COMPARISON_ROWS.map((row) => (
                <tr
                  key={row.name}
                  className="hover:bg-[#FAFAFA]/70 transition-colors"
                >
                  <td className="py-3.5 px-6 font-medium text-[#111827] whitespace-nowrap">
                    {row.name}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#52525B] whitespace-nowrap">
                    {row.hotkey}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-mono tabular-nums text-[#3F3F46] whitespace-nowrap">
                    {row.download}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-[#3F3F46]">
                    {row.accuracy}
                  </td>
                  <td className="py-3.5 px-6 text-xs text-[#52525B] whitespace-nowrap">
                    {row.offline}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
