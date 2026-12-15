import React, { useMemo, useState } from "react";
import { Check, Copy, Download, FolderArchive, Keyboard } from "lucide-react";
import type { OcrPreferences, WindowsEngine } from "../types/ocr";
import { copyTextToClipboard } from "../utils/clipboard";
import { createSnapOcrIconPreviewDataUrl } from "../utils/icoGenerator";
import {
  downloadSnapOcrIco,
  downloadWindowsBundleZip,
  formatHotkeyDisplay,
  generateReadmeTxt,
  generateWindowsFastSetupBat,
  generateWindowsPythonScript,
  generateWindowsStandaloneExeBat,
} from "../utils/windowsScriptGenerator";

interface WindowsExporterProps {
  preferences: OcrPreferences;
  onUpdatePreferences: (patch: Partial<OcrPreferences>) => void;
}

type PreviewTab = "guide" | "fastSetupBat" | "standaloneBat" | "python";

const HOTKEY_PRESETS = ["alt+q", "alt+x", "ctrl+shift+o", "f4"];

function eventToHotkeyString(
  e: React.KeyboardEvent<HTMLButtonElement>
): string | null {
  const ignoredKeys = new Set([
    "Control",
    "Alt",
    "Shift",
    "Meta",
    "Tab",
    "Escape",
  ]);
  if (ignoredKeys.has(e.key)) {
    return null;
  }

  const parts: string[] = [];
  if (e.ctrlKey) parts.push("ctrl");
  if (e.altKey) parts.push("alt");
  if (e.shiftKey) parts.push("shift");

  let key = e.key.toLowerCase();
  if (key === " ") key = "space";
  if (/^f([1-9]|1[0-2])$/.test(key)) {
    parts.push(key);
    return parts.join("+");
  }

  if (key.length === 1 && /[a-z0-9]/.test(key)) {
    if (parts.length === 0) {
      parts.push("alt");
    }
    parts.push(key);
    return parts.join("+");
  }

  return null;
}

export function WindowsExporter({
  preferences,
  onUpdatePreferences,
}: WindowsExporterProps) {
  const [activeTab, setActiveTab] = useState<PreviewTab>("guide");
  const [isRecordingHotkey, setIsRecordingHotkey] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [isBundlingZip, setIsBundlingZip] = useState(false);
  const [zipDone, setZipDone] = useState(false);

  const iconPreviewUrl = useMemo(() => createSnapOcrIconPreviewDataUrl(128), []);

  const pythonScript = useMemo(
    () => generateWindowsPythonScript(preferences),
    [preferences]
  );
  const fastSetupBatScript = useMemo(
    () => generateWindowsFastSetupBat(preferences),
    [preferences]
  );
  const standaloneBatScript = useMemo(
    () => generateWindowsStandaloneExeBat(preferences),
    [preferences]
  );
  const readmeText = useMemo(
    () => generateReadmeTxt(preferences),
    [preferences]
  );

  const activeCode =
    activeTab === "python"
      ? pythonScript
      : activeTab === "fastSetupBat"
        ? fastSetupBatScript
        : activeTab === "standaloneBat"
          ? standaloneBatScript
          : readmeText;

  const handleDownloadZip = async () => {
    setIsBundlingZip(true);
    try {
      await downloadWindowsBundleZip(preferences);
      setZipDone(true);
      setTimeout(() => setZipDone(false), 2400);
    } finally {
      setIsBundlingZip(false);
    }
  };

  const handleCopyCode = async () => {
    const ok = await copyTextToClipboard(activeCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    }
  };

  const handleEngineChange = (engine: WindowsEngine) => {
    onUpdatePreferences({ windowsEngine: engine });
  };

  return (
    <div className="space-y-6">
      {/* Page Intro + One-Click Bundle CTA */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#111827]">
            Windows 全局快捷键离线版
          </h1>
          <p className="mt-1.5 text-sm text-[#52525B] max-w-2xl leading-relaxed">
            采用 Intel OpenVINO 极速推理 + 1 秒生成仅{" "}
            <code className="font-mono text-xs text-[#111827]">30 KB</code>{" "}
            带专属图标启动器{" "}
            <code className="font-mono text-xs text-[#111827]">SnapOCR.exe</code>
            ：自动加入开始菜单、零 C 盘解压、松手毫秒级复制。
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleDownloadZip()}
            disabled={isBundlingZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#18181B] hover:bg-[#27272A] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
          >
            {zipDone ? (
              <Check className="w-4 h-4 text-[#4ADE80]" aria-hidden="true" />
            ) : (
              <FolderArchive className="w-4 h-4" aria-hidden="true" />
            )}
            <span>
              {isBundlingZip
                ? "正在打包整合包..."
                : zipDone
                  ? "整合包已开始下载"
                  : "一键下载整合包 (.zip)"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void downloadSnapOcrIco()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium text-[#111827] bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>单独下载 .ico</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Builder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Config Column */}
        <div className="lg:col-span-5 bg-white border border-[#E4E4E7] rounded-xl p-6 flex flex-col gap-6">
          {/* 1. Global Hotkey Recorder */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <label className="text-sm font-semibold text-[#111827]">
                01. 全局呼出快捷键
              </label>
              <span className="text-xs text-[#71717A]">任意窗口直接触发框选</span>
            </div>

            <button
              type="button"
              onClick={() => setIsRecordingHotkey(true)}
              onBlur={() => setIsRecordingHotkey(false)}
              onKeyDown={(e) => {
                if (!isRecordingHotkey) return;
                e.preventDefault();
                if (e.key === "Escape") {
                  setIsRecordingHotkey(false);
                  return;
                }
                const captured = eventToHotkeyString(e);
                if (captured) {
                  onUpdatePreferences({ windowsHotkey: captured });
                  setIsRecordingHotkey(false);
                }
              }}
              className={`w-full px-4 py-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                isRecordingHotkey
                  ? "border-[#2563EB] bg-[#2563EB]/[0.03] ring-2 ring-[#2563EB]/20"
                  : "border-[#E4E4E7] bg-[#FAFAFA] hover:border-[#D4D4D8]"
              }`}
            >
              <span className="inline-flex items-center gap-2.5">
                <Keyboard className="w-4 h-4 text-[#52525B]" aria-hidden="true" />
                <span className="font-mono text-sm font-medium text-[#111827]">
                  {isRecordingHotkey
                    ? "请按下目标组合键..."
                    : formatHotkeyDisplay(preferences.windowsHotkey)}
                </span>
              </span>
              <span className="text-xs text-[#71717A]">
                {isRecordingHotkey ? "Esc 取消" : "点击录制"}
              </span>
            </button>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className="text-xs text-[#71717A]">常用预设：</span>
              {HOTKEY_PRESETS.map((preset) => {
                const active = preferences.windowsHotkey === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onUpdatePreferences({ windowsHotkey: preset })}
                    className={`px-2.5 py-1 text-xs font-mono rounded-md border transition-colors whitespace-nowrap ${
                      active
                        ? "border-[#18181B] bg-[#18181B] text-white"
                        : "border-[#E4E4E7] bg-white text-[#52525B] hover:text-[#111827]"
                    }`}
                  >
                    {formatHotkeyDisplay(preset)}
                  </button>
                );
              })}
            </div>
          </div>

          <hr className="border-[#F4F4F5]" />

          {/* 2. Offline Engine Selection */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-sm font-semibold text-[#111827]">
                02. 离线文字识别引擎
              </span>
              <span className="text-xs text-[#71717A]">均完全离线运行</span>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => handleEngineChange("rapidocr_openvino")}
                className={`w-full p-3.5 rounded-lg border text-left transition-colors ${
                  preferences.windowsEngine === "rapidocr_openvino"
                    ? "border-[#18181B] bg-[#FAFAFA]"
                    : "border-[#E4E4E7] bg-white hover:border-[#D4D4D8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-semibold text-[#111827]">
                    RapidOCR · Intel OpenVINO（推荐）
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#2563EB] whitespace-nowrap">
                    30–80ms 极速
                  </span>
                </div>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  与 PixPin 同源高精度中文模型 + Intel 官方推理加速，酷睿处理器下几十个字瞬出。
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleEngineChange("rapidocr")}
                className={`w-full p-3.5 rounded-lg border text-left transition-colors ${
                  preferences.windowsEngine === "rapidocr"
                    ? "border-[#18181B] bg-[#FAFAFA]"
                    : "border-[#E4E4E7] bg-white hover:border-[#D4D4D8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-semibold text-[#111827]">
                    RapidOCR · 通用 ONNX 版
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#52525B] whitespace-nowrap">
                    全平台通用
                  </span>
                </div>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  兼容 AMD 与 Intel 全平台 CPU，已内置线程数限流与启动预热优化，保持最高精度。
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleEngineChange("winocr")}
                className={`w-full p-3.5 rounded-lg border text-left transition-colors ${
                  preferences.windowsEngine === "winocr"
                    ? "border-[#18181B] bg-[#FAFAFA]"
                    : "border-[#E4E4E7] bg-white hover:border-[#D4D4D8]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-semibold text-[#111827]">
                    Windows 10/11 原生 OCR
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#52525B] whitespace-nowrap">
                    0 MB 模型
                  </span>
                </div>
                <p className="text-xs text-[#52525B] leading-relaxed">
                  调用系统内置引擎（已自动清除汉字间多余空格），体积最小但汉字精度略低于 RapidOCR。
                </p>
              </button>
            </div>
          </div>

          <hr className="border-[#F4F4F5]" />

          {/* 3. Post-processing & Behavior */}
          <div className="space-y-3">
            <span className="block text-sm font-semibold text-[#111827]">
              03. 行为与后处理
            </span>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.windowsMergeLines}
                onChange={(e) =>
                  onUpdatePreferences({ windowsMergeLines: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-[#D4D4D8] accent-[#18181B]"
              />
              <span className="text-xs leading-relaxed">
                <span className="block font-medium text-[#111827]">
                  默认开启智能合并段落换行
                </span>
                <span className="text-[#71717A]">
                  自动拼接 PDF 与网页折行，托盘右键菜单可随时开关。
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.windowsNotify}
                onChange={(e) =>
                  onUpdatePreferences({ windowsNotify: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-[#D4D4D8] accent-[#18181B]"
              />
              <span className="text-xs leading-relaxed">
                <span className="block font-medium text-[#111827]">
                  复制成功后在屏幕右下角弹出 1.8 秒轻提示
                </span>
                <span className="text-[#71717A]">
                  不抢占焦点，即时确认已复制字数。
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.windowsSilentTray}
                onChange={(e) =>
                  onUpdatePreferences({ windowsSilentTray: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-[#D4D4D8] accent-[#18181B]"
              />
              <span className="text-xs leading-relaxed">
                <span className="block font-medium text-[#111827]">
                  静默后台托盘运行（隐藏黑色命令行窗口）
                </span>
                <span className="text-[#71717A]">
                  双击 30KB 图标启动器直接静默驻留系统托盘。
                </span>
              </span>
            </label>

            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={preferences.windowsAutoStart}
                onChange={(e) =>
                  onUpdatePreferences({ windowsAutoStart: e.target.checked })
                }
                className="mt-0.5 w-4 h-4 rounded border-[#D4D4D8] accent-[#18181B]"
              />
              <span className="text-xs leading-relaxed">
                <span className="block font-medium text-[#111827]">
                  开机自动启动（随 Windows 登录静默运行）
                </span>
                <span className="text-[#71717A]">
                  自动关联带图标的 SnapOCR.exe，无需管理员权限，托盘右键随时开关。
                </span>
              </span>
            </label>
          </div>

          <hr className="border-[#F4F4F5]" />

          {/* 4. Custom EXE Icon Preview */}
          <div className="flex items-center gap-4">
            <img
              src={iconPreviewUrl}
              alt="SnapOCR.exe 专属极简图标预览"
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-xl shrink-0 border border-[#E4E4E7]"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#111827]">
                30 KB 极速图标启动器 SnapOCR.exe
              </p>
              <p className="text-xs text-[#71717A] mt-0.5">
                内置 16–256px 多尺寸 snapocr.ico，支持开始菜单、任务栏固定与系统托盘。
              </p>
            </div>
          </div>
        </div>

        {/* Right Live Preview Column */}
        <div className="lg:col-span-7 bg-white border border-[#E4E4E7] rounded-xl overflow-hidden flex flex-col">
          {/* Tabs + Copy Action */}
          <div className="px-4 py-2.5 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="整合包内容预览"
              className="inline-flex items-center p-0.5 bg-[#F4F4F5] rounded-lg overflow-x-auto"
            >
              {(
                [
                  { id: "guide", label: "整合包说明" },
                  { id: "fastSetupBat", label: "01_生成30KB启动器.bat" },
                  { id: "python", label: "snapocr_windows.py" },
                  { id: "standaloneBat", label: "02_独立单文件.bat" },
                ] as { id: PreviewTab; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    activeTab === tab.id
                      ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                      : "text-[#52525B] hover:text-[#111827]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {activeTab !== "guide" && (
              <button
                type="button"
                onClick={() => void handleCopyCode()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111827] bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] rounded-md transition-colors whitespace-nowrap"
              >
                {copiedCode ? (
                  <>
                    <Check
                      className="w-3.5 h-3.5 text-[#15803D]"
                      aria-hidden="true"
                    />
                    <span>已复制</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>复制此文件</span>
                  </>
                )}
              </button>
            )}
          </div>

          {/* Preview Body */}
          {activeTab === "guide" ? (
            <div className="p-6 space-y-6 text-sm text-[#27272A] leading-relaxed overflow-y-auto max-h-[720px]">
              <div>
                <h2 className="text-base font-semibold text-[#111827] mb-3">
                  推荐用法：1 秒生成 30 KB 极速图标启动器（零 C 盘解压）
                </h2>
                <ol className="space-y-3 list-decimal list-inside text-sm text-[#3F3F46]">
                  <li>
                    点击右上角「一键下载整合包 (.zip)」，解压到一个固定文件夹（例如{" "}
                    <code className="px-1.5 py-0.5 bg-[#F4F4F5] rounded font-mono text-xs text-[#111827]">
                      D:\Tool\SnapOCR
                    </code>
                    ，若此前有旧环境，建议先清空旧文件夹再解压）。
                  </li>
                  <li>
                    双击{" "}
                    <code className="px-1.5 py-0.5 bg-[#F4F4F5] rounded font-mono text-xs text-[#111827]">
                      01_一键配置并生成图标EXE.bat
                    </code>
                    ：首次自动安装选定的极速识别引擎，并用 Windows 系统自带编译器在 1 秒内生成仅{" "}
                    <strong className="font-semibold text-[#111827]">约 30 KB</strong>{" "}
                    的带图标{" "}
                    <code className="px-1.5 py-0.5 bg-[#F4F4F5] rounded font-mono text-xs text-[#111827]">
                      SnapOCR.exe
                    </code>
                    ，自动加入 Windows「开始菜单」并直接启动到系统托盘。
                  </li>
                  <li>
                    以后在任意窗口按{" "}
                    <kbd className="px-1.5 py-0.5 bg-[#F4F4F5] border border-[#E4E4E7] rounded font-mono text-xs text-[#111827]">
                      {formatHotkeyDisplay(preferences.windowsHotkey)}
                    </kbd>{" "}
                    零延迟框选，松手瞬时复制；右键右下角托盘图标可随时开关「智能合并段落换行」与「开机自动启动」。
                  </li>
                </ol>
              </div>

              <hr className="border-[#E4E4E7]" />

              <div>
                <h3 className="text-sm font-semibold text-[#111827] mb-2.5">
                  整合包内包含的 5 个文件
                </h3>
                <div className="divide-y divide-[#F4F4F5] text-xs">
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <span className="font-mono font-medium text-[#111827] whitespace-nowrap">
                      01_一键配置并生成图标EXE.bat
                    </span>
                    <span className="text-[#52525B] text-right">
                      推荐：自动装引擎 + 1 秒生成 30KB 带图标启动器 + 加入开始菜单
                    </span>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <span className="font-mono font-medium text-[#111827] whitespace-nowrap">
                      snapocr_windows.py
                    </span>
                    <span className="text-[#52525B] text-right">
                      核心程序（OpenVINO 加速、零延迟全屏框选、纯内存截图、开机自启）
                    </span>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <span className="font-mono font-medium text-[#111827] whitespace-nowrap">
                      snapocr.ico
                    </span>
                    <span className="text-[#52525B] text-right">
                      多尺寸 Windows 专属极简图标（16–256px）
                    </span>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <span className="font-mono font-medium text-[#111827] whitespace-nowrap">
                      02_可选_打包独立单文件EXE.bat
                    </span>
                    <span className="text-[#52525B] text-right">
                      仅当需要拷贝到无 Python 电脑时才用（生成独立单文件版）
                    </span>
                  </div>
                  <div className="py-2.5 flex items-baseline justify-between gap-4">
                    <span className="font-mono font-medium text-[#111827] whitespace-nowrap">
                      使用说明.txt
                    </span>
                    <span className="text-[#52525B] text-right">
                      当前配置快照与操作指引
                    </span>
                  </div>
                </div>
              </div>

              <hr className="border-[#E4E4E7]" />

              <div className="text-xs text-[#52525B] space-y-1.5">
                <p className="font-medium text-[#111827]">
                  为什么 30 KB 启动器比 100 MB 单文件 EXE 体验更好？
                </p>
                <p>
                  独立单文件 EXE 每次开机都需要把上百兆依赖重新解压到 C 盘 Temp 临时目录再运行；而 30 KB 启动器直接调用同目录下的独立虚拟环境，启动秒开、零 C 盘解压写入、且同样具备专属图标、开始菜单检索、任务栏固定和开机自启能力。
                </p>
              </div>
            </div>
          ) : (
            <div className="flex-1 bg-[#FAFAFA] overflow-auto max-h-[720px]">
              <pre className="p-5 text-xs font-mono leading-[1.65] text-[#18181B] whitespace-pre overflow-x-auto">
                <code>{activeCode}</code>
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
