import { ambilAkun } from './repliz.ts'

// Menampilkan akun yang tersambung di Repliz, untuk mengisi REPLIZ_AKUN di .env.
if (!process.env.REPLIZ_ACCESS_KEY || !process.env.REPLIZ_SECRET_KEY) {
  console.error('Isi REPLIZ_ACCESS_KEY dan REPLIZ_SECRET_KEY di .env dulu (dari repliz.com/user/setting/api).')
  process.exit(1)
}
const akun = await ambilAkun()
if (!akun.length) console.log('Belum ada akun tersambung di Repliz.')
for (const a of akun) {
  const yt = /youtube/i.test(a.type ?? '') ? '   (YouTube sudah diunggah langsung, jangan dipilih)' : ''
  console.log(`${a._id}  ${a.type ?? '?'}  ${a.name ?? ''} @${a.username ?? ''}${a.isConnected === false ? '  [terputus]' : ''}${yt}`)
}
console.log('\nSalin _id akun yang dipilih ke .env, dipisah koma: REPLIZ_AKUN=id1,id2')
