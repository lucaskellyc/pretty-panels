import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { DockPanel, Icon, TimelineDock, type IconName } from '../../src';
import { metaballProp, baseOf, groupsFor, resolveProject, withBase } from './channels';
import { useHistory } from '../history';
import { HistoryButtons } from '../HistoryButtons';
import { readClip, savedClip, saveClip, type Clip } from './clip';
import { DOCUMENT_EXTENSION, download, packDocument, unpackDocument } from './document';
import { forgetImage, readImage, savedImage, saveImage, type Picture } from './image';
import { readMatte, savedMatte, saveMatte, type Matte } from './matte';
import { createProject, MAX_METABALLS, migrateProject, newMetaball, type Project } from './model';
import { CompositionPanel, fillPatch, GlassPanel } from './Panels';
import { sampleAnim, sampleProject } from './sample';
import { Splash } from './Splash';
import { Stage } from './Stage';
import { forget } from './store';
import { STORAGE_PREFIX, timeline } from './timeline';
import { MAX_SECONDS, VIDEO_FPS } from './video';
import { useFitView, type Insets } from './view';

/**
 * The studio shell: a full-bleed stage with a plate docked in each top
 * corner (the composition on the left, the glass on the right), over the
 * timeline dock. Every plate rolls up to a circle.
 * Narrow, the plates take turns; on a phone an open plate is a bottom sheet
 * and the chrome is drawn larger.
 */

const PROJECT_KEY = `${STORAGE_PREFIX}:project`;
/** Whether the camera is locked to the fit: a view preference, not the document's. */
const LOCK_KEY = `${STORAGE_PREFIX}:lockView`;

/** The left plate's width, docked over the stage's left edge. */
const LEFT_W = 264;
/** The right plate's width, docked over the right edge. */
const RIGHT_W = 320;
const GUTTER = 16;
/** A stage without room for both columns and this much between them is
 *  compact: the plates take turns instead of sitting side by side. */
const MIN_ROOM = 320;
/** Narrower than this is a phone: an open plate spans the stage as a sheet. */
const PHONE_W = 600;
const PLATE_INSET = 12;
/** On a phone the plates and timeline are drawn this much larger (CSS zoom). */
const PHONE_ZOOM = 1.15;

/** Shown by a file the browser had no room to keep. */
const NOT_KEPT = "Couldn't be stored: choose it again after a reload.";
const IMAGE_NOT_KEPT = 'Too large to store: choose it again after a reload.';

/** A kit icon sized for a rolled-up plate's circle. */
const DockIcon = ({ name }: { name: IconName }) => (
  <span className="st-dock-glyph">
    <Icon name={name} size={24} />
  </span>
);

/** The saved document, or null when there is none this build can read. */
function savedProject(): Project | null {
  try {
    const saved = migrateProject(JSON.parse(localStorage.getItem(PROJECT_KEY) ?? 'null'));
    // Before the shadow had its own distance, the glass's lift set it.
    if (Array.isArray(saved?.metaballs)) return { ...createProject(), shadowDistance: Math.round(10 + (saved.gap ?? 60) * 0.35), ...saved };
  } catch {
    /* storage unavailable or corrupt: start fresh */
  }
  return null;
}
const restored = savedProject();
/** Whether the last session left work: every visit saves a document, so an
 *  untouched sample doesn't count. */
const leftWork = (() => {
  if (!restored) return false;
  const { tracks } = timeline.anim.get().doc;
  const is = (project: Project, keys: typeof tracks) =>
    JSON.stringify(restored) === JSON.stringify(project) && JSON.stringify(tracks) === JSON.stringify(keys);
  return !is(createProject(), {}) && !is(sampleProject(), sampleAnim().tracks);
})();
const restoredImage = savedImage();
const restoredMatte = savedMatte();
const restoredClip = savedClip();
const restoredFiles = Promise.all([restoredImage, restoredMatte, restoredClip]);

// The goo is made to loop, so playback does.
timeline.setLoop(true);

export function App() {
  const [project, setProject] = useState<Project>(() => restored ?? createProject());
  useEffect(() => {
    try {
      localStorage.setItem(PROJECT_KEY, JSON.stringify(project));
    } catch {
      /* ignore */
    }
  }, [project]);

  const [selected, setSelected] = useState<string | null>(null);
  /** The timeline dock's height, which the stage draws on down under. */
  const [under, setUnder] = useState(0);
  /** What the open plates cover of the stage area, which the locked camera
   *  frames around (measured with the layout, below). */
  const [room, setRoom] = useState<Insets>({ left: 0, right: 0, top: 0, bottom: 0 });
  const [lockView, setLockView] = useState(() => {
    try {
      return localStorage.getItem(LOCK_KEY) === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(LOCK_KEY, lockView ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [lockView]);
  const fitView = useFitView(project.width, project.height, under, lockView, room);

  // The splash is the landing page: up on every load until a way in is chosen.
  const [landing, setLanding] = useState(true);
  /** Whether the splash offers to continue: the last session's work, or this one's. */
  const [canResume, setCanResume] = useState(leftWork);
  /** Back to the landing page, with the work left as it is to continue. */
  const goHome = () => {
    setCanResume(true);
    setLanding(true);
  };

  // Space plays and pauses; Delete removes the selected metaball. Either typed in
  // a field is left be. ⌘Z and ⇧⌘Z are the history's (below).
  useEffect(() => {
    if (landing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return;
      if ((e.target as HTMLElement).closest('input, textarea, select, [contenteditable]')) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selected && !(e.target as HTMLElement).closest('.pp-timeline')) {
        e.preventDefault();
        removeMetaball(selected);
        return;
      }
      if (e.code !== 'Space') return;
      e.preventDefault();
      if (!e.repeat) timeline.toggle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, landing]);

  // ---- timeline -------------------------------------------------------------

  // The document is the timeline's base values: a static channel's edits land
  // in it, and a disarmed or emptied track freezes its last value into it.
  const projectRef = useRef(project);
  projectRef.current = project;
  useEffect(
    () =>
      timeline.bind({
        get: (prop) => baseOf(projectRef.current, prop),
        set: (prop, v) => setProject((p) => (projectRef.current = withBase(p, prop, v))),
      }),
    [],
  );

  const { doc, muted, locked } = timeline.anim.use();
  const animated = Object.keys(doc.tracks).length > 0;
  // Only an animated document follows the playhead.
  const time = timeline.transport.useSelect((s) => (animated ? s.time : 0));
  /** The document at the playhead: what the panels show. */
  const shown = useMemo(() => resolveProject(project, { tracks: doc.tracks, muted }, time), [project, doc.tracks, muted, time]);

  const groups = useMemo(() => groupsFor(project, doc.tracks, selected), [project, doc.tracks, selected]);

  // ---- undo -----------------------------------------------------------------

  // The document and its keys, as one history; the picked files aren't in it.
  const history = useHistory(
    { project, tracks: doc.tracks },
    (s) => {
      setProject((projectRef.current = s.project));
      timeline.anim.set({ doc: { ...timeline.anim.get().doc, tracks: s.tracks } });
      setSelected((id) => (id && s.project.metaballs.some((b) => b.id === id) ? id : null));
    },
    !landing,
  );

  // ---- edits ----------------------------------------------------------------

  const edit = (patch: Partial<Project>) => setProject((p) => (projectRef.current = { ...p, ...patch }));

  const addMetaball = (x?: number, y?: number) => {
    const p = projectRef.current;
    if (p.metaballs.length >= MAX_METABALLS) return;
    const metaball = newMetaball(p, x, y);
    edit({ metaballs: [...p.metaballs, metaball] });
    setSelected(metaball.id);
  };

  /** A metaball's keyframes go with it. */
  const removeMetaball = (id: string) => {
    const { doc } = timeline.anim.get();
    const tracks = Object.fromEntries(Object.entries(doc.tracks).filter(([k]) => !k.endsWith(`:${id}`)));
    timeline.anim.set({ doc: { ...doc, tracks } });
    edit({ metaballs: projectRef.current.metaballs.filter((b) => b.id !== id) });
    setSelected(null);
  };

  /** A stage drag: both coordinates as one undo step, keyed if armed. */
  const moveMetaball = (id: string, x: number, y: number) => {
    if (locked.includes(id)) return;
    timeline.setValues([[metaballProp('x', id), x], [metaballProp('y', id), y]], `drag:${id}`);
  };
  const resizeMetaball = (id: string, r: number) => {
    if (!locked.includes(id)) timeline.setValue(metaballProp('r', id), Math.min(500, Math.max(8, r)));
  };

  const fileRef = useRef<HTMLInputElement>(null);
  const [image, setImage] = useState<Picture | null>(null);
  const [imageNote, setImageNote] = useState('');
  useEffect(() => {
    void restoredImage.then((saved) => saved && setImage((now) => now ?? saved));
  }, []);
  const pickImage = async (file: File) => {
    if (landing && !mayReplace()) return;
    try {
      const image = await readImage(file);
      setImage(image);
      setImageNote((await saveImage(image)) ? '' : IMAGE_NOT_KEPT);
      // From the landing page, the picture is the way in: upright, just covering.
      if (landing) startWith({ ...createProject(), bgKind: 'image', bgAngle: 0, bgScale: 360 });
    } catch {
      const note = "That file couldn't be read as an image.";
      if (landing) window.alert(note);
      else setImageNote(note);
    }
  };

  const videoRef = useRef<HTMLInputElement>(null);
  const [clip, setClip] = useState<Clip | null>(null);
  const [clipNote, setClipNote] = useState('');
  const [clipBusy, setClipBusy] = useState(false);
  useEffect(() => {
    void restoredClip.then((saved) => saved && setClip((now) => now ?? saved));
  }, []);
  const pickClip = async (file: File) => {
    if (clipBusy || (landing && !mayReplace())) return;
    setClipBusy(true);
    setClipNote('Reading video…');
    // From the landing page, the video is the way in, once it proves readable.
    let entering = landing;
    try {
      const { clip, trimmed } = await readClip(file, (done) => {
        setClipNote(`Reading video… ${Math.round(done * 100)}%`);
        if (!entering) return;
        entering = false;
        setClip(null);
        startWith({ ...createProject(), ...fillPatch('stripes', 'video') });
      });
      setClip(clip);
      fitToClip(clip.count);
      const notes = [trimmed && `Only the first ${MAX_SECONDS} seconds are used.`];
      setClipNote(notes.filter(Boolean).join(' '));
      if (!(await saveClip(clip))) notes.push(NOT_KEPT);
      setClipNote(notes.filter(Boolean).join(' '));
    } catch (e) {
      console.warn(e);
      const note = "That file couldn't be read as a video.";
      setClipNote(note);
      if (entering) window.alert(note);
    } finally {
      setClipBusy(false);
    }
  };

  /** One pass of a clip to the loop, unless there are keys to upset. */
  const fitToClip = (count: number) => {
    if (count > 1 && !Object.keys(timeline.anim.get().doc.tracks).length) timeline.setDuration(count / VIDEO_FPS);
  };

  const matteRef = useRef<HTMLInputElement>(null);
  const [matte, setMatte] = useState<Matte | null>(null);
  const [matteNote, setMatteNote] = useState('');
  const [matteBusy, setMatteBusy] = useState(false);
  useEffect(() => {
    void restoredMatte.then((saved) => saved && setMatte((now) => now ?? saved));
  }, []);
  const pickMatte = async (file: File) => {
    setMatteBusy(true);
    setMatteNote('Reading matte…');
    try {
      const { matte, trimmed } = await readMatte(file, (done) => setMatteNote(`Reading matte… ${Math.round(done * 100)}%`));
      setMatte(matte);
      if (projectRef.current.glassSource === 'metaballs') edit({ glassSource: 'matte' });
      fitToClip(matte.count);
      const notes = [trimmed && `Only the first ${MAX_SECONDS} seconds are used.`];
      setMatteNote(notes.filter(Boolean).join(' '));
      if (!(await saveMatte(matte))) notes.push(NOT_KEPT);
      setMatteNote(notes.filter(Boolean).join(' '));
    } catch (e) {
      console.warn(e);
      setMatteNote("That file couldn't be read as a video or picture.");
    } finally {
      setMatteBusy(false);
    }
  };

  // ---- landing --------------------------------------------------------------

  /** Starting over replaces the saved session, and there is no other copy. */
  const mayReplace = () => !canResume || window.confirm('Start over? Your last session will be replaced.');

  /** Replace the work whole, document and keys, and leave the landing page in
   *  motion, unless the system asks for less of it. */
  const startWith = (next: Project, anim: ReturnType<typeof sampleAnim> = { tracks: {}, duration: 6 }) => {
    docName.current = 'Untitled';
    history.reset();
    setProject((projectRef.current = next));
    timeline.replace(anim);
    timeline.setWork({ in: 0, out: anim.duration });
    timeline.seek(0);
    setSelected(null);
    setLanding(false);
    fitView.reset();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (next.metaballs.length && !timeline.transport.get().playing) timeline.toggle();
  };

  // ---- documents ------------------------------------------------------------

  const docRef = useRef<HTMLInputElement>(null);
  const [docBusy, setDocBusy] = useState(false);
  /** A video or matte still being read would land in the wrong document. */
  const fileBusy = docBusy || clipBusy || matteBusy;
  /** The opened file's name, which saving uses again. */
  const docName = useRef('Untitled');

  const saveDocument = async () => {
    if (fileBusy) return;
    setDocBusy(true);
    try {
      const { doc, muted, locked } = timeline.anim.get();
      const file = await packDocument({
        project: projectRef.current,
        anim: { tracks: doc.tracks, muted: [...muted], locked: [...locked], duration: doc.duration },
        work: timeline.transport.get().work,
        image,
        clip,
        matte,
      });
      download(file, `${docName.current}.${DOCUMENT_EXTENSION}`);
    } catch (e) {
      console.warn(e);
      window.alert("The document couldn't be saved.");
    } finally {
      setDocBusy(false);
    }
  };

  const [videoProgress, setVideoProgress] = useState<number | null>(null);
  /** The work area, written to an .mp4 named for the document. */
  const exportVideo = async () => {
    if (fileBusy || videoProgress !== null) return;
    setVideoProgress(0);
    try {
      // The encoder and muxer load on first use, not with the page.
      const { exportMp4 } = await import('./videoExport');
      const { doc, muted } = timeline.anim.get();
      await exportMp4({
        project: projectRef.current,
        anim: { tracks: doc.tracks, muted: [...muted], duration: doc.duration },
        fps: timeline.fps,
        work: timeline.transport.get().work,
        image: image?.bitmap ?? null,
        clip,
        matte,
        fileName: `${docName.current}.mp4`,
        onProgress: setVideoProgress,
      });
    } catch (e) {
      console.warn(e);
      window.alert(`Couldn't export the video.\n\n${e instanceof Error ? e.message : e}`);
    } finally {
      setVideoProgress(null);
    }
  };

  /** Replace the work whole, media included, with a saved document's. */
  const openDocument = async (file: File) => {
    if (fileBusy) return;
    setDocBusy(true);
    try {
      const next = await unpackDocument(file);
      if ((!landing || canResume) && !window.confirm('Open this document? The work you have now will be replaced.')) return;
      docName.current = file.name.replace(/\.[^.]*$/, '') || 'Untitled';
      history.reset();
      setProject((projectRef.current = next.project));
      timeline.replace(next.anim);
      timeline.setWork(next.work);
      timeline.seek(next.work.in);
      setImage(next.image);
      setClip(next.clip);
      setMatte(next.matte);
      setImageNote('');
      setClipNote('');
      setMatteNote('');
      setSelected(null);
      setLanding(false);
      fitView.reset();
      if (!next.image) forgetImage();
      else if (!(await saveImage(next.image))) setImageNote(IMAGE_NOT_KEPT);
      if (!next.clip) await forget('clip');
      else if (!(await saveClip(next.clip))) setClipNote(NOT_KEPT);
      if (!next.matte) await forget('matte');
      else if (!(await saveMatte(next.matte))) setMatteNote(NOT_KEPT);
    } catch (e) {
      window.alert((e as Error).message);
    } finally {
      setDocBusy(false);
    }
  };

  // ---- layout ---------------------------------------------------------------

  const stageAreaRef = useRef<HTMLDivElement>(null);
  const [stageWidth, setStageWidth] = useState(0);
  useLayoutEffect(() => {
    const el = stageAreaRef.current;
    if (!el) return;
    // The area is the app above the dock, so the dock is what the app has left.
    const ro = new ResizeObserver(() => {
      setStageWidth(el.clientWidth);
      setUnder(el.parentElement!.clientHeight - el.clientHeight);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [leftRolled, setLeftRolled] = useState(true);
  const [rightRolled, setRightRolled] = useState(true);
  /** Compact, the one plate open: left, right, or neither. */
  const [compactOpen, setCompactOpen] = useState<'left' | 'right' | null>(null);
  const compact = stageWidth > 0 && stageWidth < LEFT_W + RIGHT_W + GUTTER * 4 + MIN_ROOM;
  const phone = compact && stageWidth < PHONE_W;
  // In the zoomed column's own pixels, which the zoom scales back out to the
  // stage's width less the inset.
  const phoneW = (stageWidth - PLATE_INSET * 2 * PHONE_ZOOM) / PHONE_ZOOM;
  const columnClass = phone ? ' is-compact is-phone' : compact ? ' is-compact' : '';
  const leftCollapsed = compact ? compactOpen !== 'left' : leftRolled;
  const rightCollapsed = compact ? compactOpen !== 'right' : rightRolled;

  // The room the open plates leave, for the locked camera: beside a plate in
  // its column, or above a phone's sheet. Measured off the dock (the circle
  // and plate's wrapper), which is laid out open at once and never scaled, so
  // the camera knows where it's going while the plate is still scaling out.
  const leftDockRef = useRef<HTMLDivElement>(null);
  const rightDockRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = stageAreaRef.current;
    const docks = [leftDockRef.current, rightDockRef.current];
    if (!area || !docks[0] || !docks[1]) return;
    const measure = () => {
      const a = area.getBoundingClientRect();
      const next = { left: 0, right: 0, top: 0, bottom: 0 };
      docks.forEach((dock, i) => {
        if (!dock || (i === 0 ? leftCollapsed : rightCollapsed)) return;
        const d = dock.getBoundingClientRect();
        if (phone) {
          // A sheet at the column's foot: its top is the circle's foot, past
          // the gap and the drop, in the zoomed column's scale.
          const orb = dock.querySelector('.pp-dock-orb')?.getBoundingClientRect();
          if (!orb) return;
          const k = orb.height / 48;
          const drop = parseFloat(getComputedStyle(dock).getPropertyValue('--pp-dock-drop')) || 0;
          next.bottom = Math.max(next.bottom, a.bottom - (orb.bottom + (12 + drop) * k));
        } else if (i === 0) next.left = d.right - a.left;
        else next.right = a.right - d.left;
      });
      setRoom((prev) =>
        prev.left === next.left && prev.right === next.right && prev.top === next.top && prev.bottom === next.bottom ? prev : next,
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    docks.forEach((dock) => dock && ro.observe(dock));
    return () => ro.disconnect();
  }, [leftCollapsed, rightCollapsed, phone]);

  return (
    <div className="st-app plate-theme" style={phone ? ({ '--st-zoom': PHONE_ZOOM } as CSSProperties) : undefined}>
      <div ref={stageAreaRef} className="st-stage-area" style={{ '--st-under': `${under}px` } as CSSProperties}>
        <Stage
          project={project}
          image={image?.bitmap ?? null}
          clip={clip}
          status={clipBusy && project.bgKind === 'video' ? clipNote : ''}
          matte={matte}
          fitView={fitView}
          selected={selected}
          onSelect={setSelected}
          onMove={moveMetaball}
          onResize={resizeMetaball}
          onAdd={addMetaball}
        />

        {/* Undo | redo, a plate of its own in the row the rolled-up circles
            sit in: centred between the two columns, or compact on the stage. */}
        <HistoryButtons
          history={history}
          className="st-history"
          style={compact ? undefined : ({ '--history-offset': `${(LEFT_W - RIGHT_W) / 2}px` } as CSSProperties)}
        />

        <div className={`st-dock is-left${columnClass}`} style={{ width: phone ? phoneW : LEFT_W }}>
          <DockPanel
            ref={leftDockRef}
            align="start"
            title="Composition"
            icon={<DockIcon name="circles" />}
            width={phone ? phoneW : LEFT_W}
            reserve={0}
            sheet={phone}
            collapsed={leftCollapsed}
            onCollapsedChange={(c) => (compact ? setCompactOpen(c ? null : 'left') : setLeftRolled(c))}
          >
            <CompositionPanel
              shown={shown}
              selected={selected}
              hasImage={!!image}
              imageNote={imageNote}
              clipName={clip?.name ?? ''}
              clipNote={clipNote}
              clipBusy={clipBusy}
              edit={edit}
              onPick={setSelected}
              onAdd={() => addMetaball()}
              onImage={() => fileRef.current?.click()}
              onVideo={() => videoRef.current?.click()}
              fileBusy={fileBusy}
              onOpen={() => docRef.current?.click()}
              onSave={() => void saveDocument()}
              onExportVideo={() => void exportVideo()}
              videoProgress={videoProgress}
              onHome={goHome}
              lockView={lockView}
              onLockView={setLockView}
            />
          </DockPanel>
        </div>

        <div className={`st-dock${columnClass}`} style={{ width: phone ? phoneW : RIGHT_W }}>
          <DockPanel
            ref={rightDockRef}
            title="Glass"
            icon={<DockIcon name="dial" />}
            width={phone ? phoneW : RIGHT_W}
            reserve={0}
            sheet={phone}
            collapsed={rightCollapsed}
            onCollapsedChange={(c) => (compact ? setCompactOpen(c ? null : 'right') : setRightRolled(c))}
          >
            <GlassPanel
              shown={shown}
              selected={selected}
              matteName={matte?.name ?? ''}
              matteFrames={matte?.count ?? 0}
              matteNote={matteNote}
              matteBusy={matteBusy}
              edit={edit}
              onDelete={removeMetaball}
              onMatte={() => matteRef.current?.click()}
            />
          </DockPanel>
        </div>
      </div>

      <TimelineDock timeline={timeline} groups={groups} defaultCollapsed hideWhenCollapsed={['names', 'graph']} />

      <input
        ref={fileRef}
        type="file"
        accept={landing ? 'image/*,video/*' : 'image/*'}
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void (landing && !file.type.startsWith('image/') ? pickClip(file) : pickImage(file));
        }}
      />

      <input
        ref={videoRef}
        type="file"
        accept="video/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void pickClip(file);
        }}
      />

      <input
        ref={matteRef}
        type="file"
        accept="video/*,image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void pickMatte(file);
        }}
      />

      {/* Any file can be picked: a phone greys out an extension it doesn't know. */}
      <input
        ref={docRef}
        type="file"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void openDocument(file);
        }}
      />

      <Splash
        open={landing}
        loaded={restoredFiles}
        canResume={canResume}
        onResume={() => setLanding(false)}
        onSample={() => mayReplace() && startWith(sampleProject(), sampleAnim())}
        onImage={() => fileRef.current?.click()}
        onOpen={() => docRef.current?.click()}
      />
    </div>
  );
}
