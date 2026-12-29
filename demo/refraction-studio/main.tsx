import { createRoot } from 'react-dom/client';
import { App } from './App';

// The kit's styles (the timeline's among them), as the docs site loads them
// (faces separately — see the note atop index.css), then the plate theme the
// docs share, then the studio's layout. Order matters: each overrides the one
// before.
import '../../src/styles/fonts.css';
import '../../src/styles/index.css';
import '../plates.css';
import './studio.css';

// No StrictMode: the timeline is a module singleton with its own clock, and a
// double-run effect would dispose it.
createRoot(document.getElementById('root')!).render(<App />);
