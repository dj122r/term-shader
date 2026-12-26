# term-shader

Procedural 60fps shader spinners for your terminal. Zero dependencies.

![term-shader demo](./demo.gif)

## Quick Start (CLI)

```bash
npx term-shader demo                       # preview every effect
npx term-shader -e fire -- npm install     # spin while a command runs
npx term-shader -e plasma -- sleep 5       # plasma, for 5 seconds
```

## Quick Start (API)

```ts
import { Renderer, ansi } from 'term-shader';
const spinner = new Renderer({ label: 'Working...' });
spinner.start((ms, frame) => [`${ansi.rgb(255, 140, 0)}frame ${frame} · ${Math.round(ms)}ms`]);
setTimeout(() => spinner.stop(), 3000);
```

## Effects

| Effect | Look |
| --- | --- |
| `fire` | Braille flames that grow with progress |
| `plasma` | Blue-to-emerald block shading (default) |

## Options

CLI:

| Option | Default | Description |
| --- | --- | --- |
| `-e, --effect` | `plasma` | Effect to render: `fire` or `plasma` |
| `-h, --help` | | Show usage |

API (`new Renderer(options)`):

| Option | Default | Description |
| --- | --- | --- |
| `fps` | `60` | Frames per second |
| `label` | `Loading...` | Printed once when the output is not a TTY |
| `clearOnStop` | `true` | Erase the animation on stop |
| `stream` | `process.stdout` | Output stream |

## Contributing New Shaders

1. Add `src/shaders/your-effect.ts` that exports a `Shader`:

```ts
import { paint, type Shader } from './common.js';

export const pulse: Shader = (width, height, time, progress) =>
  paint(width, height, (x, y) => ['•', [255, 255 * progress, 255]]);
```

2. Register it in the `EFFECTS` map in `src/cli.ts`.

That's it. Open a PR when it looks good.

## License

MIT
