const ICON_SIZES = [16, 32, 48, 64, 128, 256];

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Renders the minimalist SnapOCR icon onto a Canvas at any square size.
 * Crisp graphite-black rounded tile, precision viewfinder corners,
 * clean text bars, and a subtle cobalt-blue scan line.
 */
export function renderSnapOcrIconCanvas(size: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("无法创建图标画布。");
  }

  ctx.clearRect(0, 0, size, size);

  const pad = size * 0.04;
  const boxSize = size - pad * 2;
  const radius = boxSize * 0.22;

  // Graphite-black rounded base
  drawRoundedRectPath(ctx, pad, pad, boxSize, boxSize, radius);
  ctx.fillStyle = "#18181B";
  ctx.fill();

  // Subtle inner rim highlight
  if (size >= 32) {
    drawRoundedRectPath(
      ctx,
      pad + size * 0.015,
      pad + size * 0.015,
      boxSize - size * 0.03,
      boxSize - size * 0.03,
      Math.max(2, radius - size * 0.015)
    );
    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = Math.max(1, size * 0.02);
    ctx.stroke();
  }

  // Four precision white viewfinder corner brackets
  const inset = size * 0.21;
  const arm = size * 0.17;
  const strokeW = Math.max(1.5, size * 0.068);
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = strokeW;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Top-left
  ctx.beginPath();
  ctx.moveTo(inset, inset + arm);
  ctx.lineTo(inset, inset);
  ctx.lineTo(inset + arm, inset);
  ctx.stroke();

  // Top-right
  ctx.beginPath();
  ctx.moveTo(size - inset - arm, inset);
  ctx.lineTo(size - inset, inset);
  ctx.lineTo(size - inset, inset + arm);
  ctx.stroke();

  // Bottom-left
  ctx.beginPath();
  ctx.moveTo(inset, size - inset - arm);
  ctx.lineTo(inset, size - inset);
  ctx.lineTo(inset + arm, size - inset);
  ctx.stroke();

  // Bottom-right
  ctx.beginPath();
  ctx.moveTo(size - inset - arm, size - inset);
  ctx.lineTo(size - inset, size - inset);
  ctx.lineTo(size - inset, size - inset - arm);
  ctx.stroke();

  // Crisp minimalist text lines inside viewfinder
  const textLeft = size * 0.34;
  const barHeight = Math.max(1.5, size * 0.068);

  ctx.fillStyle = "#FFFFFF";
  drawRoundedRectPath(
    ctx,
    textLeft,
    size * 0.365 - barHeight / 2,
    size * 0.32,
    barHeight,
    barHeight / 2
  );
  ctx.fill();

  drawRoundedRectPath(
    ctx,
    textLeft,
    size * 0.635 - barHeight / 2,
    size * 0.22,
    barHeight,
    barHeight / 2
  );
  ctx.fill();

  // Cobalt-blue signature OCR scan beam across center
  const beamHeight = Math.max(2, size * 0.072);
  ctx.fillStyle = "#3B82F6";
  drawRoundedRectPath(
    ctx,
    size * 0.25,
    size * 0.5 - beamHeight / 2,
    size * 0.5,
    beamHeight,
    beamHeight / 2
  );
  ctx.fill();

  return canvas;
}

export function createSnapOcrIconPreviewDataUrl(size = 128): string {
  return renderSnapOcrIconCanvas(size).toDataURL("image/png");
}

function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(async (blob) => {
      if (!blob) {
        reject(new Error("图标 PNG 数据编码失败。"));
        return;
      }
      const buffer = await blob.arrayBuffer();
      resolve(new Uint8Array(buffer));
    }, "image/png");
  });
}

/**
 * Generates a genuine multi-resolution Windows .ico binary (16/32/48/64/128/256 px)
 * using PNG-encoded frames (standard ICO format supported natively by Windows & PyInstaller).
 */
export async function generateWindowsIcoBytes(): Promise<Uint8Array> {
  const pngFrames: { size: number; data: Uint8Array }[] = [];
  for (const size of ICON_SIZES) {
    const canvas = renderSnapOcrIconCanvas(size);
    const data = await canvasToPngBytes(canvas);
    pngFrames.push({ size, data });
  }

  const count = pngFrames.length;
  const headerSize = 6;
  const directorySize = count * 16;
  const totalPngBytes = pngFrames.reduce((sum, f) => sum + f.data.length, 0);
  const totalSize = headerSize + directorySize + totalPngBytes;

  const output = new Uint8Array(totalSize);
  const view = new DataView(output.buffer);

  // ICONDIR header: reserved (0), type (1 = ICO), count
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, count, true);

  let offset = headerSize + directorySize;
  for (let i = 0; i < count; i++) {
    const frame = pngFrames[i];
    const dirPos = headerSize + i * 16;
    const dimByte = frame.size >= 256 ? 0 : frame.size;

    output[dirPos] = dimByte; // width (0 means 256)
    output[dirPos + 1] = dimByte; // height (0 means 256)
    output[dirPos + 2] = 0; // color palette count
    output[dirPos + 3] = 0; // reserved
    view.setUint16(dirPos + 4, 1, true); // color planes
    view.setUint16(dirPos + 6, 32, true); // bits per pixel
    view.setUint32(dirPos + 8, frame.data.length, true); // image data size
    view.setUint32(dirPos + 12, offset, true); // offset from start of file

    output.set(frame.data, offset);
    offset += frame.data.length;
  }

  return output;
}
