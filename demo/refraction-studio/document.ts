import type { AnimDoc, WorkRange } from '../../src';
import { isAnimProp, type AnimProp } from './channels';
import type { Clip } from './clip';
import { openPicture, type Picture } from './image';
import { packMatte, unpackMatte, type Matte } from './matte';
import { createProject, migrateProject, type Project } from './model';

export const DOCUMENT_EXTENSION = 'refraction';

/** Everything the studio keeps, as one file, with the picture, video and matte
 *  the document uses. */
export interface StudioDocument {
  project: Project;
  anim: { tracks: AnimDoc<AnimProp>['tracks']; muted: string[]; locked: string[]; duration: number };
  work: WorkRange;
  image: Picture | null;
  clip: Clip | null;
  matte: Matte | null;
}

/**
 * The file: MAGIC, the header's length in bytes (uint32, little-endian), the
 * header as JSON, then the media end to end. Media stays binary, as a video's
 * frames run to far more than JSON should carry.
 */
const MAGIC = 'refraction-studio/1\n';
const PREFIX = MAGIC.length + 4;

/** Sizes are in bytes, and the media follows in this order. */
interface Header extends Pick<StudioDocument, 'project' | 'anim' | 'work'> {
  image?: { size: number; type: string };
  clip?: Omit<Clip, 'frames' | 'count'> & { sizes: number[] };
  matte?: Omit<Matte, 'data'> & { size: number };
}

export async function packDocument(doc: StudioDocument): Promise<Blob> {
  const { project, anim, work, image, clip, matte } = doc;
  const header: Header = { project, anim, work };
  const media: Blob[] = [];
  // Only what shows: a picture left over from earlier work stays out of the file.
  if (image && project.bgKind === 'image') {
    header.image = { size: image.file.size, type: image.file.type };
    media.push(image.file);
  }
  if (clip && project.bgKind === 'video') {
    header.clip = { name: clip.name, width: clip.width, height: clip.height, sizes: clip.frames.map((f) => f.size) };
    media.push(...clip.frames);
  }
  if (matte && project.glassSource !== 'metaballs') {
    const data = await packMatte(matte);
    header.matte = { name: matte.name, width: matte.width, height: matte.height, count: matte.count, size: data.size };
    media.push(data);
  }
  const json = new TextEncoder().encode(JSON.stringify(header));
  const length = new DataView(new ArrayBuffer(4));
  length.setUint32(0, json.length, true);
  return new Blob([MAGIC, length.buffer, json, ...media], { type: 'application/octet-stream' });
}

/** Read a saved document, whole or not at all: any fault throws a message fit
 *  to show. */
export async function unpackDocument(file: Blob): Promise<StudioDocument> {
  // Read up front, so the document doesn't lean on a file that may move.
  const bytes = await file.arrayBuffer();
  if (bytes.byteLength < PREFIX || new TextDecoder().decode(new Uint8Array(bytes, 0, MAGIC.length)) !== MAGIC) {
    throw new Error(`That isn't a .${DOCUMENT_EXTENSION} document.`);
  }
  try {
    let at = PREFIX;
    const take = (size: number, type = '') => {
      if (!(size >= 0) || at + size > bytes.byteLength) throw new Error('Cut short.');
      const part = new Blob([new Uint8Array(bytes, at, size)], { type });
      at += size;
      return part;
    };
    const raw: Header = JSON.parse(await take(new DataView(bytes).getUint32(MAGIC.length, true)).text());
    raw.project = migrateProject(raw.project);
    if (!Array.isArray(raw.project?.metaballs)) throw new Error('No project.');

    const duration = raw.anim?.duration ?? 6;
    // Another build's channels have nothing to drive here.
    const tracks = Object.fromEntries(Object.entries(raw.anim?.tracks ?? {}).filter(([prop]) => isAnimProp(prop)));
    const image = raw.image ? await openPicture(take(raw.image.size, raw.image.type)) : null;
    let clip: Clip | null = null;
    if (raw.clip?.sizes.length) {
      const { sizes, ...rest } = raw.clip;
      clip = { ...rest, count: sizes.length, frames: sizes.map((size) => take(size, 'image/jpeg')) };
    }
    let matte: Matte | null = null;
    if (raw.matte) {
      const { size, ...rest } = raw.matte;
      matte = await unpackMatte({ ...rest, data: take(size) });
    }
    return {
      project: { ...createProject(), ...raw.project },
      anim: { tracks, muted: raw.anim?.muted ?? [], locked: raw.anim?.locked ?? [], duration },
      work: raw.work ?? { in: 0, out: duration },
      image,
      clip,
      matte,
    };
  } catch (e) {
    console.warn(e);
    throw new Error('That document is damaged, or from a newer version.');
  }
}

export function download(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  // A large file on a phone is slow to be picked up.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
