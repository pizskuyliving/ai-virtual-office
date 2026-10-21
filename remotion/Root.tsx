import { Composition } from 'remotion'
import { Short } from './Short'
import { contoh } from './contoh'
import type { PropsShort } from './tipe'

// 30 fps, 1080x1920 (vertikal). Durasi mengikuti audio lewat calculateMetadata.
export const Root = () => (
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
)
