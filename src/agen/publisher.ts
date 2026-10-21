import { createReadStream } from 'node:fs'
import type { Video } from '../db.ts'
import { klienYoutube, youtubeSiap } from '../youtube.ts'
import { replizSiap } from '../repliz.ts'
import { BAHASA } from '../bahasa.ts'

export async function agenPublisher(v: Video) {
  if (!youtubeSiap()) throw new Error('YouTube belum disambungkan: jalankan npm run login-youtube')
  const p = JSON.parse(v.paket!)
  // publishAt hanya dipakai jika masih di masa depan; kalau kosong, video langsung publik.
  const nanti = v.publish_at && Date.parse(v.publish_at) > Date.now() ? v.publish_at : undefined

  const res = await klienYoutube().videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: p.judul,
        description: `${p.deskripsi}\n\n#Shorts`,
        tags: p.tag,
        categoryId: '27', // Education
        defaultLanguage: BAHASA,
        defaultAudioLanguage: BAHASA,
      },
      status: {
        // Catatan: project Google Cloud yang belum lolos audit tetap dikunci "private" oleh YouTube.
        privacyStatus: nanti ? 'private' : (process.env.YOUTUBE_PRIVASI || 'public'),
        publishAt: nanti,
        selfDeclaredMadeForKids: false,
        containsSyntheticMedia: true,
      },
    },
    media: { body: createReadStream(v.video_path!) },
  })
  // Kalau Repliz diisi di .env, lanjut ke tahap sosmed (TikTok, IG, FB, dst).
  return { youtube_id: res.data.id ?? null, tahap: replizSiap() ? 'sosmed' : 'tayang' }
}
