import JSZip from "jszip";
import type { OcrPreferences } from "../types/ocr";
import { generateWindowsIcoBytes } from "./icoGenerator";

export function formatHotkeyDisplay(hotkey: string): string {
  return hotkey
    .split("+")
    .filter(Boolean)
    .map((part) => {
      const lower = part.trim().toLowerCase();
      if (lower === "ctrl" || lower === "control") return "Ctrl";
      if (lower === "alt") return "Alt";
      if (lower === "shift") return "Shift";
      if (lower === "win" || lower === "meta") return "Win";
      if (lower.startsWith("f") && lower.length <= 3) return lower.toUpperCase();
      return lower.length === 1 ? lower.toUpperCase() : lower;
    })
    .join(" + ");
}

function getEnginePackageSpec(prefs: OcrPreferences) {
  if (prefs.windowsEngine === "rapidocr_openvino") {
    return {
      pipPkg: "rapidocr-openvino",
      collectFlag: "--collect-all rapidocr_openvino ",
      needsHeadlessSwap: true,
      label: "RapidOCR · Intel OpenVINO 极速版（30–80ms，与 PixPin 同级精度）",
    };
  }
  if (prefs.windowsEngine === "rapidocr") {
    return {
      pipPkg: "rapidocr-onnxruntime",
      collectFlag: "--collect-all rapidocr_onnxruntime ",
      needsHeadlessSwap: true,
      label: "RapidOCR · 通用 ONNX 版（全平台离线，与 PixPin 同级精度）",
    };
  }
  return {
    pipPkg: "winocr",
    collectFlag: "",
    needsHeadlessSwap: false,
    label: "Windows 10/11 原生 OCR（0MB 额外模型）",
  };
}

export function generateWindowsPythonScript(prefs: OcrPreferences): string {
  const engine = prefs.windowsEngine;
  const isOpenVino = engine === "rapidocr_openvino";
  const isRapidOnnx = engine === "rapidocr";
  const isRapidAny = isOpenVino || isRapidOnnx;

  const hotkey = prefs.windowsHotkey || "alt+q";
  const hotkeyDisplay = formatHotkeyDisplay(hotkey);
  const mergeDefault = prefs.windowsMergeLines ? "True" : "False";
  const notifyDefault = prefs.windowsNotify ? "True" : "False";
  const autoStartDefault = prefs.windowsAutoStart ? "True" : "False";
  const spec = getEnginePackageSpec(prefs);

  const engineImport = isOpenVino
    ? `import numpy as np\nfrom rapidocr_openvino import RapidOCR`
    : isRapidOnnx
      ? `import numpy as np\nfrom rapidocr_onnxruntime import RapidOCR`
      : `import asyncio\nimport winocr`;

  const engineInit = isOpenVino
    ? `# RapidOCR + Intel OpenVINO 极速离线推理引擎（专为 Intel 处理器优化，几十个字通常 30–80ms）
_ocr_engine = None
_ocr_lock = threading.Lock()


def get_ocr_engine():
    global _ocr_engine
    if _ocr_engine is not None:
        return _ocr_engine
    with _ocr_lock:
        if _ocr_engine is None:
            try:
                _ocr_engine = RapidOCR(
                    use_cls=False,
                    det_limit_side_len=736,
                    rec_batch_num=6,
                )
            except TypeError:
                try:
                    _ocr_engine = RapidOCR(use_cls=False)
                except TypeError:
                    _ocr_engine = RapidOCR()
    return _ocr_engine


def warmup_ocr_engine():
    try:
        engine = get_ocr_engine()
        dummy = np.full((32, 96, 3), 255, dtype=np.uint8)
        try:
            engine(dummy, use_det=True, use_cls=False, use_rec=True)
        except TypeError:
            engine(dummy)
    except Exception:
        pass


def recognize_pil_image(pil_img) -> str:
    engine = get_ocr_engine()
    w, h = pil_img.size
    if max(w, h) > 1600:
        scale = 1600.0 / max(w, h)
        pil_img = pil_img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.BILINEAR)
    img_np = np.asarray(pil_img.convert("RGB"))[:, :, ::-1]
    try:
        result, _ = engine(img_np, use_det=True, use_cls=False, use_rec=True)
    except TypeError:
        result, _ = engine(img_np)
    if not result:
        return ""
    lines = [item[1].strip() for item in result if item and len(item) >= 2 and item[1].strip()]
    return "\\n".join(lines)`
    : isRapidOnnx
      ? `# RapidOCR + ONNX Runtime（全平台离线，线程数与预热深度优化）
_ocr_engine = None
_ocr_lock = threading.Lock()


def get_ocr_engine():
    global _ocr_engine
    if _ocr_engine is not None:
        return _ocr_engine
    with _ocr_lock:
        if _ocr_engine is None:
            threads = max(2, min(4, (os.cpu_count() or 4) // 2))
            try:
                _ocr_engine = RapidOCR(
                    intra_op_num_threads=threads,
                    inter_op_num_threads=1,
                    use_cls=False,
                    det_limit_side_len=736,
                    rec_batch_num=6,
                )
            except TypeError:
                try:
                    _ocr_engine = RapidOCR(
                        intra_op_num_threads=threads,
                        inter_op_num_threads=1,
                    )
                except TypeError:
                    _ocr_engine = RapidOCR()
    return _ocr_engine


def warmup_ocr_engine():
    try:
        engine = get_ocr_engine()
        dummy = np.full((32, 96, 3), 255, dtype=np.uint8)
        try:
            engine(dummy, use_cls=False)
        except TypeError:
            engine(dummy)
    except Exception:
        pass


def recognize_pil_image(pil_img) -> str:
    engine = get_ocr_engine()
    w, h = pil_img.size
    if max(w, h) > 1600:
        scale = 1600.0 / max(w, h)
        pil_img = pil_img.resize((max(1, int(w * scale)), max(1, int(h * scale))), Image.BILINEAR)
    img_np = np.asarray(pil_img.convert("RGB"))[:, :, ::-1]
    try:
        result, _ = engine(img_np, use_cls=False)
    except TypeError:
        result, _ = engine(img_np)
    if not result:
        return ""
    lines = [item[1].strip() for item in result if item and len(item) >= 2 and item[1].strip()]
    return "\\n".join(lines)`
      : `# Windows 10/11 系统原生 WinRT OCR（零额外模型下载，并自动清理汉字间多余空格）
def _clean_winocr_cjk_spaces(text: str) -> str:
    # 清除微软原生 OCR 在中文汉字与中文标点之间插入的多余空格
    cjk_space = re.compile(r"(?<=[\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef])\\s+(?=[\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef])")
    return cjk_space.sub("", text)


def recognize_pil_image(pil_img) -> str:
    async def _run():
        try:
            res = await winocr.recognize_pil(pil_img, lang="zh-Hans-CN")
        except Exception:
            res = await winocr.recognize_pil(pil_img, lang="en")
        return res

    res = asyncio.run(_run())
    if not res:
        return ""
    raw_lines = res.get("lines", []) if isinstance(res, dict) else (getattr(res, "lines", None) or [])
    lines = []
    for line in raw_lines:
        text = line.get("text", "") if isinstance(line, dict) else getattr(line, "text", "")
        text = _clean_winocr_cjk_spaces(text.strip())
        if text:
            lines.append(text)
    return "\\n".join(lines)`;

  return `#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
轻识 SnapOCR — Windows 极简全局快捷键框选文字识别工具
功能：全局快捷键 -> 零延迟全屏框选 -> 本地离线极速识别 -> 智能合并段落换行 -> 自动写入剪贴板
引擎：${spec.label}
默认快捷键：${hotkeyDisplay}
"""

import ctypes
import os
os.environ.setdefault("OMP_NUM_THREADS", "4")
import queue
import re
import sys
import threading
import tkinter as tk
import winreg
from PIL import Image, ImageDraw, ImageGrab, ImageTk
import keyboard
import pyperclip
import pystray
${engineImport}

# ============================================================
# 基础配置（可按需修改）
# ============================================================
HOTKEY = "${hotkey}"
HOTKEY_DISPLAY = "${hotkeyDisplay}"
MERGE_LINE_BREAKS = ${mergeDefault}
SHOW_TOAST = ${notifyDefault}
AUTO_START = ${autoStartDefault}
RUN_REG_PATH = r"Software\\Microsoft\\Windows\\CurrentVersion\\Run"
RUN_REG_NAME = "SnapOCR"

# 开启 Per-Monitor 高 DPI 感知，彻底解决 Windows 125% / 150% 缩放框选偏移问题
try:
    ctypes.windll.shcore.SetProcessDpiAwareness(2)
except Exception:
    try:
        ctypes.windll.user32.SetProcessDPIAware()
    except Exception:
        pass


def get_startup_command() -> str:
    """生成开机静默启动命令（优先使用同目录带图标的 SnapOCR.exe 启动器，兼容独立打包 EXE）。"""
    if getattr(sys, "frozen", False):
        return f'"{os.path.abspath(sys.executable)}"'
    script_dir = os.path.dirname(os.path.abspath(__file__))
    launcher_exe = os.path.join(script_dir, "SnapOCR.exe")
    if os.path.exists(launcher_exe):
        return f'"{launcher_exe}"'
    python_exe = os.path.abspath(sys.executable)
    pythonw_exe = os.path.join(os.path.dirname(python_exe), "pythonw.exe")
    runner = pythonw_exe if os.path.exists(pythonw_exe) else python_exe
    script_path = os.path.abspath(__file__)
    return f'"{runner}" "{script_path}"'


def is_autostart_enabled() -> bool:
    """检查当前用户 Windows 启动项是否已注册 SnapOCR。"""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_REG_PATH, 0, winreg.KEY_READ) as key:
            val, _ = winreg.QueryValueEx(key, RUN_REG_NAME)
            return bool(val)
    except FileNotFoundError:
        return False
    except OSError:
        return False


def set_autostart(enabled: bool) -> bool:
    """写入或移除当前用户开机启动项（无需管理员权限）。"""
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_REG_PATH, 0, winreg.KEY_SET_VALUE) as key:
            if enabled:
                winreg.SetValueEx(key, RUN_REG_NAME, 0, winreg.REG_SZ, get_startup_command())
            else:
                try:
                    winreg.DeleteValue(key, RUN_REG_NAME)
                except FileNotFoundError:
                    pass
        return True
    except OSError:
        return False

${engineInit}


def smart_merge_lines(raw_text: str) -> str:
    """智能合并 PDF 与文章折行：保留真实段落、标题与列表项，连接被栏宽切断的句子。"""
    if not raw_text:
        return ""
    lines = [line.strip() for line in raw_text.splitlines()]
    paragraphs = []
    buffer = ""

    paragraph_end_re = re.compile(r'[。！？.!?：:；;…»”"）\\)]$')
    list_item_re = re.compile(r"^([•·\\-\\*]|\\d+[\\.、\\)]|[（\\(]?[一二三四五六七八九十]+[、\\.）\\)])\\s*")
    cjk_char_re = re.compile(r"[\\u4e00-\\u9fff\\u3000-\\u303f\\uff00-\\uffef]")

    for line in lines:
        if not line:
            if buffer:
                paragraphs.append(buffer)
                buffer = ""
            continue

        if not buffer:
            buffer = line
            continue

        if list_item_re.match(line) or paragraph_end_re.search(buffer):
            paragraphs.append(buffer)
            buffer = line
            continue

        if buffer.endswith("-") and line and line[0].isascii() and line[0].isalpha():
            buffer = buffer[:-1] + line
        elif cjk_char_re.search(buffer[-1]) or cjk_char_re.search(line[0]):
            buffer += line
        else:
            buffer += " " + line

    if buffer:
        paragraphs.append(buffer)
    return "\\n\\n".join(paragraphs)


def get_virtual_screen_bbox():
    """获取多显示器联合虚拟桌面坐标 (left, top, width, height)。"""
    user32 = ctypes.windll.user32
    left = user32.GetSystemMetrics(76)    # SM_XVIRTUALSCREEN
    top = user32.GetSystemMetrics(77)     # SM_YVIRTUALSCREEN
    width = user32.GetSystemMetrics(78)   # SM_CXVIRTUALSCREEN
    height = user32.GetSystemMetrics(79)  # SM_CYVIRTUALSCREEN
    return left, top, width, height


class SnapOCRApp:
    def __init__(self):
        self.root = tk.Tk()
        self.root.withdraw()
        self.cmd_queue: "queue.Queue[str]" = queue.Queue()
        self.merge_lines = MERGE_LINE_BREAKS
        self.auto_start = is_autostart_enabled()
        self.is_selecting = False
        self.tray_icon = None

    def show_toast(self, message: str, is_error: bool = False):
        if not SHOW_TOAST:
            return
        toast = tk.Toplevel(self.root)
        toast.overrideredirect(True)
        toast.attributes("-topmost", True)
        bg = "#DC2626" if is_error else "#18181B"
        frame = tk.Frame(toast, bg=bg, padx=16, pady=10)
        frame.pack()
        label = tk.Label(
            frame,
            text=message,
            fg="#FFFFFF",
            bg=bg,
            font=("Microsoft YaHei UI", 10),
        )
        label.pack()
        toast.update_idletasks()
        sw = toast.winfo_screenwidth()
        sh = toast.winfo_screenheight()
        tw = toast.winfo_width()
        th = toast.winfo_height()
        toast.geometry(f"+{sw - tw - 24}+{sh - th - 64}")
        toast.after(1800, toast.destroy)

    def copy_to_clipboard(self, text: str):
        try:
            pyperclip.copy(text)
        except Exception:
            self.root.clipboard_clear()
            self.root.clipboard_append(text)
            self.root.update()

    def start_selection(self):
        """经典高对比全屏框选：暗色外遮罩 + 选区内部原画高亮清晰显示。"""
        if self.is_selecting:
            return
        self.is_selecting = True

        left, top, width, height = get_virtual_screen_bbox()
        screenshot = ImageGrab.grab(all_screens=True)
        # 构造暗色半透明底层，选区内部直接渲染清晰原图，可读性与视觉对比度最佳
        dimmed = Image.blend(screenshot, Image.new("RGB", screenshot.size, (15, 23, 42)), alpha=0.42)

        overlay = tk.Toplevel(self.root)
        overlay.overrideredirect(True)
        overlay.attributes("-topmost", True)
        overlay.geometry(f"{width}x{height}+{left}+{top}")
        overlay.configure(cursor="crosshair")

        canvas = tk.Canvas(overlay, width=width, height=height, highlightthickness=0, bd=0)
        canvas.pack(fill="both", expand=True)

        dimmed_tk = ImageTk.PhotoImage(dimmed)
        canvas.create_image(0, 0, anchor="nw", image=dimmed_tk)

        # 顶部极简提示条
        canvas.create_rectangle(width // 2 - 190, 18, width // 2 + 190, 50, fill="#18181B", outline="")
        canvas.create_text(
            width // 2,
            34,
            text="拖拽框选文字区域，松开即自动复制 · Esc / 右键取消",
            fill="#FFFFFF",
            font=("Microsoft YaHei UI", 10),
        )

        state = {
            "start_x": 0,
            "start_y": 0,
            "rect_id": None,
            "crop_img_id": None,
            "crop_tk": None,
            "size_bg_id": None,
            "size_text_id": None,
        }

        def close_overlay():
            self.is_selecting = False
            try:
                overlay.destroy()
            except Exception:
                pass

        def on_press(event):
            state["start_x"] = event.x
            state["start_y"] = event.y

        def on_drag(event):
            x0 = min(state["start_x"], event.x)
            y0 = min(state["start_y"], event.y)
            x1 = max(state["start_x"], event.x)
            y1 = max(state["start_y"], event.y)
            if x1 - x0 < 2 or y1 - y0 < 2:
                return

            # 选区内部实时渲染未变暗的清晰原图，高亮对比选定文字
            cropped = screenshot.crop((x0, y0, x1, y1))
            state["crop_tk"] = ImageTk.PhotoImage(cropped)

            if state["crop_img_id"]:
                canvas.delete(state["crop_img_id"])
            if state["rect_id"]:
                canvas.delete(state["rect_id"])
            if state["size_bg_id"]:
                canvas.delete(state["size_bg_id"])
            if state["size_text_id"]:
                canvas.delete(state["size_text_id"])

            state["crop_img_id"] = canvas.create_image(x0, y0, anchor="nw", image=state["crop_tk"])
            state["rect_id"] = canvas.create_rectangle(x0, y0, x1, y1, outline="#2563EB", width=2)

            label_y = y0 - 26 if y0 > 32 else y0 + 6
            size_text = f"{x1 - x0} × {y1 - y0} px"
            state["size_bg_id"] = canvas.create_rectangle(x0, label_y, x0 + 96, label_y + 22, fill="#111827", outline="")
            state["size_text_id"] = canvas.create_text(
                x0 + 48,
                label_y + 11,
                text=size_text,
                fill="#FFFFFF",
                font=("Consolas", 9),
            )

        def on_release(event):
            x0 = min(state["start_x"], event.x)
            y0 = min(state["start_y"], event.y)
            x1 = max(state["start_x"], event.x)
            y1 = max(state["start_y"], event.y)
            close_overlay()

            if x1 - x0 < 10 or y1 - y0 < 10:
                return

            region = screenshot.crop((x0, y0, x1, y1))
            threading.Thread(target=self._run_ocr_worker, args=(region,), daemon=True).start()

        canvas.bind("<ButtonPress-1>", on_press)
        canvas.bind("<B1-Motion>", on_drag)
        canvas.bind("<ButtonRelease-1>", on_release)
        canvas.bind("<Button-3>", lambda _e: close_overlay())
        overlay.bind("<Escape>", lambda _e: close_overlay())
        overlay.focus_force()

        overlay._dimmed_ref = dimmed_tk  # type: ignore[attr-defined]

    def _run_ocr_worker(self, pil_region: Image.Image):
        try:
            raw_text = recognize_pil_image(pil_region)
            final_text = smart_merge_lines(raw_text) if self.merge_lines else raw_text
            if final_text.strip():
                self.root.after(0, lambda: self._on_ocr_success(final_text))
            else:
                self.root.after(0, lambda: self.show_toast("未在选区内检测到文字", is_error=True))
        except Exception as exc:
            err_msg = f"识别失败：{exc}"
            self.root.after(0, lambda: self.show_toast(err_msg[:48], is_error=True))

    def _on_ocr_success(self, text: str):
        self.copy_to_clipboard(text)
        char_count = len(re.sub(r"\\s+", "", text))
        self.show_toast(f"已自动复制 · {char_count} 字")

    def _get_resource_path(self, filename: str) -> str:
        base_dir = getattr(sys, "_MEIPASS", os.path.dirname(os.path.abspath(__file__)))
        return os.path.join(base_dir, filename)

    def _create_tray_image(self):
        ico_path = self._get_resource_path("snapocr.ico")
        if os.path.exists(ico_path):
            try:
                return Image.open(ico_path).convert("RGBA")
            except Exception:
                pass
        img = Image.new("RGBA", (64, 64), (24, 24, 27, 255))
        draw = ImageDraw.Draw(img)
        draw.line([14, 24, 14, 14, 24, 14], fill="#FFFFFF", width=4)
        draw.line([40, 14, 50, 14, 50, 24], fill="#FFFFFF", width=4)
        draw.line([14, 40, 14, 50, 24, 50], fill="#FFFFFF", width=4)
        draw.line([40, 50, 50, 50, 50, 40], fill="#FFFFFF", width=4)
        draw.line([22, 24, 42, 24], fill="#FFFFFF", width=4)
        draw.line([18, 32, 46, 32], fill="#3B82F6", width=4)
        draw.line([22, 40, 36, 40], fill="#FFFFFF", width=4)
        return img

    def _setup_tray(self):
        def toggle_merge(_icon, _item):
            self.merge_lines = not self.merge_lines

        def toggle_autostart(_icon, _item):
            target = not self.auto_start
            if set_autostart(target):
                self.auto_start = target
                msg = "已开启开机自动启动" if target else "已关闭开机自动启动"
                self.root.after(0, lambda: self.show_toast(msg))
            else:
                self.root.after(0, lambda: self.show_toast("修改开机启动项失败", is_error=True))

        def trigger_capture(_icon, _item):
            self.cmd_queue.put("capture")

        def quit_app(icon, _item):
            icon.stop()
            self.cmd_queue.put("quit")

        menu = pystray.Menu(
            pystray.MenuItem(f"框选识字 ({HOTKEY_DISPLAY})", trigger_capture, default=True),
            pystray.MenuItem(
                "智能合并段落换行",
                toggle_merge,
                checked=lambda _item: self.merge_lines,
            ),
            pystray.MenuItem(
                "开机自动启动",
                toggle_autostart,
                checked=lambda _item: self.auto_start,
            ),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("退出 轻识 SnapOCR", quit_app),
        )
        self.tray_icon = pystray.Icon("SnapOCR", self._create_tray_image(), "轻识 SnapOCR", menu)
        threading.Thread(target=self.tray_icon.run, daemon=True).start()

    def _poll_queue(self):
        try:
            while True:
                cmd = self.cmd_queue.get_nowait()
                if cmd == "capture":
                    self.start_selection()
                elif cmd == "quit":
                    try:
                        keyboard.unhook_all_hotkeys()
                    except Exception:
                        pass
                    self.root.quit()
                    return
        except queue.Empty:
            pass
        self.root.after(60, self._poll_queue)

    def run(self):
        if AUTO_START and not self.auto_start:
            if set_autostart(True):
                self.auto_start = True
        ${isRapidAny ? "# 后台静默加载并预热推理图，首次按下快捷键即可瞬时响应\n        threading.Thread(target=warmup_ocr_engine, daemon=True).start()" : "# Windows 原生 OCR 无需预热模型"}
        keyboard.add_hotkey(HOTKEY, lambda: self.cmd_queue.put("capture"))
        self._setup_tray()
        self.root.after(150, lambda: self.show_toast(f"轻识 SnapOCR 已就绪 · 按 {HOTKEY_DISPLAY} 框选"))
        self.root.after(60, self._poll_queue)
        self.root.mainloop()


if __name__ == "__main__":
    app = SnapOCRApp()
    app.run()
`;
}

/**
 * Primary fast setup script:
 * 1. Creates isolated .snapocr_venv and installs minimal OCR deps
 * 2. Uses Windows built-in .NET C# compiler (csc.exe) to compile a ~30KB native SnapOCR.exe launcher
 *    with custom snapocr.ico embedded (zero PyInstaller, zero C:\Temp unpacking!)
 * 3. Adds a Start Menu shortcut ("轻识 SnapOCR") and immediately launches the tray app
 */
export function generateWindowsFastSetupBat(prefs: OcrPreferences): string {
  const spec = getEnginePackageSpec(prefs);
  const headlessSwapStep = spec.needsHeadlessSwap
    ? `echo [2/4] 正在切换为无界面精简版 opencv-python-headless...
"%VENV_DIR%\\Scripts\\pip.exe" uninstall -y opencv-python >nul 2>nul
"%VENV_DIR%\\Scripts\\pip.exe" install --force-reinstall --no-deps opencv-python-headless -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\\Scripts\\pip.exe" install --force-reinstall --no-deps opencv-python-headless
`
    : `echo [2/4] Windows 原生引擎无需额外模型依赖，跳过此步...
`;

  const silentModeArg = prefs.windowsSilentTray ? "pythonw.exe" : "python.exe";
  const createNoWindowFlag = prefs.windowsSilentTray ? "true" : "false";

  return `@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================================
echo   轻识 SnapOCR — 一键初始化并生成 30KB 极速图标启动器 EXE
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 Python，请先从 https://www.python.org/downloads/ 安装 Python 3.10+
    echo        安装时请勾选 "Add Python to PATH"，装完后重新双击本文件即可。
    pause
    exit /b 1
)

if not exist "%~dp0snapocr.ico" (
    echo [错误] 未找到 snapocr.ico，请确认已完整解压整合包到同一文件夹。
    pause
    exit /b 1
)

set "VENV_DIR=%~dp0.snapocr_venv"
if not exist "%VENV_DIR%\\Scripts\\python.exe" (
    echo [1/4] 正在创建独立虚拟环境并安装极速识别依赖...
    python -m venv "%VENV_DIR%"
    if errorlevel 1 (
        echo [错误] 虚拟环境创建失败。
        pause
        exit /b 1
    )
) else (
    echo [1/4] 检测到已有虚拟环境，正在同步更新识别依赖...
)

"%VENV_DIR%\\Scripts\\python.exe" -m pip install --upgrade pip -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\\Scripts\\python.exe" -m pip install --upgrade pip
"%VENV_DIR%\\Scripts\\pip.exe" install pillow keyboard pyperclip pystray ${spec.pipPkg} -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\\Scripts\\pip.exe" install pillow keyboard pyperclip pystray ${spec.pipPkg}
if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
)

${headlessSwapStep}
echo [3/4] 正在用 Windows 自带编译器生成 30KB 带专属图标的 SnapOCR.exe...
set "CSC_EXE=%WINDIR%\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe"
if not exist "%CSC_EXE%" set "CSC_EXE=%WINDIR%\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe"

if not exist "%CSC_EXE%" (
    echo [提示] 未找到系统内置 csc.exe，将跳过生成 EXE，直接启动托盘程序...
    start "" "%VENV_DIR%\\Scripts\\${silentModeArg}" "%~dp0snapocr_windows.py"
    exit /b 0
)

set "CS_TMP=%~dp0_snapocr_launcher_tmp.cs"
> "%CS_TMP%" (
    echo using System;
    echo using System.Diagnostics;
    echo using System.IO;
    echo using System.Windows.Forms;
    echo static class Program {
    echo     [STAThread]
    echo     static void Main^(^) {
    echo         string baseDir = AppDomain.CurrentDomain.BaseDirectory;
    echo         string runner = Path.Combine^(baseDir, ".snapocr_venv", "Scripts", "${silentModeArg}"^);
    echo         string script = Path.Combine^(baseDir, "snapocr_windows.py"^);
    echo         if ^(!File.Exists^(runner^) ^|^| !File.Exists^(script^)^) {
    echo             MessageBox.Show^("未找到 .snapocr_venv 或 snapocr_windows.py，请先双击「01_一键配置并生成图标EXE.bat」。", "轻识 SnapOCR", MessageBoxButtons.OK, MessageBoxIcon.Warning^);
    echo             return;
    echo         }
    echo         var psi = new ProcessStartInfo {
    echo             FileName = runner,
    echo             Arguments = "\\"" + script + "\\"",
    echo             WorkingDirectory = baseDir,
    echo             UseShellExecute = false,
    echo             CreateNoWindow = ${createNoWindowFlag}
    echo         };
    echo         Process.Start^(psi^);
    echo     }
    echo }
)

"%CSC_EXE%" /nologo /codepage:65001 /target:winexe /optimize+ /win32icon:"%~dp0snapocr.ico" /reference:System.Windows.Forms.dll /out:"%~dp0SnapOCR.exe" "%CS_TMP%"
set "BUILD_ERR=%errorlevel%"
del /f /q "%CS_TMP%" >nul 2>nul

if not "%BUILD_ERR%"=="0" (
    echo [错误] 启动器 EXE 编译失败。
    pause
    exit /b 1
)

echo [4/4] 正在添加到 Windows 开始菜单并立即启动 轻识 SnapOCR...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$name = ([string][char]0x8F7B) + ([string][char]0x8BC6) + ' SnapOCR'; $ws = New-Object -ComObject WScript.Shell; $sc = $ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Programs')) ($name + '.lnk'))); $sc.TargetPath = '%~dp0SnapOCR.exe'; $sc.WorkingDirectory = '%~dp0'; $sc.IconLocation = '%~dp0snapocr.ico,0'; $sc.Description = $name; $sc.Save()" >nul 2>nul

echo.
echo ============================================================
echo   配置完成！已生成 30KB 极速图标启动器：SnapOCR.exe
echo   - 已自动添加至 Windows「开始菜单」（搜索 轻识 SnapOCR 即可找到）
echo   - 也可直接将 SnapOCR.exe 固定到任务栏或发送到桌面快捷方式
echo   - 默认全局快捷键：${formatHotkeyDisplay(prefs.windowsHotkey)}
echo   - 引擎：${spec.label}
echo   - 零 C 盘解压缓存，秒开常驻托盘！
echo ============================================================
echo.
start "" "%~dp0SnapOCR.exe"
explorer /select,"%~dp0SnapOCR.exe"
pause
`;
}

const PYINSTALLER_SLIM_EXCLUDES = [
  "unittest",
  "pydoc",
  "doctest",
  "test",
  "lib2to3",
  "idlelib",
  "turtle",
  "turtledemo",
  "matplotlib",
  "scipy",
  "pandas",
  "IPython",
  "pytest",
  "xmlrpc",
  "ftplib",
  "imaplib",
  "poplib",
  "smtplib",
  "nntplib",
  "telnetlib",
]
  .map((mod) => `--exclude-module ${mod}`)
  .join(" ");

export function generateWindowsStandaloneExeBat(prefs: OcrPreferences): string {
  const spec = getEnginePackageSpec(prefs);
  const headlessSwapStep = spec.needsHeadlessSwap
    ? `echo [2.5/4] 正在切换为无界面精简版 opencv-python-headless...
"%VENV_DIR%\\Scripts\\pip.exe" uninstall -y opencv-python >nul 2>nul
"%VENV_DIR%\\Scripts\\pip.exe" install --force-reinstall --no-deps opencv-python-headless -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\\Scripts\\pip.exe" install --force-reinstall --no-deps opencv-python-headless
`
    : "";

  return `@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

echo ============================================================
echo   轻识 SnapOCR — 可选：打包脱离 Python 的独立单文件 EXE
echo   （提示：本机日常使用更推荐 01 脚本生成的 30KB 极速启动器）
echo ============================================================
echo.

where python >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 Python，请先安装 Python 3.10+。
    pause
    exit /b 1
)

set "VENV_DIR=%~dp0.snapocr_venv"
if not exist "%VENV_DIR%\\Scripts\\python.exe" (
    echo [1/4] 正在创建独立打包环境...
    python -m venv "%VENV_DIR%"
)

echo [2/4] 正在安装识别依赖与 PyInstaller...
"%VENV_DIR%\\Scripts\\python.exe" -m pip install --upgrade pip -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\\Scripts\\python.exe" -m pip install --upgrade pip
"%VENV_DIR%\\Scripts\\pip.exe" install pillow keyboard pyperclip pystray pyinstaller ${spec.pipPkg} -i https://pypi.tuna.tsinghua.edu.cn/simple || "%VENV_DIR%\\Scripts\\pip.exe" install pillow keyboard pyperclip pystray pyinstaller ${spec.pipPkg}
if errorlevel 1 (
    echo [错误] 依赖安装失败，请检查网络后重试。
    pause
    exit /b 1
)

${headlessSwapStep}echo [3/4] 正在打包独立单文件 SnapOCR_Standalone.exe（约需 30-60 秒）...
"%VENV_DIR%\\Scripts\\pyinstaller.exe" --noconfirm --clean --noconsole --onefile --icon="snapocr.ico" --add-data "snapocr.ico;." ${spec.collectFlag}${PYINSTALLER_SLIM_EXCLUDES} --name "SnapOCR_Standalone" "snapocr_windows.py"
if errorlevel 1 (
    echo [错误] EXE 打包失败，请查看上方提示。
    pause
    exit /b 1
)

echo [4/4] 正在清理临时目录...
if exist "%~dp0dist\\SnapOCR_Standalone.exe" (
    copy /y "%~dp0dist\\SnapOCR_Standalone.exe" "%~dp0SnapOCR_Standalone.exe" >nul
)
if exist "%~dp0build" rmdir /s /q "%~dp0build"
if exist "%~dp0dist" rmdir /s /q "%~dp0dist"
if exist "%~dp0SnapOCR_Standalone.spec" del /f /q "%~dp0SnapOCR_Standalone.spec"

echo.
echo   独立单文件版打包完成：SnapOCR_Standalone.exe
echo.
explorer /select,"%~dp0SnapOCR_Standalone.exe"
pause
`;
}

export function generateReadmeTxt(prefs: OcrPreferences): string {
  const spec = getEnginePackageSpec(prefs);
  return `轻识 SnapOCR — Windows 极简本地版整合包
==================================================

当前配置：
- 全局框选快捷键：${formatHotkeyDisplay(prefs.windowsHotkey)}
- 离线识别引擎：${spec.label}
- 智能合并段落换行：${prefs.windowsMergeLines ? "默认开启" : "默认关闭"}
- 开机自动启动：${prefs.windowsAutoStart ? "默认开启" : "默认关闭（可在托盘右键菜单随时开关）"}
- 截图缓存：纯内存识别，绝不向 C 盘或任何目录写入截图图片

推荐用法（零命令 · 30KB 极速带图标启动器 · 零 C 盘解压）：
  1. 将压缩包完整解压到一个固定文件夹（例如 D:\\Tool\\SnapOCR）。
  2. 双击「01_一键配置并生成图标EXE.bat」。
  3. 约 20 秒完成依赖初始化后，会在 1 秒内用 Windows 自带编译器生成仅 ~30KB、带专属极简图标的「SnapOCR.exe」，自动添加到 Windows 开始菜单并静默启动到右下角托盘。
  4. 以后在任意界面按 ${formatHotkeyDisplay(prefs.windowsHotkey)} 框选文字，松手即自动复制！

提示：
- 使用「SnapOCR.exe」启动器时，请保留同目录的 .snapocr_venv 和 snapocr_windows.py；它启动秒开、不会每次往 C 盘 Temp 解压 100MB。
- 如果你需要把单文件拷贝给没装 Python 的其他电脑，也可以运行「02_可选_打包独立单文件EXE.bat」。
- 如后续移动了文件夹位置，右键托盘取消并重新勾选一次「开机自动启动」即可自动更新路径。
`;
}

function toWindowsCrLf(text: string): string {
  return text.replace(/\r?\n/g, "\r\n");
}

function triggerBlobDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadSnapOcrIco() {
  const bytes = await generateWindowsIcoBytes();
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: "image/x-icon" });
  triggerBlobDownload("snapocr.ico", blob);
}

export async function downloadWindowsBundleZip(prefs: OcrPreferences) {
  const zip = new JSZip();
  const folder = zip.folder("SnapOCR_Windows");
  if (!folder) {
    throw new Error("无法创建整合包目录。");
  }

  const icoBytes = await generateWindowsIcoBytes();
  const pyCode = generateWindowsPythonScript(prefs);
  const fastSetupBat = toWindowsCrLf(generateWindowsFastSetupBat(prefs));
  const standaloneBat = toWindowsCrLf(generateWindowsStandaloneExeBat(prefs));
  const readmeTxt = "\uFEFF" + toWindowsCrLf(generateReadmeTxt(prefs));

  folder.file("snapocr_windows.py", pyCode);
  folder.file("snapocr.ico", icoBytes);
  folder.file("01_一键配置并生成图标EXE.bat", fastSetupBat);
  folder.file("02_可选_打包独立单文件EXE.bat", standaloneBat);
  folder.file("使用说明.txt", readmeTxt);

  const blob = await zip.generateAsync({
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });

  triggerBlobDownload("SnapOCR_Windows_整合包.zip", blob);
}
