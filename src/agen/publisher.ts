import { createReadStream } from 'node:fs'
import type { Video } from '../db.ts'
import { catat } from '../db.ts'
import { klienYoutube, youtubeSiap } from '../youtube.ts'
import { replizSiap } from '../repliz.ts'
import { BAHASA } from '../bahasa.ts'

// Label konten sintetis (containsSyntheticMedia) hanya wajib untuk konten realistis yang bisa menipu penonton
// (suara tiruan orang nyata, kejadian palsu yang tampak asli). Narasi fakta + animasi kartun tidak termasuk.
// Selalu diunggah PRIVATE dulu. Baru dibuka (public atau dijadwalkan) oleh agenCekYoutube
// setelah YouTube selesai memproses dan tidak menolaknya (copyright, duplikat, dll).
export async function agenPublisher(v: Video) {
  if (!youtubeSiap()) throw new Error('YouTube belum disambungkan: buka dashboard → Sambungkan YouTube')
  const p = JSON.parse(v.paket!)
  const res = await klienYoutube().videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: p.judul,
        // Paket baru sudah berisi hashtag (termasuk #shorts); paket lama belum.
        description: (/#shorts/i.test(p.deskripsi) ? p.deskripsi : `${p.deskripsi}\n\n#Shorts`).replace(/ Narration: AI voice\./, ''),
        tags: batasiTag(p.tag ?? []),
        categoryId: '27', // Education
        defaultLanguage: BAHASA,
        defaultAudioLanguage: BAHASA,
      },
      status: { privacyStatus: 'private', selfDeclaredMadeForKids: false, containsSyntheticMedia: false },
    },
    media: { body: createReadStream(v.video_path!) },
  })
  if (!res.data.id) throw new Error('YouTube tidak mengembalikan ID video')
  return { youtube_id: res.data.id, tahap: 'cekyt' }
}

/** YouTube menolak upload kalau total tag lebih dari 500 karakter (tag berspasi dihitung plus 2 tanda kutip). */
function batasiTag(tag: string[]) {
  const hasil: string[] = []
  let panjang = 0
  for (const t of tag.map((x) => x.replace(/[<>]/g, '').trim()).filter(Boolean)) {
    const biaya = t.length + (t.includes(' ') ? 2 : 0) + (hasil.length ? 1 : 0)
    if (panjang + biaya > 480) break
    hasil.push(t)
    panjang += biaya
  }
  return hasil
}

const jeda = (ms: number) => new Promise((r) => setTimeout(r, ms))
const MAKS_TUNGGU = 60 * 60_000 // proses YouTube biasanya 5-30 menit
const JEDA_CEK = 2 * 60_000
// Setelah "processed", tunggu sebentar lagi: hasil pemeriksaan hak cipta kadang menyusul.
const TUNGGU_SETELAH = 10 * 60_000

const ALASAN: Record<string, string> = {
  claim: 'diklaim pemilik hak cipta', copyright: 'melanggar hak cipta', duplicate: 'duplikat video lain', inappropriate: 'konten tidak pantas',
  legal: 'masalah hukum', length: 'terlalu panjang', termsOfUse: 'melanggar ketentuan', trademark: 'melanggar merek dagang',
  uploaderAccountClosed: 'akun ditutup', uploaderAccountSuspended: 'akun ditangguhkan',
}

/**
 * Cek setelah unggah: tunggu YouTube selesai memproses, pastikan tidak ditolak (copyright, duplikat, dll),
 * lalu buka videonya sesuai pilihan Bos (langsung public, atau dijadwalkan).
 * Catatan: klaim Content ID biasa (bukan penolakan) tidak dibuka YouTube lewat API; itu terlihat di YouTube Studio.
 */
export async function agenCekYoutube(v: Video) {
  if (!v.youtube_id) return { tahap: 'youtube' }
  const yt = klienYoutube()
  const mulai = Date.now()
  let selesaiProses = 0
  for (;;) {
    const r = await yt.videos.list({ id: [v.youtube_id], part: ['status', 'processingDetails'] })
    const it = r.data.items?.[0]
    if (!it) throw new Error(`Video ${v.youtube_id} tidak ditemukan di YouTube (dihapus?)`)
    const st = it.status!
    if (st.uploadStatus === 'rejected') throw new Error(`Ditolak YouTube: ${ALASAN[st.rejectionReason ?? ''] ?? st.rejectionReason}. Cek di YouTube Studio.`)
    if (st.uploadStatus === 'failed') throw new Error(`Gagal diproses YouTube: ${st.failureReason}`)
    if (st.uploadStatus === 'deleted') throw new Error('Video sudah dihapus di YouTube')
    if (st.uploadStatus === 'processed') {
      selesaiProses ||= Date.now()
      if (Date.now() - selesaiProses >= TUNGGU_SETELAH) break
    }
    if (Date.now() - mulai > MAKS_TUNGGU) throw new Error('YouTube belum selesai memproses setelah 1 jam, dicek lagi nanti')
    await jeda(JEDA_CEK)
  }
  catat(v.id, 'Yoga', 'lolos cek YouTube: tidak ada masalah hak cipta')

  const nanti = v.publish_at && Date.parse(v.publish_at) > Date.now() ? v.publish_at : undefined
  const privasi = process.env.YOUTUBE_PRIVASI || 'public'
  if (privasi !== 'private' || nanti) {
    try {
      await yt.videos.update({
        part: ['status'],
        requestBody: { id: v.youtube_id, status: { privacyStatus: nanti ? 'private' : privasi, publishAt: nanti, selfDeclaredMadeForKids: false, containsSyntheticMedia: false } },
      })
      catat(v.id, 'Yoga', nanti ? `dijadwalkan tayang ${nanti}` : `dibuka ${privasi}`)
    } catch (e) {
      // Project Google Cloud yang belum lolos audit: YouTube mengunci video API tetap private.
      catat(v.id, 'Yoga', `video tetap private (${e instanceof Error ? e.message.slice(0, 160) : e}). Buka manual di YouTube Studio sampai audit API disetujui.`)
    }
  }
  return { tahap: replizSiap() ? 'sosmed' : 'tayang' }
}
