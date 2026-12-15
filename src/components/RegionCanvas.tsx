import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FileText,
  ImagePlus,
  Maximize2,
  ScanText,
  Trash2,
  X,
} from "lucide-react";
import type { NormalizedRect, SourceImageState } from "../types/ocr";

interface RegionCanvasProps {
  sourceImage: SourceImageState | null;
  selection: NormalizedRect | null;
  isRecognizing: boolean;
  isFullscreenSelect: boolean;
  autoRecognizeOnPaste: boolean;
  captureNotice: string | null;
  onSelectRegionComplete: (rect: NormalizedRect) => void;
  onClearSelection: () => void;
  onCaptureScreen: () => void;
  onUploadFile: (file: File) => void;
  onLoadSample: () => void;
  onRecognizeFullImage: () => void;
  onClearImage: () => void;
  onToggleAutoRecognizeOnPaste: (checked: boolean) => void;
  onCloseFullscreenSelect: () => void;
  onDismissNotice: () => void;
}

interface DragOrigin {
  x: number;
  y: number;
}

export function RegionCanvas({
  sourceImage,
  selection,
  isRecognizing,
  isFullscreenSelect,
  autoRecognizeOnPaste,
  captureNotice,
  onSelectRegionComplete,
  onClearSelection,
  onCaptureScreen,
  onUploadFile,
  onLoadSample,
  onRecognizeFullImage,
  onClearImage,
  onToggleAutoRecognizeOnPaste,
  onCloseFullscreenSelect,
  onDismissNotice,
}: RegionCanvasProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const inlineStageRef = useRef<HTMLDivElement>(null);
  const fullscreenStageRef = useRef<HTMLDivElement>(null);

  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [dragOrigin, setDragOrigin] = useState<DragOrigin | null>(null);
  const [draftRect, setDraftRect] = useState<NormalizedRect | null>(null);

  const activeRect = draftRect ?? selection;

  const getRelativePoint = (
    e: React.PointerEvent<HTMLDivElement>,
    container: HTMLDivElement | null
  ): DragOrigin | null => {
    if (!container) return null;
    const bounds = container.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    const x = Math.min(1, Math.max(0, (e.clientX - bounds.left) / bounds.width));
    const y = Math.min(1, Math.max(0, (e.clientY - bounds.top) / bounds.height));
    return { x, y };
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    container: HTMLDivElement | null
  ) => {
    if (e.button !== 0 || !sourceImage) return;
    const pt = getRelativePoint(e, container);
    if (!pt) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragOrigin(pt);
    setDraftRect({ x: pt.x, y: pt.y, width: 0, height: 0 });
  };

  const handlePointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    container: HTMLDivElement | null
  ) => {
    if (!dragOrigin) return;
    const pt = getRelativePoint(e, container);
    if (!pt) return;
    const x = Math.min(dragOrigin.x, pt.x);
    const y = Math.min(dragOrigin.y, pt.y);
    const width = Math.abs(pt.x - dragOrigin.x);
    const height = Math.abs(pt.y - dragOrigin.y);
    setDraftRect({ x, y, width, height });
  };

  const finishDrag = useCallback(
    (finalRect: NormalizedRect | null) => {
      setDragOrigin(null);
      setDraftRect(null);
      if (!finalRect || !sourceImage) return;

      const pxW = finalRect.width * sourceImage.width;
      const pxH = finalRect.height * sourceImage.height;
      if (pxW >= 12 && pxH >= 12) {
        onSelectRegionComplete(finalRect);
        if (isFullscreenSelect) {
          onCloseFullscreenSelect();
        }
      } else {
        onClearSelection();
      }
    },
    [
      sourceImage,
      onSelectRegionComplete,
      onClearSelection,
      isFullscreenSelect,
      onCloseFullscreenSelect,
    ]
  );

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOrigin) return;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    finishDrag(draftRect);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (dragOrigin) {
          setDragOrigin(null);
          setDraftRect(null);
        } else if (isFullscreenSelect) {
          onCloseFullscreenSelect();
        } else if (selection) {
          onClearSelection();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [dragOrigin, isFullscreenSelect, selection, onCloseFullscreenSelect, onClearSelection]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = "";
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingFile(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onUploadFile(file);
    }
  };

  const renderSelectionOverlay = (rect: NormalizedRect | null) => {
    if (!rect || !sourceImage || (rect.width <= 0 && rect.height <= 0)) {
      return null;
    }

    const leftPct = `${rect.x * 100}%`;
    const topPct = `${rect.y * 100}%`;
    const widthPct = `${rect.width * 100}%`;
    const heightPct = `${rect.height * 100}%`;
    const pxW = Math.round(rect.width * sourceImage.width);
    const pxH = Math.round(rect.height * sourceImage.height);
    const showLabelAbove = rect.y > 0.08;

    return (
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Four-edge precision scrim leaving the selected window crystal clear */}
        <div
          className="absolute inset-x-0 top-0 bg-[#0F172A]/45"
          style={{ height: topPct }}
        />
        <div
          className="absolute inset-x-0 bottom-0 bg-[#0F172A]/45"
          style={{ top: `${(rect.y + rect.height) * 100}%` }}
        />
        <div
          className="absolute left-0 bg-[#0F172A]/45"
          style={{ top: topPct, height: heightPct, width: leftPct }}
        />
        <div
          className="absolute right-0 bg-[#0F172A]/45"
          style={{
            top: topPct,
            height: heightPct,
            left: `${(rect.x + rect.width) * 100}%`,
          }}
        />

        {/* Razor-sharp selection box */}
        <div
          className="absolute border-[1.5px] border-[#2563EB]"
          style={{
            left: leftPct,
            top: topPct,
            width: widthPct,
            height: heightPct,
          }}
        >
          {/* Corner anchor points */}
          <span className="absolute -top-1 -left-1 w-2 h-2 bg-white border-[1.5px] border-[#2563EB]" />
          <span className="absolute -top-1 -right-1 w-2 h-2 bg-white border-[1.5px] border-[#2563EB]" />
          <span className="absolute -bottom-1 -left-1 w-2 h-2 bg-white border-[1.5px] border-[#2563EB]" />
          <span className="absolute -bottom-1 -right-1 w-2 h-2 bg-white border-[1.5px] border-[#2563EB]" />

          {/* Dimension readout */}
          <div
            className={`absolute left-0 px-2 py-0.5 bg-[#111827] text-white text-[11px] font-mono tabular-nums rounded whitespace-nowrap ${
              showLabelAbove ? "-top-7" : "top-1.5 left-1.5"
            }`}
          >
            {pxW} × {pxH} px
          </div>

          {isRecognizing && !dragOrigin && (
            <div className="absolute inset-0 bg-[#2563EB]/10 animate-pulse" />
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <section
        aria-label="图像与选区画布"
        className={`flex flex-col bg-white border rounded-xl overflow-hidden transition-colors duration-150 ${
          isDraggingFile ? "border-[#2563EB] bg-[#2563EB]/[0.02]" : "border-[#E4E4E7]"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDraggingFile(true);
        }}
        onDragLeave={() => setIsDraggingFile(false)}
        onDrop={handleDrop}
      >
        {/* Canvas Toolbar */}
        <div className="px-4 py-3 border-b border-[#E4E4E7] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#52525B] min-w-0">
            <span className="font-medium text-[#111827] whitespace-nowrap">选区画布</span>
            {sourceImage ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[200px]">{sourceImage.label}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums whitespace-nowrap">
                  {sourceImage.width} × {sourceImage.height}
                </span>
              </>
            ) : (
              <>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">支持屏幕捕获、Ctrl + V 粘贴或拖入图片</span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs text-[#52525B] cursor-pointer select-none whitespace-nowrap">
              <input
                type="checkbox"
                checked={autoRecognizeOnPaste}
                onChange={(e) => onToggleAutoRecognizeOnPaste(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-[#D4D4D8] accent-[#18181B]"
              />
              <span>粘贴即识别</span>
            </label>

            {sourceImage && (
              <>
                <span className="h-3.5 w-px bg-[#E4E4E7]" aria-hidden="true" />
                <button
                  type="button"
                  onClick={onRecognizeFullImage}
                  disabled={isRecognizing}
                  className="text-xs font-medium text-[#111827] hover:text-[#2563EB] disabled:opacity-50 transition-colors whitespace-nowrap"
                >
                  识别整图
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-[#52525B] hover:text-[#111827] transition-colors whitespace-nowrap"
                >
                  更换图片
                </button>
                <button
                  type="button"
                  onClick={onClearImage}
                  aria-label="清空当前画布"
                  className="inline-flex items-center text-[#71717A] hover:text-[#DC2626] transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </>
            )}
          </div>
        </div>

        {/* Optional Capture Notice */}
        {captureNotice && (
          <div className="px-4 py-2.5 bg-[#F4F4F5] border-b border-[#E4E4E7] flex items-center justify-between gap-3 text-xs text-[#3F3F46]">
            <span>{captureNotice}</span>
            <button
              type="button"
              onClick={onDismissNotice}
              aria-label="关闭提示"
              className="text-[#71717A] hover:text-[#111827] shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        {/* Main Canvas Stage */}
        <div className="flex-1 min-h-[460px] lg:min-h-[540px] p-5 flex items-center justify-center bg-[#FAFAFA]/60">
          {!sourceImage ? (
            <div className="w-full max-w-md py-10 px-4 text-center flex flex-col items-center">
              <div className="w-12 h-12 rounded-xl bg-white border border-[#E4E4E7] flex items-center justify-center text-[#18181B] mb-5">
                <ScanText className="w-5 h-5" aria-hidden="true" />
              </div>

              <h2 className="text-lg font-semibold text-[#111827] tracking-tight mb-2">
                框选任意文字，松手即自动复制
              </h2>
              <p className="text-sm text-[#52525B] leading-relaxed mb-7">
                按下{" "}
                <kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-[#E4E4E7] rounded text-[#111827]">
                  Alt + S
                </kbd>{" "}
                捕获屏幕区域，或在其他窗口截图后直接按{" "}
                <kbd className="px-1.5 py-0.5 text-xs font-mono bg-white border border-[#E4E4E7] rounded text-[#111827]">
                  Ctrl + V
                </kbd>{" "}
                粘贴。
              </p>

              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onCaptureScreen}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#18181B] hover:bg-[#27272A] rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
                >
                  <Maximize2 className="w-4 h-4" aria-hidden="true" />
                  <span>捕获屏幕选区</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#111827] bg-white hover:bg-[#F4F4F5] border border-[#E4E4E7] rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  <span>选择图片</span>
                </button>

                <button
                  type="button"
                  onClick={onLoadSample}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#52525B] hover:text-[#111827] hover:bg-[#F4F4F5] rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  <FileText className="w-4 h-4" aria-hidden="true" />
                  <span>载入示例样图</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center gap-3">
              <div
                ref={inlineStageRef}
                onPointerDown={(e) => handlePointerDown(e, inlineStageRef.current)}
                onPointerMove={(e) => handlePointerMove(e, inlineStageRef.current)}
                onPointerUp={handlePointerUp}
                className="relative inline-block max-w-full max-h-[480px] select-none touch-none cursor-crosshair border border-[#E4E4E7] bg-white overflow-hidden"
              >
                <img
                  src={sourceImage.url}
                  alt={sourceImage.label}
                  draggable={false}
                  referrerPolicy="no-referrer"
                  className="block max-w-full max-h-[480px] w-auto h-auto object-contain pointer-events-none select-none"
                />
                {renderSelectionOverlay(activeRect)}
              </div>

              <p className="text-xs text-[#71717A] text-center">
                在图片上按住鼠标左键拖拽框选文字区域，松开后自动识别并写入剪贴板 · 按 Esc 取消选区
              </p>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          onChange={handleFileChange}
          className="hidden"
        />
      </section>

      {/* Full-Viewport Immersive Selection Overlay after Screen Capture */}
      {isFullscreenSelect && sourceImage && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="全屏框选文字区域"
          className="fixed inset-0 z-50 bg-[#09090B]/92 flex flex-col items-center justify-center p-4 sm:p-6"
        >
          <div className="mb-3 px-4 py-2 bg-[#18181B] border border-white/10 rounded-lg text-xs text-white/90 flex items-center gap-4">
            <span>拖拽框选需要识别的文字，松开即自动复制</span>
            <span aria-hidden="true" className="text-white/30">
              ·
            </span>
            <button
              type="button"
              onClick={onCloseFullscreenSelect}
              className="text-white/75 hover:text-white underline underline-offset-2 whitespace-nowrap"
            >
              按 Esc 退出全屏
            </button>
          </div>

          <div
            ref={fullscreenStageRef}
            onPointerDown={(e) => handlePointerDown(e, fullscreenStageRef.current)}
            onPointerMove={(e) => handlePointerMove(e, fullscreenStageRef.current)}
            onPointerUp={handlePointerUp}
            className="relative max-w-full max-h-[calc(100vh-96px)] select-none touch-none cursor-crosshair overflow-hidden border border-white/15"
          >
            <img
              src={sourceImage.url}
              alt="捕获的屏幕画面"
              draggable={false}
              referrerPolicy="no-referrer"
              className="block max-w-full max-h-[calc(100vh-96px)] w-auto h-auto object-contain pointer-events-none select-none"
            />
            {renderSelectionOverlay(draftRect)}
          </div>
        </div>
      )}
    </>
  );
}
