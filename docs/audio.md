# Stack: Audio (US-5.2, US-5.4)

All sound is synthesized with Web Audio; there are no audio asset files. Sound effects are in `src/audio/sfx.js` (see [feedback.md](feedback.md)); the background music is in `src/audio/music.js`. `main.js` unlocks audio and starts the looping music on the first keydown or pointerdown so browser autoplay rules are respected; the shared `SoundBoard` AudioContext is reused, and missing/blocked audio silently leaves the game working.

## Base track (T-5.4.1)

`MUSIC` defines a quiet, cheerful 32-bar loop in C major: 4 beats per bar at 0.5 s (120 BPM), 128 beats = **64 seconds** (~1 minute). It has two synthesized parts, both routed through their own quiet gain nodes:

- **Pad:** soft sine chords, one per 4-beat bar (Cmaj7-free bright triads: C, G, Am, F, Em; 4 notes each, MIDI 40–60), with a 0.35 s attack and 0.6 s release, gain `0.016`.
- **Arpeggio:** a bright triangle pluck on every beat (`chord tones + 24`, MIDI 64–84) cycling through four per-bar index patterns, gain `0.014`.

The 32-bar progression is an upbeat I–V–vi–IV / I–IV–V–I set of phrases ending each section on a major chord:

```
C G Am F | C G F G | C Em F G | Am F G C
F C G Am | F C G G | C F C G  | Am F G C
```

`MusicPlayer` schedules steps against `ctx.currentTime` with a 0.4 s lookahead every 100 ms, wraps the step counter at 128 to loop forever, and schedules each chord pad once at its bar start plus one arpeggio note per beat. The base pad and arpeggio keep playing in the title, lobby, level select and levels.

## Player layers and stack harmony (T-5.4.2)

Each player has a 32-beat (16 s) layer cycle repeated four times over the 64 s base loop:

- **P1 solo** is a bouncy C-major melody on the even beats (`C5 E5 G5 E5 A5 G5 E5 D5 …`); **P1 harmony** is a brighter arpeggio line on the same even beats.
- **P2 solo** answers on the odd beats (`G4 B4 D5 B4 …`), so while the squares are apart the two solo layers alternate instead of clashing.
- **P2 harmony** joins the even beats under P1 harmony in consonant thirds/fourths/fifths (`C5 E5 G5 E5 …`).

The solo and harmony versions of each player's layer are scheduled into separate persistent voice gain nodes (`p1Solo`, `p1Harmony`, `p2Solo`, `p2Harmony`). `GameScene.step` checks whether either square is standing on its partner (`isOnPartner`) and calls `music.setStacked(stacked, dt)`.

- `createMusicMix` / `updateMusicMix` maintain a `blend` from 0 (apart/solo) to 1 (stacked/harmony), moving linearly over `MUSIC.crossfadeTime` = 0.8 s.
- `mixGains(blend)` crossfades linearly: solo gains `0.02 × (1 - blend)`, harmony gains `0.02 × blend`; base and arpeggio stay constant.
- `MusicPlayer.applyMix()` writes these gains each step, so stacking crossfades smoothly over 0.8 s; unstacking fades back.
- Player layers are active only inside a level (`setLevelActive`), muted in the title/lobby/level select while the base and arpeggio continue. Starting a level resets the blend to the solo side.

## Muting music

Press **M** or click the `music: on/off [M]` label in the title, lobby, level select or in-game bottom bar to mute/unmute the music. `MusicPlayer.setMuted` / `toggleMuted` zero all music voice gains; the loop scheduler keeps its place, so unmuting resumes seamlessly. Sound effects are not affected.

`test/music.test.js` covers the 64-second 32-bar loop and quiet gains, arpeggio/pad scheduling, consonant harmony vs alternating solo lines, crossfade blend/gains in both directions, mute/unmute voice gains, MIDI-to-Hz, MusicPlayer scheduling/looping and voice gain control with a fake AudioContext, and missing/blocked audio fallback.
