import { Composition } from 'remotion'
import { Short } from './Short'
import { contoh } from './contoh'
import type { PropsShort } from './tipe'
import { Cerita, perkiraanKata } from './cerita/Cerita'
import { POMPEII_1 } from './cerita/episode'

const pilot = perkiraanKata(POMPEII_1)

// 30 fps, 1080x1920 (vertikal). Durasi mengikuti audio lewat calculateMetadata.
export const Root = () => (
  <>
  <Composition
    id="Short"
    component={Short}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={900}
    defaultProps={contoh as PropsShort}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(props.durasi * 30) })}
  />
  <Composition
    id="Cerita"
    component={Cerita}
    fps={30}
    width={1080}
    height={1920}
    durationInFrames={Math.ceil(pilot.durasi * 30)}
    defaultProps={{ episode: POMPEII_1, kata: pilot.kata, durasi: pilot.durasi, audio: null, handle: '@brainbites60s' }}
    calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(props.durasi * 30) })}
  />
  </>
)
