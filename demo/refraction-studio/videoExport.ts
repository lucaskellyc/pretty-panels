import { BufferTarget, CanvasSource, getFirstEncodableVideoCodec, Mp4OutputFormat, Output, QUALITY_HIGH } from 'mediabunny';
import { frameCount } from '../../src';
import type { Clip } from './clip';
import { download } from './document';
import type { Matte } from './matte';
import type { Project } from './model';
import { Renderer } from './renderer';
import { sceneAt } from './scene';
import { frameAt } from './video';

/**
 * The composition as an .mp4: every frame of the work area drawn by the
 * stage's own renderer onto a hidden canvas the composition's size, then
 * encoded through WebCodecs and muxed by Mediabunny. Rendered offline, a frame
 * at a time, so the file has every frame whatever the machine's speed, and a
 * background video's frames are decoded exactly, never skipped.
 *
 * H.264 wants even dimensions, so an odd frame is drawn a touch larger to
 * cover one more row or column.
 */
export async function exportMp4({
  project,
  anim,
  fps,
  work,
  image,
  clip,
  matte,
  fileName,
  onProgress,
}: {
  project: Project;
  anim: Parameters<typeof sceneAt>[1];
  fps: number;
  /** The span to write, in seconds. */
  work: { in: number; out: number };
  image: ImageBitmap | null;
  clip: Clip | null;
  matte: Matte | null;
  fileName: string;
  onProgress: (done: number) => void;
}): Promise<void> {
  const width = project.width + (project.width % 2);
  const height = project.height + (project.height % 2);
  const codec = await getFirstEncodableVideoCodec(new Mp4OutputFormat().getSupportedVideoCodecs(), { width, height });
  if (!codec) throw new Error(`This browser can't encode a ${width}×${height} video.`);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const renderer = new Renderer(canvas);
  const place = { width, height, originX: 0, originY: 0, scale: Math.max(width / project.width, height / project.height) };

  const output = new Output({ format: new Mp4OutputFormat(), target: new BufferTarget() });
  const source = new CanvasSource(canvas, { codec, bitrate: QUALITY_HIGH });
  output.addVideoTrack(source, { frameRate: fps });
  await output.start();

  /** The background video's frame now up, decoded once however many output frames hold it. */
  let held = null as { index: number; bitmap: ImageBitmap } | null;
  const frames = Math.max(1, frameCount(work.out - work.in, fps));
  try {
    for (let f = 0; f < frames; f++) {
      const t = work.in + f / fps;
      const { shown, metaballs, waves, matteAt } = sceneAt(project, anim, t, matte);
      if (shown.bgKind === 'video' && clip) {
        const index = frameAt(clip, t);
        if (held?.index !== index) {
          const bitmap = await createImageBitmap(clip.frames[index]);
          renderer.setImage(bitmap);
          held?.bitmap.close();
          held = { index, bitmap };
        }
      } else renderer.setImage(shown.bgKind === 'image' ? image : null);
      renderer.draw(shown, metaballs, waves, matteAt, place);
      // The canvas is captured here, before the frame is composited away.
      await source.add(f / fps, 1 / fps);
      onProgress((f + 1) / frames);
    }
    await output.finalize();
  } catch (e) {
    await output.cancel();
    throw e;
  } finally {
    held?.bitmap.close();
    canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  }

  download(new Blob([output.target.buffer!], { type: 'video/mp4' }), fileName);
}
