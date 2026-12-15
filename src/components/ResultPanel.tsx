import { AlertCircle, Check, Copy, RotateCcw, Trash2 } from "lucide-react";
import type {
  ClipboardStatus,
  OcrResultData,
  OcrStatus,
} from "../types/ocr";

interface ResultPanelProps {
  status: OcrStatus;
  result: OcrResultData | null;
  textValue: string;
  mergeLineBreaks: boolean;
  clipboardStatus: ClipboardStatus;
  errorMessage: string | null;
  canRetry: boolean;
  onChangeText: (next: string) => void;
  onToggleMergeLineBreaks: (merge: boolean) => void;
  onCopy: () => void;
  onRetry: () => void;
  onClearResult: () => void;
}

export function ResultPanel({
  status,
  result,
  textValue,
  mergeLineBreaks,
  clipboardStatus,
  errorMessage,
  canRetry,
  onChangeText,
  onToggleMergeLineBreaks,
  onCopy,
  onRetry,
  onClearResult,
}: ResultPanelProps) {
  const trimmedCharCount = textValue.replace(/\s+/g, "").length;
  const totalLineCount = textValue ? textValue.split(/\r?\n/).length : 0;

  return (
    <section
      aria-label="识别结果与自动复制控制"
      className="flex flex-col bg-white border border-[#E4E4E7] rounded-xl overflow-hidden"
    >
      {/* Top Format Switcher Bar */}
      <div className="px-4 py-2.5 border-b border-[#E4E4E7] flex items-center justify-between gap-3">
        <span className="text-xs font-medium text-[#111827] whitespace-nowrap">
          识别结果
        </span>

        {/* Functional Segmented Control */}
        <div
          role="tablist"
          aria-label="换行处理模式"
          className="inline-flex items-center p-0.5 bg-[#F4F4F5] rounded-lg shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mergeLineBreaks}
            onClick={() => onToggleMergeLineBreaks(true)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              mergeLineBreaks
                ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-[#52525B] hover:text-[#111827]"
            }`}
          >
            智能合并换行
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!mergeLineBreaks}
            onClick={() => onToggleMergeLineBreaks(false)}
            className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
              !mergeLineBreaks
                ? "bg-white text-[#111827] shadow-[0_1px_2px_rgba(0,0,0,0.06)]"
                : "text-[#52525B] hover:text-[#111827]"
            }`}
          >
            保留原始换行
          </button>
        </div>
      </div>

      {/* Unboxed Status & Metadata Line (Zero Pills) */}
      <div className="px-4 py-2.5 border-b border-[#F4F4F5] min-h-[38px] flex items-center justify-between gap-3 text-xs">
        {status === "recognizing" ? (
          <span className="text-[#2563EB] font-medium">正在高精度识别选区文字...</span>
        ) : status === "error" ? (
          <span className="inline-flex items-center gap-1.5 text-[#DC2626] font-medium">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>识别未能完成</span>
          </span>
        ) : clipboardStatus === "auto_copied" ? (
          <span className="inline-flex items-center gap-1.5 text-[#15803D] font-medium">
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>已自动复制到剪贴板</span>
          </span>
        ) : clipboardStatus === "manual_copied" ? (
          <span className="inline-flex items-center gap-1.5 text-[#15803D] font-medium">
            <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>已复制到剪贴板</span>
          </span>
        ) : clipboardStatus === "fallback_needed" ? (
          <span className="text-[#B45309] font-medium">
            浏览器限制自动写入，请点击下方复制或按 Ctrl + Shift + C
          </span>
        ) : (
          <span className="text-[#71717A]">识别完成后将自动写入剪贴板</span>
        )}

        {result && status === "success" && (
          <div className="flex items-center gap-2 text-[#71717A] font-mono tabular-nums shrink-0">
            <span>{trimmedCharCount} 字</span>
            <span aria-hidden="true">·</span>
            <span>{totalLineCount} 行</span>
            <span aria-hidden="true">·</span>
            <span>{(result.elapsedMs / 1000).toFixed(2)}s</span>
          </div>
        )}
      </div>

      {/* Main Output Body */}
      <div className="flex-1 min-h-[360px] lg:min-h-[420px] flex flex-col">
        {status === "recognizing" ? (
          <div className="p-5 space-y-3.5" aria-busy="true" aria-live="polite">
            <div className="h-4 w-11/12 bg-[#F4F4F5] rounded animate-pulse" />
            <div className="h-4 w-full bg-[#F4F4F5] rounded animate-pulse" />
            <div className="h-4 w-4/5 bg-[#F4F4F5] rounded animate-pulse" />
            <div className="h-4 w-9/12 bg-[#F4F4F5] rounded animate-pulse pt-2" />
            <div className="h-4 w-10/12 bg-[#F4F4F5] rounded animate-pulse" />
            <div className="h-4 w-2/3 bg-[#F4F4F5] rounded animate-pulse" />
          </div>
        ) : status === "error" ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
            <AlertCircle
              className="w-8 h-8 text-[#DC2626] mb-3"
              aria-hidden="true"
            />
            <p className="text-sm font-medium text-[#111827] mb-1.5">
              文字识别遇到问题
            </p>
            <p className="text-xs text-[#52525B] max-w-xs leading-relaxed mb-5">
              {errorMessage || "请检查网络连接后重新尝试。"}
            </p>
            {canRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-lg transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>重试识别</span>
              </button>
            )}
          </div>
        ) : status === "success" && result && !result.hasText && !textValue ? (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-[#111827] mb-1">
              当前选区内未检测到可识别文字
            </p>
            <p className="text-xs text-[#71717A] max-w-xs leading-relaxed">
              请在左侧画布重新框选包含清晰文字的区域，或放大原图后再次尝试。
            </p>
          </div>
        ) : textValue || status === "success" ? (
          <textarea
            value={textValue}
            onChange={(e) => onChangeText(e.target.value)}
            aria-label="识别出的文字内容"
            placeholder="识别后的文字将显示在这里，你可以直接微调内容..."
            className="flex-1 w-full resize-none p-5 text-[15px] leading-[1.7] text-[#111827] bg-white focus:outline-none"
          />
        ) : (
          <div className="flex-1 p-6 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-[#3F3F46] mb-1.5">
              等待框选或粘贴截图
            </p>
            <p className="text-xs text-[#71717A] max-w-[260px] leading-relaxed">
              在左侧完成框选后，文字会第一时间显示于此并自动复制；顶部可随时在「智能合并换行」与「保留原始换行」间无损切换。
            </p>
          </div>
        )}
      </div>

      {/* Bottom Action Bar */}
      <div className="px-4 py-3 border-t border-[#E4E4E7] bg-[#FAFAFA]/70 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {canRetry && (
            <button
              type="button"
              onClick={onRetry}
              disabled={status === "recognizing"}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] hover:text-[#111827] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>重新识别</span>
            </button>
          )}
          {textValue && (
            <button
              type="button"
              onClick={onClearResult}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#71717A] hover:text-[#DC2626] transition-colors whitespace-nowrap"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>清空</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onCopy}
          disabled={!textValue}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#18181B] hover:bg-[#27272A] disabled:bg-[#D4D4D8] disabled:text-[#71717A] rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          {clipboardStatus === "manual_copied" ||
          clipboardStatus === "auto_copied" ? (
            <Check className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <span>复制文本</span>
          <span className="hidden sm:inline text-[11px] text-white/60 font-mono">
            Ctrl+Shift+C
          </span>
        </button>
      </div>
    </section>
  );
}
