import { useCallback, useEffect, useRef, useState } from "react";
import { RegionCanvas } from "./components/RegionCanvas";
import { ResultPanel } from "./components/ResultPanel";
import { ShortcutsGuide } from "./components/ShortcutsGuide";
import { TopBar } from "./components/TopBar";
import { WindowsExporter } from "./components/WindowsExporter";
import type {
  ActiveView,
  ClipboardStatus,
  NormalizedRect,
  OcrPreferences,
  OcrResultData,
  OcrStatus,
  SourceImageState,
} from "./types/ocr";
import { copyTextToClipboard } from "./utils/clipboard";
import {
  captureScreenFrame,
  createSampleDocumentImage,
  cropImageToBase64,
  fileToSourceImage,
} from "./utils/imageProcessing";

const PREFS_STORAGE_KEY = "snapocr_preferences_v1";

const DEFAULT_PREFERENCES: OcrPreferences = {
  mergeLineBreaks: true,
  autoRecognizeOnPaste: true,
  windowsHotkey: "alt+q",
  windowsEngine: "rapidocr_openvino",
  windowsMergeLines: true,
  windowsNotify: true,
  windowsSilentTray: true,
  windowsAutoStart: false,
};

function loadPreferences(): OcrPreferences {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<OcrPreferences>;
    return {
      ...DEFAULT_PREFERENCES,
      ...parsed,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("web");
  const [preferences, setPreferences] = useState<OcrPreferences>(loadPreferences);

  const [sourceImage, setSourceImage] = useState<SourceImageState | null>(null);
  const [selection, setSelection] = useState<NormalizedRect | null>(null);
  const [isFullscreenSelect, setIsFullscreenSelect] = useState(false);
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureNotice, setCaptureNotice] = useState<string | null>(null);

  const [ocrStatus, setOcrStatus] = useState<OcrStatus>("idle");
  const [ocrResult, setOcrResult] = useState<OcrResultData | null>(null);
  const [textValue, setTextValue] = useState("");
  const [clipboardStatus, setClipboardStatus] = useState<ClipboardStatus>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const activeRequestIdRef = useRef(0);
  const lastCropRectRef = useRef<NormalizedRect | null>(null);

  const updatePreferences = useCallback((patch: Partial<OcrPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const replaceSourceImage = useCallback((nextImg: SourceImageState | null) => {
    setSourceImage((prev) => {
      if (prev?.isObjectUrl) {
        URL.revokeObjectURL(prev.url);
      }
      return nextImg;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (sourceImage?.isObjectUrl) {
        URL.revokeObjectURL(sourceImage.url);
      }
    };
  }, [sourceImage]);

  const performOcr = useCallback(
    async (imageUrl: string, rect: NormalizedRect | null, mergeMode: boolean) => {
      const reqId = ++activeRequestIdRef.current;
      lastCropRectRef.current = rect;
      setOcrStatus("recognizing");
      setErrorMessage(null);
      setClipboardStatus("idle");

      try {
        const { base64, mimeType } = await cropImageToBase64(imageUrl, rect);
        if (reqId !== activeRequestIdRef.current) return;

        const response = await fetch("/api/ocr", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageBase64: base64, mimeType }),
        });

        const payload = (await response.json().catch(() => ({}))) as Partial<OcrResultData> & {
          error?: string;
        };

        if (reqId !== activeRequestIdRef.current) return;

        if (!response.ok) {
          throw new Error(payload.error || `识别服务返回异常 (${response.status})`);
        }

        const resultData: OcrResultData = {
          hasText: Boolean(payload.hasText),
          detectedLanguage: payload.detectedLanguage || "未知",
          rawText: payload.rawText || "",
          mergedText: payload.mergedText || "",
          elapsedMs: typeof payload.elapsedMs === "number" ? payload.elapsedMs : 0,
        };

        const chosenText = mergeMode ? resultData.mergedText : resultData.rawText;
        setOcrResult(resultData);
        setTextValue(chosenText);
        setOcrStatus("success");

        if (chosenText.trim()) {
          const copied = await copyTextToClipboard(chosenText);
          if (reqId !== activeRequestIdRef.current) return;
          setClipboardStatus(copied ? "auto_copied" : "fallback_needed");
        } else {
          setClipboardStatus("idle");
        }
      } catch (err) {
        if (reqId !== activeRequestIdRef.current) return;
        setOcrStatus("error");
        setErrorMessage(
          err instanceof Error ? err.message : "文字识别失败，请稍后重试。"
        );
      }
    },
    []
  );

  const handleSelectRegionComplete = useCallback(
    (rect: NormalizedRect) => {
      if (!sourceImage) return;
      setSelection(rect);
      setCaptureNotice(null);
      void performOcr(sourceImage.url, rect, preferences.mergeLineBreaks);
    },
    [sourceImage, performOcr, preferences.mergeLineBreaks]
  );

  const handleCaptureScreen = useCallback(async () => {
    setActiveView("web");
    setCaptureNotice(null);
    setIsCapturing(true);
    try {
      const captured = await captureScreenFrame();
      replaceSourceImage(captured);
      setSelection(null);
      setIsFullscreenSelect(true);
    } catch (err) {
      setCaptureNotice(
        err instanceof Error
          ? err.message
          : "无法捕获屏幕，请先截图后按 Ctrl + V 粘贴。"
      );
    } finally {
      setIsCapturing(false);
    }
  }, [replaceSourceImage]);

  const handleLoadImageFile = useCallback(
    async (file: File, fromPaste: boolean) => {
      setActiveView("web");
      setCaptureNotice(null);
      try {
        const img = await fileToSourceImage(
          file,
          fromPaste ? "剪贴板截图" : file.name
        );
        replaceSourceImage(img);
        setSelection(null);

        if (fromPaste && preferences.autoRecognizeOnPaste) {
          void performOcr(img.url, null, preferences.mergeLineBreaks);
        } else {
          setOcrStatus("idle");
          setErrorMessage(null);
        }
      } catch (err) {
        setCaptureNotice(
          err instanceof Error ? err.message : "图像读取失败，请更换图片格式重试。"
        );
      }
    },
    [
      replaceSourceImage,
      preferences.autoRecognizeOnPaste,
      preferences.mergeLineBreaks,
      performOcr,
    ]
  );

  const handleLoadSample = useCallback(() => {
    setCaptureNotice(null);
    const sample = createSampleDocumentImage();
    replaceSourceImage(sample);
    setSelection(null);
    setOcrStatus("idle");
    setOcrResult(null);
    setTextValue("");
    setClipboardStatus("idle");
    setErrorMessage(null);
  }, [replaceSourceImage]);

  const handleRecognizeFullImage = useCallback(() => {
    if (!sourceImage) return;
    setSelection(null);
    void performOcr(sourceImage.url, null, preferences.mergeLineBreaks);
  }, [sourceImage, performOcr, preferences.mergeLineBreaks]);

  const handleRetry = useCallback(() => {
    if (!sourceImage) return;
    void performOcr(
      sourceImage.url,
      lastCropRectRef.current,
      preferences.mergeLineBreaks
    );
  }, [sourceImage, performOcr, preferences.mergeLineBreaks]);

  const handleToggleMergeLineBreaks = useCallback(
    async (merge: boolean) => {
      updatePreferences({ mergeLineBreaks: merge });
      if (ocrResult) {
        const nextText = merge ? ocrResult.mergedText : ocrResult.rawText;
        setTextValue(nextText);
        if (nextText.trim()) {
          const copied = await copyTextToClipboard(nextText);
          setClipboardStatus(copied ? "auto_copied" : "fallback_needed");
        }
      }
    },
    [updatePreferences, ocrResult]
  );

  const handleManualCopy = useCallback(async () => {
    if (!textValue) return;
    const copied = await copyTextToClipboard(textValue);
    setClipboardStatus(copied ? "manual_copied" : "fallback_needed");
  }, [textValue]);

  const handleClearImage = useCallback(() => {
    activeRequestIdRef.current++;
    replaceSourceImage(null);
    setSelection(null);
    setIsFullscreenSelect(false);
    setCaptureNotice(null);
    setOcrStatus("idle");
    setOcrResult(null);
    setTextValue("");
    setClipboardStatus("idle");
    setErrorMessage(null);
  }, [replaceSourceImage]);

  const handleClearResult = useCallback(() => {
    setOcrResult(null);
    setTextValue("");
    setOcrStatus("idle");
    setClipboardStatus("idle");
    setErrorMessage(null);
  }, []);

  // Global clipboard paste listener (Ctrl + V)
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.type.startsWith("image/")) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            void handleLoadImageFile(file, true);
            return;
          }
        }
      }
    };

    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [handleLoadImageFile]);

  // Global page keyboard shortcuts (Alt + S, Ctrl + Shift + C)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void handleCaptureScreen();
        return;
      }

      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        e.key.toLowerCase() === "c"
      ) {
        if (textValue) {
          e.preventDefault();
          void handleManualCopy();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleCaptureScreen, handleManualCopy, textValue]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAFAFA] text-[#111827]">
      <TopBar
        activeView={activeView}
        onChangeView={setActiveView}
        onCaptureScreen={() => void handleCaptureScreen()}
        isCapturing={isCapturing}
      />

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {activeView === "web" && (
          <div className="space-y-5">
            {/* Compact Header Row */}
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <h1 className="text-xl font-bold tracking-tight text-[#111827]">
                框选文字识别工作台
              </h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#71717A]">
                <span>Alt + S 捕获屏幕</span>
                <span aria-hidden="true">·</span>
                <span>Ctrl + V 粘贴截图</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setActiveView("windows")}
                  className="text-[#111827] hover:text-[#2563EB] underline underline-offset-4 transition-colors"
                >
                  需要全局快捷键？导出 Windows 本地版
                </button>
              </div>
            </div>

            {/* 2-Column Split Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 flex flex-col">
                <RegionCanvas
                  sourceImage={sourceImage}
                  selection={selection}
                  isRecognizing={ocrStatus === "recognizing"}
                  isFullscreenSelect={isFullscreenSelect}
                  autoRecognizeOnPaste={preferences.autoRecognizeOnPaste}
                  captureNotice={captureNotice}
                  onSelectRegionComplete={handleSelectRegionComplete}
                  onClearSelection={() => setSelection(null)}
                  onCaptureScreen={() => void handleCaptureScreen()}
                  onUploadFile={(file) => void handleLoadImageFile(file, false)}
                  onLoadSample={handleLoadSample}
                  onRecognizeFullImage={handleRecognizeFullImage}
                  onClearImage={handleClearImage}
                  onToggleAutoRecognizeOnPaste={(checked) =>
                    updatePreferences({ autoRecognizeOnPaste: checked })
                  }
                  onCloseFullscreenSelect={() => setIsFullscreenSelect(false)}
                  onDismissNotice={() => setCaptureNotice(null)}
                />
              </div>

              <div className="lg:col-span-5 flex flex-col">
                <ResultPanel
                  status={ocrStatus}
                  result={ocrResult}
                  textValue={textValue}
                  mergeLineBreaks={preferences.mergeLineBreaks}
                  clipboardStatus={clipboardStatus}
                  errorMessage={errorMessage}
                  canRetry={Boolean(sourceImage)}
                  onChangeText={(next) => {
                    setTextValue(next);
                    if (clipboardStatus !== "idle") {
                      setClipboardStatus("idle");
                    }
                  }}
                  onToggleMergeLineBreaks={(merge) =>
                    void handleToggleMergeLineBreaks(merge)
                  }
                  onCopy={() => void handleManualCopy()}
                  onRetry={handleRetry}
                  onClearResult={handleClearResult}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === "windows" && (
          <WindowsExporter
            preferences={preferences}
            onUpdatePreferences={updatePreferences}
          />
        )}

        {activeView === "shortcuts" && (
          <ShortcutsGuide
            windowsHotkey={preferences.windowsHotkey}
            onNavigate={setActiveView}
          />
        )}
      </main>

      <footer className="border-t border-[#E4E4E7] bg-white">
        <div className="max-w-[1200px] mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#71717A]">
          <span>轻识 SnapOCR · 专注框选识别与自动复制</span>
          <span>网页端截图仅用于当次识别，不做持久化留存</span>
        </div>
      </footer>
    </div>
  );
}
