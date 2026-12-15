import type { NormalizedRect, SourceImageState } from "../types/ocr";

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("无法加载图像，请确认文件格式有效。"));
    img.src = src;
  });
}

export async function fileToSourceImage(file: File, label?: string): Promise<SourceImageState> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    return {
      url: objectUrl,
      width: img.naturalWidth,
      height: img.naturalHeight,
      label: label || file.name || "剪贴板截图",
      isObjectUrl: true,
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

export async function cropImageToBase64(
  imageUrl: string,
  rect: NormalizedRect | null
): Promise<{
  base64: string;
  mimeType: string;
  cropWidth: number;
  cropHeight: number;
}> {
  const img = await loadImageElement(imageUrl);
  const naturalW = img.naturalWidth;
  const naturalH = img.naturalHeight;

  const sx = rect ? Math.max(0, Math.round(rect.x * naturalW)) : 0;
  const sy = rect ? Math.max(0, Math.round(rect.y * naturalH)) : 0;
  const sw = rect
    ? Math.max(1, Math.min(naturalW - sx, Math.round(rect.width * naturalW)))
    : naturalW;
  const sh = rect
    ? Math.max(1, Math.min(naturalH - sy, Math.round(rect.height * naturalH)))
    : naturalH;

  // Keep high crispness while capping extreme 4K/5K crops so network latency stays minimal
  const maxDimension = 2200;
  const scale = Math.min(1, maxDimension / Math.max(sw, sh));
  const outW = Math.max(1, Math.round(sw * scale));
  const outH = Math.max(1, Math.round(sh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("浏览器 Canvas 初始化失败。");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

  const dataUrl = canvas.toDataURL("image/png");
  const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");

  return {
    base64,
    mimeType: "image/png",
    cropWidth: sw,
    cropHeight: sh,
  };
}

export async function captureScreenFrame(): Promise<SourceImageState> {
  if (
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== "function"
  ) {
    throw new Error("当前浏览器环境不支持直接捕获屏幕，请先按 Win + Shift + S 截图后在此按 Ctrl + V 粘贴。");
  }

  let stream: MediaStream | null = null;
  try {
    stream = await navigator.mediaDevices.getDisplayMedia({
      video: {
        frameRate: { ideal: 1, max: 5 },
      },
      audio: false,
    });

    const video = document.createElement("video");
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;

    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => {
        video
          .play()
          .then(() => resolve())
          .catch(reject);
      };
      video.onerror = () => reject(new Error("屏幕帧读取失败。"));
    });

    // Wait one animation frame to ensure first decoded frame is painted
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

    const width = video.videoWidth || 1920;
    const height = video.videoHeight || 1080;

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("无法创建屏幕帧画布。");
    }
    ctx.drawImage(video, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), "image/png")
    );
    if (!blob) {
      throw new Error("屏幕帧生成失败。");
    }

    const url = URL.createObjectURL(blob);
    return {
      url,
      width,
      height,
      label: "屏幕捕获帧",
      isObjectUrl: true,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === "NotAllowedError") {
      throw new Error("已取消屏幕捕获授权，你也可以直接按 Ctrl + V 粘贴剪贴板截图。");
    }
    if (err instanceof Error) {
      throw err;
    }
    throw new Error("屏幕捕获未成功，请尝试使用 Ctrl + V 粘贴截图。");
  } finally {
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
    }
  }
}

/**
 * Generates a crisp, realistic Chinese + English PDF excerpt image on Canvas
 * so users can immediately test dragging a box and smart line-break merging.
 */
export function createSampleDocumentImage(): SourceImageState {
  const width = 1280;
  const height = 840;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    throw new Error("示例文档画布创建失败。");
  }

  // Clean paper background
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Subtle editorial border frame
  ctx.strokeStyle = "#E4E4E7";
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 44, width - 96, height - 88);

  // Header metadata line
  ctx.fillStyle = "#71717A";
  ctx.font = '500 18px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText("技术文档节选 · PDF 双栏与自动断行测试样例", 88, 96);
  ctx.fillText("Page 14 / 32", width - 196, 96);

  ctx.strokeStyle = "#E4E4E7";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(88, 118);
  ctx.lineTo(width - 88, 118);
  ctx.stroke();

  // Main headline
  ctx.fillStyle = "#111827";
  ctx.font = '700 32px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText("轻量化离线文字识别的工程实践与精度优化", 88, 174);

  // Column 1 (left wrapped Chinese + English paragraph)
  const col1X = 88;
  const col2X = 672;
  ctx.fillStyle = "#27272A";
  ctx.font = '400 21px "Microsoft YaHei", "PingFang SC", sans-serif';

  const col1Lines = [
    "在日常阅读 PDF 论文、技术白皮书或网页",
    "资料时，直接复制文字经常会遇到受限文",
    "档、扫描图片以及复制后每行末尾自带硬",
    "回车换行符的痛点。",
    "",
    "传统全能截图软件往往集成了录屏、贴图",
    "与标注等数十项重型模块，导致常驻内存",
    "偏高。相比之下，基于 PaddleOCR 精简",
    "版（RapidOCR ONNX）或视觉多模态引擎",
    "的极简方案，仅需一次快捷键框选即可在",
    "亚秒级时间内完成高精度文字提取。",
    "",
    "当开启「智能合并段落换行」后，系统会",
    "自动判断标点与排版语义，将原本被狭长",
    "栏宽强行折断的句子还原为自然段落。",
  ];

  let y = 232;
  for (const line of col1Lines) {
    if (line === "") {
      y += 22;
      continue;
    }
    ctx.fillText(line, col1X, y);
    y += 35;
  }

  // Column divider
  ctx.strokeStyle = "#F4F4F5";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(638, 210);
  ctx.lineTo(638, 745);
  ctx.stroke();

  // Column 2 (English + Mixed numbers & technical terms)
  ctx.fillStyle = "#111827";
  ctx.font = '600 22px "Microsoft YaHei", "PingFang SC", sans-serif';
  ctx.fillText("2.1 High-DPI Coordinate Mapping", col2X, 232);

  ctx.fillStyle = "#27272A";
  ctx.font = '400 20px "Microsoft YaHei", "PingFang SC", sans-serif';
  const col2Lines = [
    "On Windows 10/11 displays configured with",
    "125% or 150% scaling, calling SetProcess-",
    "DpiAwareness(2) before initializing the",
    "capture overlay prevents cropped regions",
    "from shifting away from the pointer.",
    "",
    "实测对比数据（1920×1080 屏幕，中文段落）：",
    "• RapidOCR 本地离线：约 18MB 模型，延迟 ~180ms",
    "• Windows 原生 OCR：0MB 额外下载，延迟 ~95ms",
    "• 网页视觉识别模式：免安装即开即用，支持复杂",
    "  中英混排、模糊截图与智能段落重排。",
    "",
    "提示：直接在此图上按住鼠标左键拖选任意一栏，",
    "松开后即刻识别并自动写入系统剪贴板。",
  ];

  let y2 = 276;
  for (const line of col2Lines) {
    if (line === "") {
      y2 += 20;
      continue;
    }
    ctx.fillText(line, col2X, y2);
    y2 += 34;
  }

  const dataUrl = canvas.toDataURL("image/png");
  return {
    url: dataUrl,
    width,
    height,
    label: "内置中英混排 PDF 示例样图",
    isObjectUrl: false,
  };
}
