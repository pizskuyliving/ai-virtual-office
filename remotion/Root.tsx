import { Composition } from 'remotion'
import { Short } from './Short'
import { contoh } from './contoh'
import type { PropsShort } from './tipe'
import { Cerita, durasiCerita, perkiraanKata, type PropsCerita } from './cerita/Cerita'
import { contohCerita } from './cerita/contoh'

// 30 fps, 1080x1920 (vertikal). Durasi mengikuti audio lewat calculateMetadata.
// Short = gaya tipografi/kartun, Cerita = format cerita pilihan.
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
      durationInFrames={900}
      defaultProps={{ naskah: contohCerita, kata: perkiraanKata(contohCerita), audio: null, handle: '@brainbites60s' } as PropsCerita}
      calculateMetadata={({ props }) => ({ durationInFrames: Math.ceil(durasiCerita(props.naskah, props.kata) * 30) })}
    />
  </>
)
