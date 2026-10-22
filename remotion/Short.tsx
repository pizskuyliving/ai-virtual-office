import { Kartun } from './Kartun'
import { Tipografi } from './Tipografi'
import type { PropsShort } from './tipe'

// Gaya bawaan: tipografi (teks kinetik + alat peraga + tokoh sebagai narator di pojok).
// Naskah lama yang belum punya kolom `layar` tetap dirender dengan gaya kartun.
export const Short = (props: PropsShort) => (props.naskah.adegan.every((a) => a.layar?.length) ? <Tipografi {...props} /> : <Kartun {...props} />)
