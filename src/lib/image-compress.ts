export interface CompressedProofResult {
  blob: Blob;
  previewUrl: string;
  sizeKb: number;
  mimeType: "image/webp" | "image/jpeg";
  extension: "webp" | "jpg";
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Berkas gambar tidak dapat dibaca. Coba foto ulang."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compresses camera transfer proof client-side to keep storage within ~60-150 KB.
 */
export async function compressProofImage(
  file: File,
  maxWidth: number = 1080,
  targetMaxBytes: number = 150 * 1024
): Promise<CompressedProofResult> {
  if (!file.type.startsWith("image/")) {
    throw new Error("File harus berupa gambar dari kamera atau galeri.");
  }

  const img = await loadImageFromFile(file);
  const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
  const width = Math.max(1, Math.round(img.naturalWidth * scale));
  const height = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Browser tidak mendukung pemrosesan gambar Canvas.");
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const qualities = [0.74, 0.62, 0.5, 0.4];
  let chosenBlob: Blob | null = null;
  let chosenMime: "image/webp" | "image/jpeg" = "image/webp";

  for (const q of qualities) {
    const webpBlob = await canvasToBlob(canvas, "image/webp", q);
    if (webpBlob && webpBlob.type === "image/webp") {
      chosenBlob = webpBlob;
      chosenMime = "image/webp";
      if (webpBlob.size <= targetMaxBytes) break;
    } else {
      const jpegBlob = await canvasToBlob(canvas, "image/jpeg", q);
      if (jpegBlob) {
        chosenBlob = jpegBlob;
        chosenMime = "image/jpeg";
        if (jpegBlob.size <= targetMaxBytes) break;
      }
    }
  }

  if (!chosenBlob) {
    throw new Error("Gagal mengompresi foto bukti transfer.");
  }

  const previewUrl = URL.createObjectURL(chosenBlob);
  return {
    blob: chosenBlob,
    previewUrl,
    sizeKb: Math.max(1, Math.round(chosenBlob.size / 1024)),
    mimeType: chosenMime,
    extension: chosenMime === "image/webp" ? "webp" : "jpg",
  };
}
