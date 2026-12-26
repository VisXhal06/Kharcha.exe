import { RequestError } from "./errors";

export const MAX_BILL_BYTES = 4 * 1024 * 1024;

export type BillFileKind = "pdf" | "image";

function kindOf(file: File): BillFileKind | null {
  const name = file.name.toLowerCase();
  if (file.type === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    file.type === "image/jpeg" || file.type === "image/png" ||
    name.endsWith(".jpg") || name.endsWith(".jpeg") || name.endsWith(".png")
  ) return "image";
  return null;
}

export async function prepareBillFile(file: File): Promise<File> {
  const kind = kindOf(file);
  if (!kind) throw new RequestError("unsupported_file", false);
  if (kind === "pdf") {
    if (file.size > MAX_BILL_BYTES) throw new RequestError("file_too_large", false);
    return file;
  }
  return compressImage(file);
}

async function loadBitmap(file: File): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; close: () => void }> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        close: () => bitmap.close(),
      };
    } catch {
      // Fall through to the Image element decoder.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("decode"));
      element.src = url;
    });
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
      draw: (ctx, w, h) => ctx.drawImage(image, 0, 0, w, h),
      close: () => URL.revokeObjectURL(url),
    };
  } catch {
    URL.revokeObjectURL(url);
    throw new RequestError("unreadable", true);
  }
}

async function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new RequestError("unreadable", true));
    }, "image/jpeg", quality);
  });
}

export async function compressImage(file: File): Promise<File> {
  const image = await loadBitmap(file);
  try {
    if (!image.width || !image.height) throw new RequestError("unreadable", true);
    let maxSide = 2200;
    let quality = 0.86;
    for (let attempt = 0; attempt < 8; attempt++) {
      const scale = Math.min(1, maxSide / Math.max(image.width, image.height));
      const width = Math.max(1, Math.round(image.width * scale));
      const height = Math.max(1, Math.round(image.height * scale));
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new RequestError("unreadable", true);
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      image.draw(ctx, width, height);
      const blob = await canvasToBlob(canvas, quality);
      if (blob.size <= MAX_BILL_BYTES) {
        const base = file.name.replace(/\.(jpe?g|png)$/i, "");
        return new File([blob], `${base || "bill"}.jpg`, { type: "image/jpeg", lastModified: Date.now() });
      }
      if (quality > 0.5) quality -= 0.12;
      else maxSide = Math.round(maxSide * 0.75);
    }
    throw new RequestError("file_too_large", false);
  } finally {
    image.close();
  }
}
