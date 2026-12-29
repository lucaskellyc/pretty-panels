import { forget, store } from './store';
import { readFrames } from './video';

/**
 * The matte: a video (or still) whose bright parts are glass, its frames kept
 * small and grey.
 */
export interface Matte {
  name: string;
  /** A frame's size, including PAD black texels all round it. */
  width: number;
  height: number;
  count: number;
  /** `count` frames of width × height brightness, end to end. */
  data: Uint8Array;
}

/** A matte with `data` kept out of sight of anything walking its keys. React's
 *  development build lists every changed prop for the Performance panel, and
 *  would go through the frames byte by byte until the page runs out of memory. */
function asMatte({ data, ...info }: Matte): Matte {
  return Object.defineProperty(info, 'data', { value: data, enumerable: false }) as Matte;
}

/** Room round the picture for the glass to be rounded off in. */
export const PAD = 16;
const MAX_SIDE = 512;

/** Draws pictures into brightness, one frame after another. */
function reader(srcW: number, srcH: number, count: number) {
  if (!srcW || !srcH) throw new Error('No picture in that file.');
  const k = MAX_SIDE / Math.max(srcW, srcH);
  const w = Math.max(1, Math.round(srcW * k));
  const h = Math.max(1, Math.round(srcH * k));
  const width = w + PAD * 2;
  const height = h + PAD * 2;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const data = new Uint8Array(width * height * count);
  const read = (src: CanvasImageSource, frame: number) => {
    // Over black, so transparency counts as empty.
    ctx.fillStyle = 'black';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(src, PAD, PAD, w, h);
    const px = ctx.getImageData(0, 0, width, height).data;
    const at = frame * width * height;
    for (let i = 0; i < width * height; i++) data[at + i] = 0.2126 * px[i * 4] + 0.7152 * px[i * 4 + 1] + 0.0722 * px[i * 4 + 2] + 0.5;
  };
  return { width, height, data, read };
}

/** Read a picked file. `trimmed` is set when only the start of it was kept. */
export async function readMatte(file: File, onProgress: (done: number) => void): Promise<{ matte: Matte; trimmed: boolean }> {
  if (file.type.startsWith('image/')) {
    const image = await createImageBitmap(file);
    const { read, ...frame } = reader(image.width, image.height, 1);
    read(image, 0);
    image.close();
    return { matte: asMatte({ name: file.name, count: 1, ...frame }), trimmed: false };
  }
  let frames!: Omit<Matte, 'name' | 'count'>;
  let count = 0;
  const trimmed = await readFrames(
    file,
    (w, h, n) => {
      const { read, ...frame } = reader(w, h, n);
      frames = frame;
      count = n;
      return read;
    },
    onProgress,
  );
  return { matte: asMatte({ name: file.name, count, ...frames }), trimmed };
}

type Through = ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>;
const through = (blob: Blob, stream: unknown) => new Response(blob.stream().pipeThrough(stream as Through));

/** A matte's frames, packed. They are mostly flat, so they pack down to very little. */
export const packMatte = (m: Matte): Promise<Blob> =>
  through(new Blob([m.data as Uint8Array<ArrayBuffer>]), new CompressionStream('gzip')).blob();

export async function unpackMatte(packed: Omit<Matte, 'data'> & { data: Blob }): Promise<Matte> {
  const data = new Uint8Array(await through(packed.data, new DecompressionStream('gzip')).arrayBuffer());
  if (!data.length || data.length !== packed.width * packed.height * packed.count) throw new Error('Matte incomplete.');
  return asMatte({ ...packed, data });
}

/** Whether it was kept, and so will survive a reload. */
export async function saveMatte(m: Matte): Promise<boolean> {
  try {
    const data = await packMatte(m);
    await store('readwrite', (s) => s.put({ ...m, data }, 'matte'));
    return true;
  } catch {
    await forget('matte');
    return false;
  }
}

export async function savedMatte(): Promise<Matte | null> {
  try {
    const saved = await store('readonly', (s) => s.get('matte'));
    return saved ? await unpackMatte(saved) : null;
  } catch {
    return null;
  }
}
