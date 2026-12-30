// Lets the computer drive whole races and prints how it got on: node tests/play.mjs
import { modules } from './harness.mjs'
const { server, result: [{ TRACKS }, { Track }, { Race, MANNERS, ordinal }, { CARS }] } = await modules(['game/Tracks', 'game/Track', 'game/Race', 'game/Car'])
for (const def of TRACKS) {
  const track = new Track(def)
  console.log(`\n${def.name}: ${track.length.toFixed(0)} m, ${track.bends.length} corners`)
  for (const car of CARS) { // an empty road: what the car can do
    const race = new Race(track, { manners: 2, car, auto: true }); race.racers.length = 1
    while (!race.player.finish) race.step(1 / 120)
    console.log(`  Alone   ${car.name.padEnd(8)}      you ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s, late ${(race.bravery * 100).toFixed(0)}%`)
  }
  for (const [m, { name }] of MANNERS.entries()) for (const car of m === 2 ? CARS : [CARS[0]]) {
    const race = new Race(track, { manners: m, car, auto: true })
    let hits = 0, recovered = 0, top = 0, kerb = 0, t = 0
    const recover = race.recover.bind(race); race.recover = r => { recovered++; recover(r) }
    while (!race.racers.every(r => r.finish) && race.time < 400) {
      race.step(1 / 120); t++
      for (const { car: c } of race.racers) { if (c.hit > 4) hits++; c.hit = 0 }
      top = Math.max(top, race.player.car.v); if (race.player.car.kerb) kerb++
    }
    const [first] = race.order
    console.log(`  ${name.padEnd(7)} ${car.name.padEnd(8)} ${ordinal(race.place)}  you ${race.player.finish.toFixed(1)}s, best lap ${race.bestLap.toFixed(2)}s, top ${top.toFixed(0)} m/s, kerbs ${(kerb / t * 100).toFixed(0)}%, late ${(race.bravery * 100).toFixed(0)}% | rivals ${race.racers.slice(1).map(r => r.finish.toFixed(1)).join(' ')} | first ${first.name} | hard hits ${hits}, stuck ${recovered}`)
  }
}
await server.close()
