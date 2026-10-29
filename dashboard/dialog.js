// Dialog bergaya pixel pengganti confirm/alert/prompt bawaan browser. Dipakai semua halaman dashboard.
//   await yakin('Judul', 'Pesan', { ok: 'Buang', jenis: 'tolak' })        -> true / false
//   await kabar('Pesan', 'Judul')                                          -> selesai saat ditutup
//   await tanya({ judul, pesan, isian: { label, wajib }, centang: '...' }) -> null (batal) atau { isi, centang }
;(() => {
  const css = `
  .dlg-latar { position:fixed; inset:0; z-index:1000; background:rgba(21,17,28,.62); display:flex; align-items:center; justify-content:center; padding:16px; animation:dlg-muncul .12s ease-out; }
  .dlg { width:min(460px, 100%); padding:22px 22px 18px; background:var(--kertas); border:4px solid var(--tinta); box-shadow:8px 8px 0 var(--tinta); animation:dlg-naik .16s ease-out; }
  .dlg .dlg-ikon { display:inline-block; width:28px; height:28px; line-height:22px; text-align:center; border:3px solid var(--tinta); font-family:var(--pixel); font-size:12px; margin-right:10px; vertical-align:middle; }
  .dlg .dlg-ikon.utama { background:var(--kuning); } .dlg .dlg-ikon.tolak { background:var(--merah); color:#fff; } .dlg .dlg-ikon.ok { background:var(--hijau); }
  .dlg h3 { display:inline; font-family:var(--pixel); font-size:11px; line-height:1.7; margin:0; vertical-align:middle; }
  .dlg p { margin:14px 0 0; font-size:14px; line-height:1.55; color:var(--teks); white-space:pre-line; }
  .dlg label.dlg-label { display:block; margin:14px 0 6px; font-size:13px; color:var(--redup); }
  .dlg textarea { width:100%; min-height:84px; resize:vertical; font:inherit; font-size:14px; box-sizing:border-box; }
  .dlg .dlg-centang { display:flex; gap:10px; align-items:flex-start; margin-top:12px; font-size:13px; line-height:1.45; cursor:pointer; }
  .dlg .dlg-centang input { width:18px; height:18px; margin:1px 0 0; accent-color:var(--toska); flex:none; }
  .dlg .dlg-tombol { display:flex; justify-content:flex-end; gap:10px; margin-top:20px; flex-wrap:wrap; }
  .dlg .dlg-galat { color:#B3261E; font-size:12px; margin-top:6px; min-height:1em; }
  @keyframes dlg-muncul { from { opacity:0 } } @keyframes dlg-naik { from { transform:translateY(10px); opacity:0 } }`
  document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }))

  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
  const IKON = { utama: '?', tolak: '!', ok: '✓' }

  /** Dialog umum. jenis: utama (pertanyaan), tolak (berbahaya/galat), ok (info). */
  window.tanya = ({ judul, pesan = '', ok = 'Ya', batal = 'Batal', jenis = 'utama', isian = null, centang = null }) =>
    new Promise((selesai) => {
      const latar = document.createElement('div')
      latar.className = 'dlg-latar'
      latar.innerHTML = `
        <div class="dlg" role="dialog" aria-modal="true">
          <span class="dlg-ikon ${jenis}">${IKON[jenis] ?? '?'}</span><h3>${esc(judul)}</h3>
          ${pesan ? `<p>${esc(pesan)}</p>` : ''}
          ${isian ? `<label class="dlg-label">${esc(isian.label ?? '')}</label><textarea class="px-input" placeholder="${esc(isian.placeholder ?? '')}">${esc(isian.awal ?? '')}</textarea><div class="dlg-galat"></div>` : ''}
          ${centang ? `<label class="dlg-centang"><input type="checkbox">${esc(centang)}</label>` : ''}
          <div class="dlg-tombol">
            ${batal ? `<button class="px-tombol" data-aksi="batal">${esc(batal)}</button>` : ''}
            <button class="px-tombol ${jenis === 'tolak' ? 'tolak' : jenis === 'ok' ? 'ok' : 'utama'}" data-aksi="ok">${esc(ok)}</button>
          </div>
        </div>`
      const teks = latar.querySelector('textarea')
      const kotak = latar.querySelector('input[type=checkbox]')
      const tutup = (hasil) => {
        document.removeEventListener('keydown', tombol, true)
        latar.remove()
        selesai(hasil)
      }
      const setuju = () => {
        if (isian?.wajib && !teks.value.trim()) {
          latar.querySelector('.dlg-galat').textContent = 'Wajib diisi.'
          teks.focus()
          return
        }
        tutup({ isi: teks ? teks.value.trim() : '', centang: kotak ? kotak.checked : false })
      }
      const tombol = (e) => {
        if (e.key === 'Escape') { e.stopPropagation(); tutup(null) }
        if (e.key === 'Enter' && (!teks || e.ctrlKey || e.metaKey)) { e.preventDefault(); setuju() }
      }
      latar.addEventListener('click', (e) => {
        const aksi = e.target.closest('[data-aksi]')?.dataset.aksi
        if (aksi === 'ok') setuju()
        else if (aksi === 'batal' || e.target === latar) tutup(null)
      })
      document.addEventListener('keydown', tombol, true)
      document.body.appendChild(latar)
      ;(teks ?? latar.querySelector('[data-aksi=ok]')).focus()
    })

  window.yakin = async (judul, pesan, opsi = {}) => (await tanya({ judul, pesan, ...opsi })) !== null
  window.kabar = async (pesan, judul = 'Gagal', jenis = 'tolak') => {
    await tanya({ judul, pesan, ok: 'Oke', batal: null, jenis })
  }
})()
