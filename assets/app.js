const URL_LAP = 'api/lapangan.php';
const URL_BOOK = 'api/booking.php';
const URL_AUTH = 'api/auth.php';
const OPEN = 8, CLOSE = 23; // jam operasional papan jadwal
const LABEL = { pending: 'Menunggu', dikonfirmasi: 'Dikonfirmasi', selesai: 'Selesai', batal: 'Batal' };

const hariIni = () => new Date().toLocaleDateString('sv-SE');
const S = { lap: [], book: [], tanggal: hariIni(), admin: false, user: null };

const $ = (sel) => document.querySelector(sel);
const pad = (n) => String(n).padStart(2, '0');
const rupiah = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => el.classList.remove('show'), 4000);
}

async function api(url, method = 'GET', body) {
  const res = await fetch(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan');
  return data;
}

async function load() {
  try {
    [S.lap, S.book] = await Promise.all([api(URL_LAP), api(URL_BOOK)]);
    render();
  } catch (e) {
    toast('Gagal memuat data: ' + e.message);
  }
}

function render() {
  renderBoard();
  if (S.admin) { renderBooking(); renderLap(); }
}

/* ---------- Peran: pengunjung atau admin ---------- */
function showTab(name) {
  document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x.dataset.tab === name));
  document.querySelectorAll('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + name; });
}
document.querySelectorAll('.tabs button').forEach((btn) => { btn.onclick = () => showTab(btn.dataset.tab); });

function applyRole() {
  document.querySelectorAll('.admin-only').forEach((el) => { el.hidden = !S.admin; });
  $('#btn-auth').textContent = S.admin ? `Keluar (${S.user})` : 'Masuk Admin';
  $('#b-status-wrap').hidden = !S.admin;
  $('#b-hint').hidden = S.admin;
  $('#hint').textContent = S.admin
    ? 'Klik blok berwarna untuk mengubah booking, atau klik area kosong untuk menambah.'
    : 'Klik area kosong pada jam yang kamu mau untuk memesan. Blok berwarna sudah terisi.';
  if (!S.admin) showTab('jadwal');
}

const dlgA = $('#dlg-auth'), formA = $('#form-auth');

$('#btn-auth').onclick = async () => {
  if (S.admin) {
    await api(URL_AUTH, 'DELETE');
    S.admin = false; S.user = null;
    applyRole();
    await load();
    toast('Berhasil keluar');
  } else {
    formA.reset();
    $('#err-a').textContent = '';
    dlgA.showModal();
  }
};

formA.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const r = await api(URL_AUTH, 'POST', Object.fromEntries(new FormData(formA)));
    S.admin = true; S.user = r.username;
    dlgA.close();
    applyRole();
    await load();
    toast('Selamat datang, ' + r.username);
  } catch (err) {
    $('#err-a').textContent = err.message;
  }
});

/* ---------- Papan jadwal ---------- */
function renderBoard() {
  $('#tanggal').value = S.tanggal;
  const aktif = S.lap.filter((l) => l.status === 'aktif');
  const hari = S.book.filter((b) => b.tanggal === S.tanggal && b.status !== 'batal');

  if (S.admin) {
    const omzet = hari.reduce((a, b) => a + Number(b.total_harga), 0);
    const menunggu = hari.filter((b) => b.status === 'pending').length;
    $('#stats').innerHTML = `<span><b>${hari.length}</b> booking</span><span><b>${menunggu}</b> menunggu</span><span><b>${rupiah(omzet)}</b></span>`;
  } else {
    $('#stats').innerHTML = `<span><b>${hari.length}</b> slot terisi</span>`;
  }

  const span = (CLOSE - OPEN) * 60;
  const head = Array.from({ length: CLOSE - OPEN }, (_, i) => `<div>${pad(OPEN + i)}</div>`).join('');
  let html = `<div class="b-inner"><div class="b-row b-head"><div class="b-name"></div><div class="hours">${head}</div></div>`;

  if (!aktif.length) html += '<p class="empty">Belum ada lapangan aktif.</p>';

  for (const l of aktif) {
    const slots = hari.filter((b) => b.lapangan_id == l.id).map((b) => {
      const a = Math.max(toMin(b.jam_mulai), OPEN * 60);
      const z = Math.min(toMin(b.jam_selesai), CLOSE * 60);
      if (z <= a) return '';
      const nama = S.admin ? esc(b.nama_pemesan) : (b.status === 'pending' ? 'Menunggu' : 'Terisi');
      return `<div class="slot s-${b.status}" data-id="${b.id}"
        style="left:${((a - OPEN * 60) / span) * 100}%;width:${((z - a) / span) * 100}%"
        title="${nama} (${b.jam_mulai}-${b.jam_selesai})">
        <strong>${nama}</strong>${b.jam_mulai}-${b.jam_selesai}</div>`;
    }).join('');
    html += `<div class="b-row">
      <div class="b-name">${esc(l.nama)}<small>${esc(l.jenis)} &middot; ${rupiah(l.harga_per_jam)}/jam</small></div>
      <div class="timeline" data-id="${l.id}">${slots}</div></div>`;
  }
  $('#board').innerHTML = html + '</div>';
}

$('#board').addEventListener('click', (e) => {
  const slot = e.target.closest('.slot');
  if (slot) {
    if (S.admin) openBooking(S.book.find((b) => b.id == slot.dataset.id));
    else toast('Jam ini sudah terisi, pilih jam lain.');
    return;
  }
  const tl = e.target.closest('.timeline');
  if (!tl) return;
  const r = tl.getBoundingClientRect();
  const jam = OPEN + Math.floor(((e.clientX - r.left) / r.width) * (CLOSE - OPEN));
  openBooking(null, {
    lapangan_id: tl.dataset.id,
    tanggal: S.tanggal,
    jam_mulai: pad(jam) + ':00',
    jam_selesai: pad(Math.min(jam + 1, CLOSE)) + ':00',
  });
});

function geser(n) {
  const d = new Date(S.tanggal + 'T00:00:00');
  d.setDate(d.getDate() + n);
  S.tanggal = d.toLocaleDateString('sv-SE');
  renderBoard();
}
$('#prev').onclick = () => geser(-1);
$('#next').onclick = () => geser(1);
$('#hariini').onclick = () => { S.tanggal = hariIni(); renderBoard(); };
$('#tanggal').onchange = (e) => { if (e.target.value) { S.tanggal = e.target.value; renderBoard(); } };
$('#add-booking-jadwal').onclick = () => openBooking(null);

/* ---------- Tabel booking (admin) ---------- */
function aksiStatus(b) {
  const btn = (st, txt, cls = '') => `<button class="${cls}" data-set="${b.id}" data-status="${st}">${txt}</button>`;
  if (b.status === 'pending') return btn('dikonfirmasi', 'Konfirmasi', 'ok') + btn('batal', 'Tolak', 'danger');
  if (b.status === 'dikonfirmasi') return btn('selesai', 'Selesai', 'ok') + btn('batal', 'Batalkan', 'danger');
  return '';
}

function renderBooking() {
  const f = $('#f-tanggal').value, st = $('#f-status').value;
  const rows = S.book.filter((b) => (!f || b.tanggal === f) && (!st || b.status === st));
  $('#tb-booking').innerHTML = rows.length
    ? rows.map((b) => `<tr>
        <td>${esc(b.nama_pemesan)}</td><td>${esc(b.no_hp || '-')}</td><td>${esc(b.nama_lapangan)}</td><td>${b.tanggal}</td>
        <td>${b.jam_mulai}-${b.jam_selesai}</td><td>${rupiah(b.total_harga)}</td>
        <td><span class="badge s-${b.status}">${LABEL[b.status]}</span></td>
        <td class="act">${aksiStatus(b)}<button data-edit="${b.id}">Edit</button><button class="danger" data-del="${b.id}">Hapus</button></td>
      </tr>`).join('')
    : '<tr><td colspan="8" class="empty">Tidak ada data booking.</td></tr>';
}
$('#f-tanggal').onchange = renderBooking;
$('#f-status').onchange = renderBooking;
$('#f-reset').onclick = () => { $('#f-tanggal').value = ''; $('#f-status').value = ''; renderBooking(); };

$('#tb-booking').addEventListener('click', async (e) => {
  const t = e.target;
  try {
    if (t.dataset.edit) return openBooking(S.book.find((b) => b.id == t.dataset.edit));
    if (t.dataset.del) {
      if (!confirm('Hapus booking ini?')) return;
      await api(`${URL_BOOK}?id=${t.dataset.del}`, 'DELETE');
      toast('Booking dihapus');
    } else if (t.dataset.set) {
      await api(`${URL_BOOK}?id=${t.dataset.set}`, 'PATCH', { status: t.dataset.status });
      toast('Status diperbarui');
    } else return;
    load();
  } catch (err) { toast(err.message); }
});

/* ---------- Dialog booking ---------- */
const dlgB = $('#dlg-booking'), formB = $('#form-booking');
const FIELD_B = ['nama_pemesan', 'no_hp', 'lapangan_id', 'tanggal', 'jam_mulai', 'jam_selesai', 'status'];

function hitung() {
  const l = S.lap.find((x) => x.id == formB.elements.lapangan_id.value);
  const mnt = toMin(formB.elements.jam_selesai.value || '00:00') - toMin(formB.elements.jam_mulai.value || '00:00');
  $('#b-total').textContent = l && mnt > 0 ? rupiah(Math.round((mnt / 60) * l.harga_per_jam)) : '-';
}
formB.addEventListener('input', hitung);

function openBooking(b, preset = {}) {
  formB.reset();
  $('#err-b').textContent = '';
  $('#b-title').textContent = b ? 'Ubah booking' : 'Booking baru';
  $('#b-lap').innerHTML = S.lap
    .filter((l) => l.status === 'aktif' || (b && l.id == b.lapangan_id))
    .map((l) => `<option value="${l.id}">${esc(l.nama)} - ${esc(l.jenis)}</option>`).join('');

  const d = b || { tanggal: S.tanggal, jam_mulai: '09:00', jam_selesai: '10:00', status: 'pending', ...preset };
  formB.elements.bid.value = b ? b.id : '';
  FIELD_B.forEach((k) => { if (d[k] != null) formB.elements[k].value = d[k]; });
  hitung();
  dlgB.showModal();
}
$('#add-booking').onclick = () => openBooking(null);

formB.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(formB));
  const id = f.bid; delete f.bid;
  try {
    await api(id ? `${URL_BOOK}?id=${id}` : URL_BOOK, id ? 'PUT' : 'POST', f);
    dlgB.close();
    toast(S.admin ? 'Booking tersimpan' : 'Booking terkirim. Tunggu konfirmasi dari admin.');
    load();
  } catch (err) {
    $('#err-b').textContent = err.message;
  }
});

/* ---------- Lapangan (admin) ---------- */
function renderLap() {
  $('#tb-lap').innerHTML = S.lap.length
    ? S.lap.map((l) => `<tr>
        <td>${esc(l.nama)}</td><td>${esc(l.jenis)}</td><td>${rupiah(l.harga_per_jam)}</td>
        <td><span class="badge ${l.status === 'aktif' ? 's-dikonfirmasi' : 's-pending'}">${l.status}</span></td>
        <td class="act"><button data-edit="${l.id}">Edit</button><button class="danger" data-del="${l.id}">Hapus</button></td>
      </tr>`).join('')
    : '<tr><td colspan="5" class="empty">Belum ada lapangan.</td></tr>';
}

const dlgL = $('#dlg-lap'), formL = $('#form-lap');

function openLap(l) {
  formL.reset();
  $('#err-l').textContent = '';
  $('#l-title').textContent = l ? 'Ubah lapangan' : 'Lapangan baru';
  formL.elements.lid.value = l ? l.id : '';
  if (l) ['nama', 'jenis', 'harga_per_jam', 'status'].forEach((k) => { formL.elements[k].value = l[k]; });
  dlgL.showModal();
}
$('#add-lap').onclick = () => openLap(null);

$('#tb-lap').addEventListener('click', async (e) => {
  const ed = e.target.dataset.edit, del = e.target.dataset.del;
  if (ed) openLap(S.lap.find((l) => l.id == ed));
  if (del && confirm('Hapus lapangan ini? Semua booking di lapangan ini ikut terhapus.')) {
    try { await api(`${URL_LAP}?id=${del}`, 'DELETE'); toast('Lapangan dihapus'); load(); }
    catch (err) { toast(err.message); }
  }
});

formL.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(formL));
  const id = f.lid; delete f.lid;
  try {
    await api(id ? `${URL_LAP}?id=${id}` : URL_LAP, id ? 'PUT' : 'POST', f);
    dlgL.close();
    toast('Lapangan tersimpan');
    load();
  } catch (err) {
    $('#err-l').textContent = err.message;
  }
});

/* ---------- Umum ---------- */
document.querySelectorAll('[data-close]').forEach((b) => { b.onclick = () => b.closest('dialog').close(); });

(async function init() {
  try {
    const a = await api(URL_AUTH);
    S.admin = a.admin; S.user = a.username;
  } catch (e) { /* anggap pengunjung */ }
  applyRole();
  load();
})();