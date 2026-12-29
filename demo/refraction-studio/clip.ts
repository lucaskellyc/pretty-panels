import { forget, store } from './store';
import { readFrames } from './video';

/** The background video: its frames as JPEGs, too many to hold decoded. */
export interface Clip {
  name: string;
  width: number;
  height: number;
  count: number;
  frames: Blob[];
}

const MAX_SIDE = 1920;

/** Read a picked video. `trimmed` is set when only the start of it was kept. */
export async function readClip(file: File, onProgress: (done: number) => void): Promise<{ clip: Clip; trimmed: boolean }> {
  const clip: Clip = { name: file.name, width: 0, height: 0, count: 0, frames: [] };
  const trimmed = await readFrames(
    file,
    (srcW, srcH, count) => {
      if (!srcW || !srcH) throw new Error('No picture in that file.');
      const k = Math.min(1, MAX_SIDE / Math.max(srcW, srcH));
      const canvas = document.createElement('canvas');
      canvas.width = clip.width = Math.max(1, Math.round(srcW * k));
      canvas.height = clip.height = Math.max(1, Math.round(srcH * k));
      clip.count = count;
      const ctx = canvas.getContext('2d')!;
      return async (src, i) => {
        ctx.fillStyle = 'white';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(src, 0, 0, canvas.width, canvas.height);
        clip.frames[i] = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Frame not encoded.'))), 'image/jpeg', 0.88),
        );
      };
    },
    onProgress,
  );
  return { clip, trimmed };
}

/** Frames decoded ahead of the playhead, and how many decode at once. */
const AHEAD = 8;
const AT_ONCE = 4;

/** Decodes a clip's frames just ahead of the playhead, and drops them behind it. */
export class ClipPlayer {
  private decoded = new Map<number, ImageBitmap>();
  private decoding = new Set<number>();
  private failed = new Set<number>();
  private wanted: number[] = [];
  private disposed = false;

  /** `onArrive` is called when the frame last asked for is ready, if it wasn't. */
  constructor(
    private clip: Clip,
    private onArrive: () => void,
  ) {}

  /** A frame, or null while it decodes. Good until the next call. */
  frame(i: number): ImageBitmap | null {
    const n = Math.min(this.clip.count, AHEAD + 1);
    this.wanted = Array.from({ length: n }, (_, k) => (i + k) % this.clip.count);
    for (const [at, bitmap] of this.decoded) {
      if (this.wanted.includes(at)) continue;
      bitmap.close();
      this.decoded.delete(at);
    }
    this.pump();
    return this.decoded.get(i) ?? null;
  }

  private pump() {
    for (const i of this.wanted) {
      if (this.disposed || this.decoding.size >= AT_ONCE) return;
      if (this.decoded.has(i) || this.decoding.has(i) || this.failed.has(i)) continue;
      this.decoding.add(i);
      createImageBitmap(this.clip.frames[i])
        .then(
          (bitmap) => {
            if (this.disposed || !this.wanted.includes(i)) return bitmap.close();
            this.decoded.set(i, bitmap);
            if (i === this.wanted[0]) this.onArrive();
          },
          () => void this.failed.add(i),
        )
        .finally(() => {
          this.decoding.delete(i);
          this.pump();
        });
    }
  }

  dispose() {
    this.disposed = true;
    for (const bitmap of this.decoded.values()) bitmap.close();
    this.decoded.clear();
  }
}

/** Whether it was kept, and so will survive a reload. */
export async function saveClip(clip: Clip): Promise<boolean> {
  try {
    await store('readwrite', (s) => s.put(clip, 'clip'));
    return true;
  } catch {
    await forget('clip');
    return false;
  }
}

export async function savedClip(): Promise<Clip | null> {
  try {
    const saved: Clip | undefined = await store('readonly', (s) => s.get('clip'));
    return saved && saved.count > 0 && saved.frames.length === saved.count ? saved : null;
  } catch {
    return null;
  }
}
