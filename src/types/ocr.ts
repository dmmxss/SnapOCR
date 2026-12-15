export type ActiveView = "web" | "windows" | "shortcuts";

export type WindowsEngine = "rapidocr_openvino" | "rapidocr" | "winocr";

export interface OcrPreferences {
  mergeLineBreaks: boolean;
  autoRecognizeOnPaste: boolean;
  windowsHotkey: string;
  windowsEngine: WindowsEngine;
  windowsMergeLines: boolean;
  windowsNotify: boolean;
  windowsSilentTray: boolean;
  windowsAutoStart: boolean;
}

export interface SourceImageState {
  url: string;
  width: number;
  height: number;
  label: string;
  isObjectUrl: boolean;
}

export interface NormalizedRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface OcrResultData {
  hasText: boolean;
  detectedLanguage: string;
  rawText: string;
  mergedText: string;
  elapsedMs: number;
}

export type OcrStatus = "idle" | "recognizing" | "success" | "error";

export type ClipboardStatus = "idle" | "auto_copied" | "manual_copied" | "fallback_needed";
