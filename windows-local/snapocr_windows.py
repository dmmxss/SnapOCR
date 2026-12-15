#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
轻识 SnapOCR — Windows 极简全局快捷键框选文字识别工具
功能：全局快捷键 -> 零延迟全屏框选 -> 本地离线极速识别 -> 智能合并段落换行 -> 自动写入剪贴板
引擎：RapidOCR · Intel OpenVINO 极速版（30–80ms，与 PixPin 同级精度）
默认快捷键：Alt + Q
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
import numpy as np
from rapidocr_openvino import RapidOCR

# ============================================================
# 基础配置（可按需修改）
# ============================================================
HOTKEY = "alt+q"
HOTKEY_DISPLAY = "Alt + Q"
MERGE_LINE_BREAKS = True
SHOW_TOAST = True
AUTO_START = False
RUN_REG_PATH = r"Software\Microsoft\Windows\CurrentVersion\Run"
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

# RapidOCR + Intel OpenVINO 极速离线推理引擎（专为 Intel 处理器优化，几十个字通常 30–80ms）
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
    return "\n".join(lines)


def smart_merge_lines(raw_text: str) -> str:
    """智能合并 PDF 与文章折行：保留真实段落、标题与列表项，连接被栏宽切断的句子。"""
    if not raw_text:
        return ""
    lines = [line.strip() for line in raw_text.splitlines()]
    paragraphs = []
    buffer = ""

    paragraph_end_re = re.compile(r'[。！？.!?：:；;…»”"）\)]$')
    list_item_re = re.compile(r"^([•·\-\*]|\d+[\.、\)]|[（\(]?[一二三四五六七八九十]+[、\.）\)])\s*")
    cjk_char_re = re.compile(r"[\u4e00-\u9fff\u3000-\u303f\uff00-\uffef]")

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
    return "\n\n".join(paragraphs)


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
        char_count = len(re.sub(r"\s+", "", text))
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
        # 后台静默加载并预热推理图，首次按下快捷键即可瞬时响应
        threading.Thread(target=warmup_ocr_engine, daemon=True).start()
        keyboard.add_hotkey(HOTKEY, lambda: self.cmd_queue.put("capture"))
        self._setup_tray()
        self.root.after(150, lambda: self.show_toast(f"轻识 SnapOCR 已就绪 · 按 {HOTKEY_DISPLAY} 框选"))
        self.root.after(60, self._poll_queue)
        self.root.mainloop()


if __name__ == "__main__":
    app = SnapOCRApp()
    app.run()
