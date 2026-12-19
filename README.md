<div align="center">

# EdiTO

**A lyric-video editor that runs entirely in your browser — no install, no server, no Python.**

Drop in your artwork, audio and lyrics, let EdiTO time and style them automatically, fine-tune everything on a multi-track timeline, and export an MP4.

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/Vanilla_JavaScript-F7DF1E?logo=javascript&logoColor=black)
![No build step](https://img.shields.io/badge/build%20step-none-brightgreen)
![Dependencies](https://img.shields.io/badge/runtime%20dependencies-1%20(mp4--muxer)-blue)
![WebCodecs](https://img.shields.io/badge/export-WebCodecs%20→%20MP4-orange)
![Runs offline](https://img.shields.io/badge/runs-100%25%20in%20the%20browser-success)
![Browsers](https://img.shields.io/badge/browsers-Chrome%20%7C%20Edge%20(recommended)-4285F4?logo=googlechrome&logoColor=white)
![Hindi / Devanagari](https://img.shields.io/badge/text-Hindi%20%26%20Latin%20grapheme--aware-purple)
![License](https://img.shields.io/badge/CreativeCommon%20one-lightgrey)

</div>

---

## Contents

- [What it does](#what-it-does)
- [Quick start](#quick-start)
- [Workflow](#workflow)
- [Features](#features)
- [Keyboard and mouse](#keyboard-and-mouse)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Browser support](#browser-support)
- [Known limitations](#known-limitations)
- [Privacy](#privacy)
- [Credits and references](#credits-and-references)
- [Contributing](#contributing)
- [License](#license)

## What it does

EdiTO turns **artwork + audio + plain-text lyrics** into a finished lyric video. The preview you edit and the file you export are drawn by the **same renderer**, so what you see is what you get.

It is built for people who want the control of a video editor with the automatic steps of a template tool: a one-click **Auto-produce** does the first pass, and every result stays editable on the timeline.

## Quick start

1. Download or clone this folder.
2. Open **`index.html`** in Chrome or Edge. That is all — there is nothing to install or build.
3. Add your thumbnail / background art, audio and lyrics, then press **✨ Auto-produce**.
4. Check the result, then open the **Export** tab and press **Render MP4**.

> Prefer a local server? Any static server works, for example `npx serve .` or `python3 -m http.server`. Opening the file directly also works.

## Workflow

| Step | What you do | What EdiTO does |
|---|---|---|
| 1 | Add thumbnail, backgrounds, audio, lyrics (one line per row) | Decodes the audio and computes the spectrum, song sections and beats |
| 2 | Press **Auto-produce** | Estimates lyric timing, cuts backgrounds at song sections, matches colours to the art, suggests a mood, adds an intro title |
| 3 | Correct timing with **Tap-sync** (tap a key as each line starts) | Replaces the estimate with your exact timing |
| 4 | Edit on the timeline and in the preview | Live preview, snapping, undo/redo, autosave |
| 5 | **Check project**, then **Render MP4** | Renders frame by frame and muxes video + audio into an MP4 |

## Features

### Automation
- **Auto-produce everything** — lyric timing, background cuts at song sections, palette matching, mood, intro title.
- **Time lyrics from audio** — an estimate from the detected vocal region and song sections (use Tap-sync for exact timing).
- **Suggest a vibe from artwork** — picks one of 14 moods from the picture's brightness, hue and saturation.
- **Auto-place lyrics** — alternate left/right, zig-zag, four corners, or a different spot per song section.
- **Check project** — pre-export checks for missing art/audio, untimed or overlapping lyric lines and more.
- **Autosave** — project and media are kept in the browser and restored when you come back.

### Timeline and editing
- Multi-track timeline: backgrounds, overlays, cutouts, text boxes, equalizer, lyrics and audio waveform.
- Drag, trim, split, duplicate, ripple-edit lyrics, markers.
- Snapping to the playhead, clip edges, markers, detected beats and song sections (hold **Alt** to disable).
- Unlimited undo/redo.
- Direct manipulation in the preview: click to select, drag to move, corner handles to scale, rotate handle, snap guides, drop image files straight onto the preview.

### Lyrics
- Hindi/Devanagari-aware text layout (words and grapheme clusters via `Intl.Segmenter`).
- Looks gallery with animated previews: word, line or character animation, stagger, easing, highlight/karaoke fill, glow, plate.
- **Per-line placement** — every lyric line can have its own position, size, rotation and alignment; drag a line in the preview and only that line moves (or choose "this line → end" / "all lines").
- Export `.lrc` and `.srt`.

### Scene
- Unlimited **backgrounds** with transitions (fade, blur, slide, zoom, wipe, flash), camera move and colour grade.
- Unlimited **paper-cut cutouts** and **overlay images** with motion, blend modes and "boil" animation.
- Light-effect overlays: light leak, warm glow, film dust, cinema bars.
- Unlimited **text boxes** with any font, placeable anywhere.
- **30 particle effects**, two layered at once, with speed / size / opacity / beat reaction: leaves, snow, rain, sakura, marigold, hearts, sparkles, glitter, shooting stars, sky lanterns, bubbles, mist, butterflies, feathers, dandelion, fireworks, aurora, light rays, ash, lightning, orbs, balloons, confetti, fireflies, embers and more.
- **14 one-click vibes** combining grade, particles, text look, equalizer and overlays.

### Equalizer
- A free item: place it anywhere, resize, rotate, put it behind or in front of the lyrics, and give it its own start and end time.
- 12 styles: mirrored bars, floor bars, capsules, LED blocks, spikes, smooth wave, mountain, layered ribbons, radial burst, dotted ring, pulse rings, dots.

### Export
- MP4 (H.264, with VP9/AV1 fallback) at 720p, 1080p, 1440p or 4K, 24/30/60 fps.
- Audio muxed as AAC, or Opus where the browser has no AAC encoder.
- Rendered offline frame by frame, so quality does not depend on your computer keeping up in real time.

## Keyboard and mouse

| Action | Shortcut |
|---|---|
| Play / pause | `Space` |
| Step one frame (one second) | `←` / `→` (`Shift` + arrows) |
| Jump to start / end | `Home` / `End` |
| Split selected clip at the playhead | `S` |
| Add marker | `M` |
| Delete selected clip (lyric line: clear its timing) | `Delete` |
| Duplicate | `Ctrl/⌘ + D` |
| Undo / redo | `Ctrl/⌘ + Z` / `Ctrl/⌘ + Shift + Z` |
| Nudge selected item | `Alt + arrows` (`Shift` = larger) |
| Resize item under the pointer | Mouse wheel (`Shift` + wheel rotates) |
| Zoom timeline / scroll sideways | `Ctrl + wheel` / `Shift + wheel` |
| Disable snapping while dragging | hold `Alt` |
| Edit a text box or lyric line's words | Double-click it in the preview |

## How it works

- **One renderer, two outputs.** `Renderer.render(ctx, t)` draws a frame as a pure function of time. The live preview and the exporter both call it.
- **Export.** Frames are encoded with the [WebCodecs](https://www.w3.org/TR/webcodecs/) `VideoEncoder` (and `AudioEncoder`) and muxed into MP4 with [mp4-muxer](https://github.com/Vanilagy/mp4-muxer).
- **Audio analysis, in plain JavaScript.** Audio is decoded with the Web Audio API; EdiTO computes its own FFT (2048 points, 64 log-spaced bands, 60 Hz) for the equalizer.
- **Song sections.** Boundaries come from a Foote novelty curve: a checkerboard kernel slid along a self-similarity matrix of the spectrum.
- **Onsets/beats for snapping.** Half-wave spectral flux with an adaptive threshold.
- **Palette extraction.** Deterministic k-means (k = 5) on a 64×36 thumbnail.
- **Text.** Hindi lines are split into words and grapheme clusters with `Intl.Segmenter` so conjuncts and matras are never broken apart.
- **Persistence.** Project JSON in `localStorage`; original image and audio files in IndexedDB.

## Project structure

```
EdiTO/
├── index.html            # page shell and script order
├── css/
│   └── style.css         # dark editor theme
└── js/
    ├── vendor/
    │   └── mp4-muxer.js  # MP4 container writer (third-party, inlined UMD build)
    ├── render.js         # the renderer: backgrounds, layers, text, lyrics, post effects
    ├── particles.js      # extra particle effects
    ├── eq.js             # equalizer styles and drawing
    ├── audio.js          # decode, FFT spectrum, peaks, vocal region, lyric file parsing
    ├── export.js         # WebCodecs video/audio encoding and MP4 muxing
    ├── auto.js           # sections, auto backgrounds, palette, vibes, Auto-produce
    ├── core.js           # shared state, project save/load, media loading
    ├── lyricpos.js       # per-line lyric placement
    ├── smart.js          # vibe suggestion, auto lyric layout, pre-export checks
    ├── history.js        # undo/redo and the IndexedDB media store
    ├── panels.js         # side panels: media, lyrics, looks, scene, equalizer, export
    ├── items.js          # item list and inspector
    ├── stage.js          # preview interaction (select, move, scale, rotate, drop)
    ├── timeline.js       # the multi-track timeline
    └── main.js           # boot, transport, shortcuts, render loop
```

There is no bundler, transpiler or package manager. Scripts are classic `<script>` tags that share one global scope, so **load order in `index.html` matters**.

## Browser support

| Browser | Status |
|---|---|
| Chrome / Edge (desktop) | Recommended — full WebCodecs support |
| Other Chromium browsers | Should work if `VideoEncoder` is available |
| Safari, Firefox | Editing works; MP4 export depends on WebCodecs support in your version |

Export needs a secure context. `file://` and `http://localhost` qualify; plain `http://` on a network address does not.

## Known limitations

- **Automatic lyric timing is an estimate.** It is a starting point; use **Tap-sync** for accurate timing.
- **Tempo/BPM detection was removed** because it was not reliable; beat snapping uses detected onsets instead.
- **AAC export is not verified on every browser.** Where no AAC encoder exists EdiTO falls back to Opus in the MP4 — some older players may not play it.
- **Fonts come from Google Fonts**, so a network connection is needed the first time for the font choices to appear; without it the browser substitutes a system font. For fully offline use, self-host the font files.
- **Long, high-resolution exports are limited by your hardware encoder** and need the tab kept in the foreground.
- The vibe suggestion is a simple colour rule, not an understanding of the image.

## Privacy

Everything happens on your device. Your images, audio and lyrics are never uploaded; there is no backend and no analytics. The only network requests are for the web fonts.

## Credits and references

**Libraries and specifications**
- [mp4-muxer](https://github.com/Vanilagy/mp4-muxer) — Vanilagy (MIT). Writes the MP4 container.
- [WebCodecs](https://www.w3.org/TR/webcodecs/) — W3C. Hardware-accelerated video/audio encoding in the browser.
- [Unicode UAX #29: Text Segmentation](https://unicode.org/reports/tr29/) — word and grapheme boundaries, used through `Intl.Segmenter`.
- [Google Fonts](https://fonts.google.com/) — typefaces, each under its own open licence (mostly SIL OFL).

**Methods**
- J. Foote, "Automatic audio segmentation using a measure of audio novelty," *IEEE ICME*, 2000 — song-section detection.
- J. P. Bello et al., "A tutorial on onset detection in music signals," *IEEE Trans. Speech and Audio Processing* 13(5), 2005 — onset detection.
- D. P. W. Ellis, "Beat tracking by dynamic programming," *J. New Music Research* 36(1), 2007 — background for the tempo work that was evaluated and removed.

## Contributing

Issues and pull requests are welcome. Please:

1. Keep it dependency-free and build-free.
2. Run the syntax check on every JS file before committing.
3. If you add a script, add it to `index.html` in the right order and mention it in the structure list above.
4. Test the change in the preview **and** in an exported MP4 — they must match.

## License

Choose a licence before publishing and update the badge at the top. [MIT](https://choosealicense.com/licenses/mit/) is a common permissive choice. Third-party code keeps its own licence: `js/vendor/mp4-muxer.js` is MIT (© Vanilagy) — keep its licence notice with the file.
