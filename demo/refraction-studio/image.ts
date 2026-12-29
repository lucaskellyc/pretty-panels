import { STORAGE_PREFIX } from './timeline';

/** The background image: kept beside the document, not in it, so an edit
 *  doesn't rewrite the whole picture to storage. */
export interface Picture {
  bitmap: ImageBitmap;
  /** The same picture encoded, for storing and saving without another loss. */
  file: Blob;
}

const IMAGE_KEY = `${STORAGE_PREFIX}:image`;
const MAX_SIDE = 2048;

export const openPicture = async (file: Blob): Promise<Picture> => ({ bitmap: await createImageBitmap(file), file });

export async function savedImage(): Promise<Picture | null> {
  try {
    const url = localStorage.getItem(IMAGE_KEY);
    return url ? await openPicture(await (await fetch(url)).blob()) : null;
  } catch {
    return null;
  }
}

/** Read a picked file, scaled down to fit. */
export async function readImage(file: File): Promise<Picture> {
  const full = await createImageBitmap(file);
  const k = Math.min(1, MAX_SIDE / Math.max(full.width, full.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(full.width * k));
  canvas.height = Math.max(1, Math.round(full.height * k));
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(full, 0, 0, canvas.width, canvas.height);
  full.close();
  return openPicture(
    await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Picture not encoded.'))), 'image/jpeg', 0.85),
    ),
  );
}

/** Whether it was kept: false when it is too big for the browser's storage, and
 *  so won't survive a reload. */
export async function saveImage(picture: Picture): Promise<boolean> {
  try {
    const url = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(picture.file);
    });
    localStorage.setItem(IMAGE_KEY, url);
    return true;
  } catch {
    forgetImage();
    return false;
  }
}

export function forgetImage() {
  try {
    localStorage.removeItem(IMAGE_KEY);
  } catch {
    /* storage unavailable: nothing was kept */
  }
}
