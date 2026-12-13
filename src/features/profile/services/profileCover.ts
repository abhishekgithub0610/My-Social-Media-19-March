import { baseClient } from "@/shared/api/baseClient";

export type Cover = { image: string; x: number; y: number };
const endpoint = "/users/me/cover";

export async function readCover(signal: AbortSignal) {
  const response = await baseClient.get<Cover>(endpoint, { signal });
  return response.status === 204 ? null : response.data;
}

export async function saveCover(cover: Cover | null) {
  if (cover) await baseClient.put(endpoint, cover);
  else await baseClient.delete(endpoint);
  return cover;
}

export async function prepareCover(file: File): Promise<Cover> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024) {
    throw new Error("Choose a JPG, PNG or WebP file up to 5 MB.");
  }
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1920 / bitmap.width, 1440 / bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("This browser could not prepare the image.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.9, 0.76, 0.6]) {
      const image = canvas.toDataURL("image/jpeg", quality).split(",")[1];
      if (image && image.length * 0.75 <= 2 * 1024 * 1024) return { image, x: 50, y: 50 };
    }
    throw new Error("Choose a smaller image.");
  } finally {
    bitmap.close();
  }
}
