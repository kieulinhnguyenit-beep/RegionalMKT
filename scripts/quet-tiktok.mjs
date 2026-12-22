// Robot quet TikTok cho kenh PG — doc trang CONG KHAI cua tung tai khoan bang yt-dlp (mien phi), KHONG xem noi dung video, KHONG ton token AI.
// Chay: node scripts/quet-tiktok.mjs            (can yt-dlp trong PATH: pip install -U yt-dlp)
//       node scripts/quet-tiktok.mjs --gia      (tao so GIA de thu trang, khong goi TikTok)
// Ket qua: data/ket-qua.json (trang index.html doc file nay).
import fs from 'node:fs';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const chay = promisify(execFile);
const CH = JSON.parse(fs.readFileSync('cau-hinh.json', 'utf8'));
const OUT = 'data/ket-qua.json';
const GIA = process.argv.includes('--gia');

function boDau(s) { return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase(); }
const ngayVN = ms => new Date(ms + 7 * 3600e3).toISOString().slice(0, 10);

// ---- 1. Danh sach tai khoan: TAI_KHOAN_CSV_URL (Google Sheet xuat ban CSV, de trong GitHub Secret) hoac file tai-khoan.csv ----
function docCsv(txt) {
  const dong = txt.replace(/\r/g, '').split('\n').filter(x => x.trim());
  const tach = l => { const o = []; let cur = '', q = false; for (const c of l) { if (c === '"') q = !q; else if (c === ',' && !q) { o.push(cur); cur = ''; } else cur += c; } o.push(cur); return o.map(x => x.trim()); };
  const dau = tach(dong.shift() || '').map(x => boDau(x));
  const iTk = dau.findIndex(x => /tiktok|link|tai ?khoan|kenh/.test(x)), iNhom = dau.findIndex(x => /nhom|team|sale/.test(x));
  if (iTk < 0) throw new Error('File danh sach thieu cot "tiktok"');
  const ds = new Map();
  for (const l of dong) {
    const c = tach(l), raw = c[iTk] || '';
    const h = ((raw.match(/tiktok\.com\/@([^\/?#\s]+)/i) || raw.match(/^@?([\w.]+)$/) || [])[1] || '').toLowerCase();
    if (h) ds.set(h, (iNhom >= 0 ? c[iNhom] : '') || 'Chưa có nhóm');
  }
  return ds;
}
async function layDanhSach() {
  const url = process.env.TAI_KHOAN_CSV_URL;
  if (url) { const r = await fetch(url); if (!r.ok) throw new Error('Khong tai duoc TAI_KHOAN_CSV_URL: ' + r.status); return docCsv(await r.text()); }
  if (fs.existsSync('tai-khoan.csv')) return docCsv(fs.readFileSync('tai-khoan.csv', 'utf8'));
  if (GIA) return docCsv(fs.readFileSync('tai-khoan.mau.csv', 'utf8'));
  throw new Error('Chua co danh sach: tao file tai-khoan.csv (cot tiktok,nhom) hoac Secret TAI_KHOAN_CSV_URL');
}

// ---- 1b. Hashtag khu vuc: HASHTAG_CSV_URL (tab HASHTAG cua Google Sheet, cot Hashtag | Tu ngay | Den ngay) hoac "hashtag" trong cau-hinh.json ----
// Moi dong 1 hashtag. Video duoc tinh khi mo ta co 1 hashtag ma ngay dang video nam trong [Tu ngay, Den ngay] cua hashtag do (trong = khong gioi han).
const tachCsv = txt => txt.replace(/\r/g, '').split('\n').filter(x => x.trim()).map(l => { const o = []; let cur = '', q = false; for (const c of l) { if (c === '"') q = !q; else if (c === ',' && !q) { o.push(cur); cur = ''; } else cur += c; } o.push(cur); return o.map(x => x.trim()); });
function ngayIso(s) {
  s = String(s || '').trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  if ((m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/))) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  return '';
}
async function layHashtag() {
  let lich = [];
  const url = process.env.HASHTAG_CSV_URL;
  if (url) {
    const r = await fetch(url); if (!r.ok) throw new Error('Khong tai duoc HASHTAG_CSV_URL: ' + r.status);
    const rows = tachCsv(await r.text()), iDau = rows.findIndex(r => r.some(x => /hashtag/.test(boDau(x))));
    if (iDau >= 0) {
      const dau = rows[iDau].map(boDau), iH = dau.findIndex(x => /hashtag/.test(x)), iTu = dau.findIndex(x => /tu ngay/.test(x)), iDen = dau.findIndex(x => /den ngay/.test(x));
      for (const r of rows.slice(iDau + 1)) {
        const goc = String(r[iH] || '').replace(/[#\s]/g, ''), tag = boDau(goc).replace(/[^a-z0-9]/g, '');
        if (tag) lich.push({ goc, tag, tu: iTu >= 0 ? ngayIso(r[iTu]) : '', den: iDen >= 0 ? ngayIso(r[iDen]) : '' });
      }
    }
    if (!lich.length) console.log('::warning::Tab HASHTAG trong -> dung hashtag trong cau-hinh.json');
  }
  if (!lich.length) NGUON_HT = 'cau-hinh';
  if (!url) console.log('::warning::Chua co Secret HASHTAG_CSV_URL -> dung hashtag trong cau-hinh.json');
  if (!lich.length) lich = String(CH.hashtag || '').split(/[,\s]+/).map(x => x.replace(/#/g, '')).filter(Boolean)
    .map(goc => ({ goc, tag: boDau(goc).replace(/[^a-z0-9]/g, ''), tu: '', den: '' })).filter(x => x.tag);
  if (!lich.length) { console.error('Chua co hashtag: dien tab HASHTAG (Secret HASHTAG_CSV_URL) hoac "hashtag" trong cau-hinh.json'); process.exit(1); }
  return lich;
}
let NGUON_HT = 'sheet';   // 'sheet' = doc duoc tab HASHTAG; 'cau-hinh' = phai dung hashtag du phong trong cau-hinh.json
const LICH = await layHashtag();
const chuanTag = s => boDau(s).replace(/[^a-z0-9]/g, '');
// Tach moi hashtag trong mo ta video (khong dau, chu thuong). Luu vao video de doi lich hashtag thi tinh lai duoc ngay, khong can doc lai TikTok.
const tachTag = e => [...new Set([...String(e.description || e.title || '').matchAll(/#([\p{L}\p{M}\p{N}_]+)/gu)].map(m => chuanTag(m[1])).filter(Boolean))].slice(0, 40);
const coTag = (g, d) => LICH.some(x => g.includes(x.tag) && (!x.tu || d >= x.tu) && (!x.den || d <= x.den));
const homNay = ngayVN(Date.now());
const tagHomNay = [...new Set(LICH.filter(x => (!x.tu || homNay >= x.tu) && (!x.den || homNay <= x.den)).map(x => x.goc))];

// ---- 2. Doc 1 tai khoan bang yt-dlp ----
let CU = { taiKhoan: {}, video: [], secUid: {} };
try { CU = { ...CU, ...JSON.parse(fs.readFileSync(OUT, 'utf8')) }; } catch (e) {}
// data/lich-su-video.json: view/like tang theo ngay cua tung video, dung lai tu cac lan quet truoc 22/12/2026 (chi dung 1 lan cho video chua co "x")
let LSV = {};
try { LSV = JSON.parse(fs.readFileSync('data/lich-su-video.json', 'utf8')); } catch (e) {}
for (const v of CU.video || []) if (!v.x && LSV[v.id]) v.x = LSV[v.id];
const canDocLai = new Set((CU.video || []).filter(v => !v.g && !v.m).map(v => v.h));   // kenh con video chua luu hashtag -> doc sau hon 1 lan
const SEC = { ...(CU.secUid || {}) };
const loiNgan = e => String(e.stderr || e.message || e).trim().split('\n').pop().slice(0, 160);
async function layDs(url, h) {
  const { stdout } = await chay('yt-dlp', ['--no-warnings', '-J', '--flat-playlist', '--playlist-end', String(canDocLai.has(h) ? Math.max(100, CH.soVideoMoiKenh || 30) : CH.soVideoMoiKenh || 30), url], { maxBuffer: 64e6, timeout: 120000 });
  return JSON.parse(stdout).entries || [];
}
async function docKenh(h) {
  // yt-dlp doi khi bao "Unable to extract secondary user ID" khi doc @ten -> doc lai bang tiktokuser:<secUid> lay tu 1 video cu
  if (SEC[h]) { try { return { ds: await layDs('tiktokuser:' + SEC[h], h) }; } catch (e) { delete SEC[h]; } }
  let msg;
  try { return { ds: await layDs('https://www.tiktok.com/@' + h, h) }; }
  catch (e) { msg = loiNgan(e); if (/does not have any videos/i.test(msg)) return { ds: [] }; }
  const cu = (CU.video || []).filter(v => v.h === h).sort((a, b) => (b.d > a.d ? 1 : -1)).slice(0, 3);
  for (const v of cu) {
    try {
      const { stdout } = await chay('yt-dlp', ['--no-warnings', '-J', 'https://www.tiktok.com/@' + h + '/video/' + v.id], { maxBuffer: 64e6, timeout: 120000 });
      const cid = JSON.parse(stdout).channel_id; if (!cid) continue;
      const ds = await layDs('tiktokuser:' + cid, h); SEC[h] = cid; return { ds };
    } catch (e) { msg = loiNgan(e); }
  }
  return { loi: msg || 'khong doc duoc' };
}
function soGia(h) {   // --gia: so ngau nhien co dinh theo ten tai khoan
  let s = [...h].reduce((a, c) => a * 31 + c.charCodeAt(0) >>> 0, 7); const r = () => ((s = s * 1103515245 + 12345 >>> 0) % 1000) / 1000;
  return Array.from({ length: 6 + Math.floor(r() * 10) }, (_, i) => { const n = Math.floor(r() ** 3 * 4000) + 20;
    return { id: String(7e18 + Math.floor(r() * 1e15)), timestamp: Math.floor(Date.now() / 1000) - i * 86400 * (1 + Math.floor(r() * 2)), view_count: n, like_count: Math.floor(n * r() * .08), comment_count: Math.floor(r() * 6), repost_count: Math.floor(r() * 4), title: r() > .2 ? 'video #' + LICH[0].goc : 'video khong tag' }; });
}

// ---- 3. Chay ----
const ds = await layDanhSach();
const tatCa = [...ds.keys()];
const tkCu = CU.taiKhoan || {};
// moi luot toi da toiDaMoiLuot tai khoan, uu tien tai khoan lau chua quet nhat -> nhieu tai khoan thi tu xoay vong
const hangDoi = tatCa.sort((a, b) => ((tkCu[a] || {}).quet || '') < ((tkCu[b] || {}).quet || '') ? -1 : 1).slice(0, CH.toiDaMoiLuot || 300);
console.log('Khu vuc', CH.khuVuc, '| hashtag:', LICH.map(x => '#' + x.goc + (x.tu || x.den ? ' (' + (x.tu || '...') + ' -> ' + (x.den || '...') + ')' : '')).join(' '), '|', tatCa.length, 'tai khoan, luot nay quet', hangDoi.length);
const video = new Map((CU.video || []).map(v => [v.id, v]));
const truoc = new Map((CU.video || []).map(v => [v.id, v]));   // so lan quet truoc, de tinh view MOI
// Lich su theo ngay: lichSu[ngay][kenh] = [view moi, view moi co tag, like moi, like moi co tag, video moi, video moi co tag]
// Ngay = ngay cua lan quet truoc (robot chay 6h sang -> so tang tu 6h hom truoc den 6h hom nay ghi cho hom truoc).
const lichSu = CU.lichSu || {};
const homNayVN = ngayVN(Date.now());
const moc = ngayVN(Date.now() - (CH.giuSoNgay || 62) * 86400e3);   // chi giu video dang tu ngay nay
const taiKhoan = {};
tatCa.forEach(h => taiKhoan[h] = { nhom: ds.get(h), quet: (tkCu[h] || {}).quet || '', ok: (tkCu[h] || {}).ok || 0, loi: (tkCu[h] || {}).loi || '' });
let ok = 0, i = 0;
await Promise.all(Array.from({ length: CH.soLuongSongSong || 3 }, async () => {
  while (i < hangDoi.length) {
    const h = hangDoi[i++];
    const r = GIA ? { ds: soGia(h) } : await docKenh(h);
    taiKhoan[h].quet = new Date().toISOString();
    if (r.loi) { taiKhoan[h].ok = 0; taiKhoan[h].loi = r.loi; console.log('  loi', h, r.loi); continue; }
    const cu = tkCu[h] || {}, coNen = !!(cu.ok && cu.quet);   // lan dau doc duoc kenh -> chi lay moc, chua tinh view moi
    const ngayGhi = coNen ? (ngayVN(Date.parse(cu.quet)) < homNayVN ? ngayVN(Date.parse(cu.quet)) : homNayVN) : '';
    ok++; taiKhoan[h].ok = 1; taiKhoan[h].loi = '';
    for (const e of r.ds) {
      if (!e.id || !e.timestamp) continue;
      const d = ngayVN(e.timestamp * 1000);
      if (d < moc) continue;   // video qua cu khong duoc luu; neu khong bo qua thi moi ngay lai bi dem thanh "video moi"
      const o = truoc.get(String(e.id));
      const v = { id: String(e.id), h, d, n: +e.view_count || 0, l: +e.like_count || 0, c: +e.comment_count || 0, s: +e.repost_count || 0, t: o ? o.t : 0, g: tachTag(e) };   // t cu: tinh lai o buoc 3b
      if (o && o.x) v.x = o.x;
      video.set(v.id, v);
      // video chua tung luu ma dang TRUOC lan quet truoc (doc sau hon 30 video, video vua mo lai) -> chi lay moc, khong tinh la moi
      if (coNen && (o || d >= ngayVN(Date.parse(cu.quet)))) {
        const dn = Math.max(0, v.n - (o ? o.n : 0)), dl = Math.max(0, v.l - (o ? o.l : 0)), moi = o ? 0 : 1;
        if (dn || dl || moi) {
          const a = ((lichSu[ngayGhi] = lichSu[ngayGhi] || {})[h] = lichSu[ngayGhi][h] || [0, 0, 0, 0, 0, 0]);
          a[0] += dn; a[2] += dl; a[4] += moi;
          if (v.t) { a[1] += dn; a[3] += dl; a[5] += moi; }
          const x = ((v.x = v.x || {})[ngayGhi] = v.x[ngayGhi] || [0, 0, 0]);   // tang theo ngay cua rieng video nay
          x[0] += dn; x[1] += dl; x[2] += moi;
        }
      }
    }
    if (canDocLai.has(h) && r.ds.length) for (const v of video.values()) if (v.h === h && !v.g) v.m = 1;   // da doc sau ma khong thay: video da xoa/an
    if (!GIA) await new Promise(z => setTimeout(z, 800));   // gian nhip de TikTok it chan
  }
}));
// ---- 3b. Cham lai hashtag cho MOI video theo lich hien tai; video doi trang thai thi cong/tru lai lich su cua no ----
for (const v of video.values()) {
  if (!v.g) continue;
  const t = coTag(v.g, v.d) ? 1 : 0;
  if (t === v.t) continue;
  const dau = t ? 1 : -1;
  for (const [ngay, x] of Object.entries(v.x || {})) {
    const a = lichSu[ngay] && lichSu[ngay][v.h]; if (!a) continue;
    a[1] = Math.max(0, a[1] + dau * x[0]); a[3] = Math.max(0, a[3] + dau * x[1]); a[5] = Math.max(0, a[5] + dau * x[2]);
  }
  v.t = t;
}
if (!GIA && hangDoi.length && ok === 0) { console.error('Khong doc duoc tai khoan nao (co the TikTok dang chan) -> giu nguyen so cu'); process.exit(1); }
if (ok < hangDoi.length * 0.5) console.log('::warning::Chi doc duoc ' + ok + '/' + hangDoi.length + ' tai khoan');
const conLai = [...video.values()].filter(v => v.d >= moc && taiKhoan[v.h]).sort((a, b) => (a.d < b.d ? 1 : -1));
// ---- 4. Quet trang hashtag: video cua NICK NGOAI danh sach PG (thu nghiem, TikTok hay chan trang hashtag) ----
let NGOAI = CU.hashtagNgoai || { capNhat: '', loi: '', video: [] };
if (CH.quetHashtagNgoai === true && tagHomNay.length) {   // mac dinh TAT; muon bat: them "quetHashtagNgoai": true vao cau-hinh.json
  const vids = new Map((NGOAI.video || []).map(v => [v.id, v]));
  const loiTag = [];
  let docTag = 0;
  for (const goc of tagHomNay) {
    const tag = boDau(goc).replace(/[^a-z0-9]/g, '');
    try {
      let ds;
      if (GIA) ds = Array.from({ length: 12 }, (_, i) => ({ id: String(9e17 + i * 1013 + tag.length), url: 'https://www.tiktok.com/@nick_ngoai_' + (i % 5) + '/video/' + (9e17 + i), timestamp: Math.floor(Date.now() / 1000) - i * 86400 * 2, view_count: 300 + i * 517 % 4000, like_count: 20 + i * 7, comment_count: i % 4 }));
      else {
        const { stdout } = await chay('yt-dlp', ['--no-warnings', '-J', '--flat-playlist', '--playlist-end', String(CH.soVideoHashtag || 100), 'https://www.tiktok.com/tag/' + tag], { maxBuffer: 64e6, timeout: 180000 });
        ds = JSON.parse(stdout).entries || [];
      }
      docTag++;
      for (const e of ds) {
        const u = String(e.uploader || e.uploader_id || e.channel || ((e.url || '').match(/@([\w.]+)/) || [])[1] || '').replace(/^@/, '').toLowerCase();
        if (!e.id || !u || taiKhoan[u]) continue;   // bo qua kenh PG da dang ky
        const d = e.timestamp ? ngayVN(e.timestamp * 1000) : homNayVN;
        vids.set(String(e.id), { id: String(e.id), h: u, d, n: +e.view_count || 0, l: +e.like_count || 0, c: +e.comment_count || 0, tag: goc });
      }
    } catch (e) { loiTag.push('#' + goc + ': ' + loiNgan(e)); }
  }
  NGOAI = { capNhat: new Date().toISOString(), docDuoc: docTag, tongTag: tagHomNay.length, loi: loiTag.join(' | '),
    video: [...vids.values()].filter(v => v.d >= moc && !taiKhoan[v.h]).sort((a, b) => b.n - a.n).slice(0, 600) };
  console.log('Hashtag nick ngoai:', docTag + '/' + tagHomNay.length, 'hashtag doc duoc ·', NGOAI.video.length, 'video', loiTag.length ? '· loi: ' + NGOAI.loi : '');
}
// nhat ky cac lan chay (30 lan gan nhat)
const lanChay = (CU.lanChay || []).concat([{ luc: new Date().toISOString(), doc: ok, tong: hangDoi.length, video: conLai.length, loi: hangDoi.length - ok, gia: GIA ? 1 : 0 }]).slice(-30);

const mocLS = ngayVN(Date.now() - 400 * 86400e3);
Object.keys(lichSu).forEach(k => { if (k < mocLS) delete lichSu[k]; });
const kq = { mau: 'kenh-pg@3', nguonHashtag: NGUON_HT, khuVuc: CH.khuVuc, hashtag: (tagHomNay.length ? tagHomNay : LICH.map(x => x.goc)).join(' #'), lichHashtag: LICH.map(({ goc, tu, den }) => ({ hashtag: goc, tu, den })), capNhat: new Date().toISOString(), docDuoc: ok, luotNay: hangDoi.length, taiKhoan, video: conLai, lichSu, hashtagNgoai: NGOAI, lanChay, secUid: SEC };
fs.mkdirSync('data', { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(kq));
console.log('Xong: doc duoc', ok + '/' + hangDoi.length, 'tai khoan ·', conLai.length, 'video trong', CH.giuSoNgay || 62, 'ngay ·', conLai.filter(v => v.t).length, 'video co hashtag khu vuc');
