/**
 * Reading a video file frame by frame. Every frame is read once, when the file
 * is picked, so scrubbing lands on the exact frame and two clips stay in step.
 * A browser's own video seeking is too slow and loose for that.
 */
export const VIDEO_FPS = 30;
export const MAX_SECONDS = 10;

/** The frame showing at `time`: the clip repeats for as long as the timeline runs. */
export const frameAt = (clip: { count: number }, time: number) => Math.floor(time * VIDEO_FPS + 1e-4) % clip.count;

/** Where a clip stretched to play `loops` times over `duration` is at `time`: the
 *  frame, and how far on towards the next (0–1), so its last frame meets the
 *  timeline's end. */
export function stretchedFrameAt(clip: { count: number }, time: number, duration: number, loops: number) {
  const at = (time / duration) * loops * clip.count + 1e-4;
  const whole = Math.floor(at);
  return { frame: whole % clip.count, blend: at - whole < 2e-4 ? 0 : at - whole };
}

/** The next `type` event, or a failure if the video errors or stalls. */
const next = (video: HTMLVideoElement, type: string) =>
  new Promise<void>((resolve, reject) => {
    const done = (err?: Error) => {
      clearTimeout(timer);
      video.removeEventListener(type, ok);
      video.removeEventListener('error', bad);
      if (err) reject(err);
      else resolve();
    };
    const ok = () => done();
    const bad = () => done(new Error('unreadable'));
    const timer = setTimeout(() => done(new Error('stalled')), 15000);
    video.addEventListener(type, ok);
    video.addEventListener('error', bad);
  });

/** Walk a video's frames. `begin` hears the picture's size and how many frames
 *  there are, and returns what to do with each. Resolves to whether the clip
 *  was trimmed: only the start of a long one is read. */
export async function readFrames(
  file: File,
  begin: (width: number, height: number, count: number) => (src: CanvasImageSource, frame: number) => void | Promise<void>,
  onProgress: (done: number) => void,
): Promise<boolean> {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  const url = URL.createObjectURL(file);
  try {
    const loaded = next(video, 'loadeddata');
    video.src = url;
    await loaded;
    if (!Number.isFinite(video.duration)) throw new Error('no length');
    const count = Math.max(1, Math.round(Math.min(MAX_SECONDS, video.duration) * VIDEO_FPS));
    const read = begin(video.videoWidth, video.videoHeight, count);
    for (let i = 0; i < count; i++) {
      const seeked = next(video, 'seeked');
      // The middle of the frame, clear of rounding at either edge.
      video.currentTime = Math.min((i + 0.5) / VIDEO_FPS, Math.max(0, video.duration - 0.001));
      await seeked;
      await read(video, i);
      onProgress((i + 1) / count);
    }
    return video.duration > MAX_SECONDS + 0.5 / VIDEO_FPS;
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
  }
}
