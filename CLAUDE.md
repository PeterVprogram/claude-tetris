# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Layout

The working directory `03-practica/` only contains the git repository `claude-tetris-practica/`. All code and git operations live inside that subfolder.

The project is a vanilla JavaScript Tetris using HTML5 Canvas. It has no `package.json`, build step, linter or test suite. README and UI text are in Spanish.

## Running

Open `claude-tetris-practica/index.html` in a browser, or serve the folder statically (e.g. `python -m http.server 8000` from inside `claude-tetris-practica/`).

## Architecture

Three files: `index.html`, `style.css`, `game.js`. `game.js` is loaded as a classic script (not a module) and holds all logic as top-level functions and shared mutable globals (`board`, `current`, `next`, `score`, `lines`, `level`, `paused`, `gameOver`, `dropInterval`, `dropAccum`, `animId`). It looks up DOM elements by id at load time, so renaming an id in `index.html` breaks `game.js`.

Key points that span several functions:

- Board is a `ROWS x COLS` matrix. `0` is empty; `1-7` index into both `COLORS` and `PIECES`, so piece type, shape value and color share one index.
- `lockPiece()` is the single path for ending a piece: `merge()`, `clearLines()`, `spawn()`. Soft drop, hard drop and the gravity tick in `loop()` all end there.
- `spawn()` promotes `next` to `current`. It calls `endGame()` when the new piece collides, and it also redraws the preview canvas.
- `loop()` is driven by `requestAnimationFrame`. Pause and game over stop it with `cancelAnimationFrame(animId)`. Unpausing restarts it by calling `loop` directly after resetting `lastTime`. `init()` doubles as restart.
- Rotation (`tryRotate`) uses simple horizontal kicks `[0, -1, 1, -2, 2]`, not SRS. Pieces are rotated by transposing the matrix, so `I` and `O` use 4x4 and 2x2 matrices.
- Level and speed are recomputed in `clearLines()`: `level = floor(lines/10)+1`, `dropInterval = max(100, 1000 - (level-1)*90)`.

## Gotchas

- Canvas pixel size is hard-coded in `index.html` (`board` 300x600, `next-canvas` 120x120). If you change `COLS`, `ROWS` or `BLOCK` in `game.js`, update the canvas `width`/`height` to `COLS*BLOCK` x `ROWS*BLOCK`.
- The next-piece preview assumes a 4x4 grid and a fixed 30px block size (`drawNext`).
- The keydown handler calls `updateHUD()` after every key press, so HUD changes made inside handlers are refreshed anyway.
