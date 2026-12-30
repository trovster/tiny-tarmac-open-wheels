![Tiny Tarmac: Open Wheels. Little single-seater racing cars fighting over a corner, with a sky blue one in front.](public/assets/img/og-image.jpg)

# Tiny Tarmac: Open Wheels

> **Brake late, not never.**

[![Play Tiny Tarmac: Open Wheels](play-the-game.svg)](https://tiny-tarmac-open-wheels.games.trovster.com)
<br>
[Find out more](https://games.trovster.com/tiny-tarmac/open-wheels/)

Six single-seaters, six circuits, and a battery that fills when you leave the braking late or ride the kerbs. Boards beside the road and yellow stripes on it count down to each big corner: three, two, one, now.

One of the Tiny Tarmac **Flat Out** games: racing games, set in the same small world as [Tiny Tarmac](https://games.trovster.com/tiny-tarmac/), with no parcels and no red truck.

## How to play

Start at the back, and finish in the top three to open the next track. **Braking late fills the battery**, and so does riding the kerbs, though not as quickly. Holding Boost empties it. Braking early fills nothing, and not braking at all is how you meet the tyres.

- **Tow:** right behind another car the air is thin, and it pulls you along. Tuck in, then pull out and pass.
- **Wings:** the faster you go, the harder the car grips, so quick corners are quicker than they look.
- **Kerbs** fill the battery for as long as two wheels are on them. They're on the inside of each corner, and on the outside on the way out.
- **Grass** fills nothing, and slows you down.
- **Hills** slow you on the way up, and pay it back on the way down.

Choose a track and your rivals, then a car. Each has its own colour and its own number, from 00 to 99. Drag the turntable to turn the car round yourself.

| Track | | Laps |
| --- | --- | --- |
| 1. Lakeside | Wide and quick round a lake, in the morning | 3 |
| 2. Lone Star | Up the hill to a hairpin and down through the esses, past a very large flag, at midday | 3 |
| 3. Tall Trees | A long climb through the forest, with a chicane to finish, under grey skies | 2 |
| 4. Wet Weekend | An old airfield, in the rain it deserves | 2 |
| 5. Over & Under | A figure of eight, with a bridge where it crosses itself, at sunset | 3 |
| 6. Tight Squeeze | Along the sea, then through a castle where it doesn't fit, at night | 3 |

Each track has three stars, for winning against three kinds of rival. A harder win earns the easier stars as well.

| Rivals | |
| --- | --- |
| **Polite** | Slower, and they wait for you if you fall behind |
| **Pushy** | Quicker, and they'll use a gap |
| **Rude** | Nearly as quick as you, and they'll make a gap |

| Car | |
| --- | --- |
| **Angel** | Has a halo. Good at everything |
| **Monty** | No wings. The quickest away, with a lower top speed |
| **Disco** | The most grip, and slower to get going |
| **Maggie** | The fastest, with boost that lasts longer, but slow to leave and the worst in corners |

| | Keyboard | Touch |
| --- | --- | --- |
| Steer | ← → or A D | Left thumb |
| Drive | ↑ or W | Drive |
| Brake and reverse | ↓ or S | Brake |
| Handbrake | Space | Skid |
| Boost | B | Boost |
| Back to the middle of the road | R | ↻ |
| Pause / mute | P or Escape / M | Buttons |

It runs offline once it has loaded, and can be added to a phone's home screen.

## Development

```bash
npm install
npm run dev          # http://localhost:5173/
npm test             # the tracks, the driving, the rivals, the rules, and the brand files
npm run build
npm run artwork      # icons, logo, artwork, social card and launch images: see docs/artwork.md
node tests/play.mjs  # the computer races every track at every difficulty, and prints the times
```

`?track=5` starts a race straight away, with `&manners=3` to choose the rivals, and `?unlock` opens every track.

`src/game/Tracks.ts` has the tracks: a list of corners, each with a radius, and how high the road is on the way round. `Track.ts` turns those into a road, finds where it crosses itself, and works out the quickest line. `Car.ts` is the driving, `Driver.ts` the rivals and `Race.ts` the rules, at a fixed 120 steps a second. None of those draw anything. `src/world/World.ts` builds the road, the barriers and the bridge, a few milliseconds at a time so that the menus stay smooth, with `Land.ts` for the ground, `Country.ts` for what stands on it and `Town.ts` for the city. `src/cars.ts` makes the cars, each from a handful of curves, and `Showroom.ts` draws the garage. Three.js, TypeScript and Vite; every model and sound is made in code.
