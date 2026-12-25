/** Target width and byte ceiling for kept page pictures in IndexedDB. */
export const PAGE_FACE_WIDTH = 1_100;
export const MAX_PAGE_FACE_BYTES = 150 * 1024;

const QUALITIES = [0.8, 0.68, 0.55, 0.42, 0.3];
const DOWNSCALES = [0.75, 0.55];

function toBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

async function encodeAtSize(canvas: HTMLCanvasElement, maxBytes: number): Promise<Blob | null> {
  // Prefer WebP when the browser actually encodes WebP; fall back to JPEG otherwise.
  let mime = "image/webp";
  const probe = await toBlob(canvas, mime, QUALITIES[0]);
  if (probe && probe.type === mime) {
    if (probe.size <= maxBytes) return probe;
  } else {
    mime = "image/jpeg";
    const jpeg = await toBlob(canvas, mime, QUALITIES[0]);
    if (jpeg && jpeg.size <= maxBytes) return jpeg;
  }
  for (let i = 1; i < QUALITIES.length; i += 1) {
    const blob = await toBlob(canvas, mime, QUALITIES[i]);
    if (blob && blob.size <= maxBytes) return blob;
  }
  return null;
}

/** Encodes a drawn canvas as WebP or JPEG under the per-page size ceiling. */
export async function encodeCanvasFace(
  canvas: HTMLCanvasElement,
  maxBytes = MAX_PAGE_FACE_BYTES,
): Promise<Blob | null> {
  const direct = await encodeAtSize(canvas, maxBytes);
  if (direct) return direct;

  for (const ratio of DOWNSCALES) {
    const small = document.createElement("canvas");
    small.width = Math.max(1, Math.round(canvas.width * ratio));
    small.height = Math.max(1, Math.round(canvas.height * ratio));
    const ctx = small.getContext("2d");
    if (!ctx) {
      small.width = 0;
      continue;
    }
    ctx.drawImage(canvas, 0, 0, small.width, small.height);
    const blob = await encodeAtSize(small, maxBytes);
    small.width = 0;
    if (blob) return blob;
  }
  return null;
}

/** Scales a photo of a page to about 1100 px wide and encodes it under 150 KB. */
export async function shrinkPhotoFace(source: Blob): Promise<Blob | null> {
  try {
    const image = await createImageBitmap(source, { imageOrientation: "from-image" });
    const scale = Math.min(1, PAGE_FACE_WIDTH / Math.max(1, image.width));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      image.close();
      canvas.width = 0;
      return null;
    }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    try {
      return await encodeCanvasFace(canvas);
    } finally {
      canvas.width = 0;
    }
  } catch {
    return null;
  }
}
