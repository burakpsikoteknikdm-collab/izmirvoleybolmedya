// Ana sayfa (/) ve lig sayfaları (/lig/<lig>[?grup=B]) — vercel.json ile buraya yönlenir.
// Haberler ve puan durumları sayfanın içine sunucuda yazılır: Google ve AdSense, JavaScript çalışmasa da dolu sayfa görür.
// Ana sayfanın şablonu sablon/ana.html; <!--SSR:ad-->…<!--/SSR:ad--> arası burada doldurulur, veri alınamazsa şablondaki hali kalır.
const fs = require('fs');
const path = require('path');
const { SITE, LIG_ADI, kucuk, yedek, kacis, duzMetin, fotolar, haberListesi, onbellekliListe } = require('./_haber');
const { TVF, LIGLER, ligSayfasi, tablo, haftalar, buHaftaIndex } = require('./_tvf');

const SABLON = fs.readFileSync(path.join(__dirname, '..', 'sablon', 'ana.html'), 'utf8');
const VARSAYILAN_GRUP = { 'kadinlar-2-ligi': '6', 'erkekler-2-ligi': '1' }; // İzmir takımlarının olduğu grup
// TVF'nin yazdığı biçimiyle İzmir takımları (lig sayfasında vurgulanır)
const IZMIR = /^(GÖZTEPE|ALTEKMA|ARKAS SPOR|KARŞIYAKA|ATEŞ WIND POWER BERGAMA|İZMİR |ALTINORDU|ROTA KOLEJİ|GAZİEMİR|BAYRAKLI|GELİŞİM KOLEJİ|ALTAY$|ALTINAY|VOLKAN GÜÇ)/;

const tarihYaz = d => { const x = new Date(d); return isNaN(x) ? '' : x.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Istanbul' }); };
const adres = n => '/haber/' + encodeURIComponent(n.ad);
const sureli = (is, ms) => {
  let z;
  return Promise.race([is, new Promise((_, r) => { z = setTimeout(() => r(new Error('Süre doldu')), ms); })]).finally(() => clearTimeout(z));
};
const haberler = () => onbellekliListe().catch(() => haberListesi());
const resim = (u, w, baslik, ek = '') => `<img${ek} src="${kacis(kucuk(u, w))}" alt="${kacis(baslik)}"${yedek(u)}>`;

function gonder(res, kod, html, onbellek) {
  res.statusCode = kod;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', onbellek);
  res.end(html);
}

/* Ana sayfa */
function doldur(html, ad, icerik) {
  const bas = `<!--SSR:${ad}-->`, son = `<!--/SSR:${ad}-->`;
  const i = html.indexOf(bas), j = html.indexOf(son);
  if (i < 0 || j < i) return html;
  return html.slice(0, i) + (icerik === undefined ? html.slice(i + bas.length, j) : icerik) + html.slice(j + son.length);
}
function kart(n) {
  return `<a class="card" href="${adres(n)}">${n.image ? resim(n.image, 640, n.title, ' class="im" loading="lazy"') : '<div class="im"></div>'}` +
    `<div class="tx"><time>${tarihYaz(n.date)}</time><h3>${kacis(n.title)}</h3><p>${kacis(duzMetin(n.body).slice(0, 180))}</p></div></a>`;
}
function akisKarti(n) {
  const foto = fotolar(n)[0];
  return `<a class="mt-haber" href="${adres(n)}">${foto ? resim(foto, 640, n.title, ' class="im" loading="lazy"') : '<span class="im"></span>'}` +
    `<span class="tx"><time>${tarihYaz(n.date)}</time><h3>${kacis(n.title)}</h3></span></a>`;
}
function ligKarti(lig, s) {
  const satirlar = s ? tablo(s.html).slice(0, 3) : [];
  return `<a class="lig-kart" href="/lig/${lig}"><header><b>${LIG_ADI[lig]}</b><small>${s && s.gruplar.length ? 'Grup ' + kacis(s.grup) : 'Puan Durumu'}</small></header><ol>` +
    (satirlar.map(t => `<li><span class="s">${kacis(t.sira)}</span>${t.logo ? `<img src="${kacis(t.logo)}" alt="" loading="lazy">` : '<span class="yok"></span>'}<span class="ad">${kacis(t.takim)}</span><span class="p">${kacis(t.p)} P</span></li>`).join('') ||
      '<li>Güncel tablo lig sayfasında.</li>') +
    '</ol><span class="alt">Puan durumu ve fikstür →</span></a>';
}
async function anaSayfa(res) {
  const ligler = Object.keys(LIG_ADI);
  const [liste, tablolar] = await Promise.all([
    sureli(haberler(), 8000).catch(e => { console.error('Ana sayfa haberleri:', e.message); return null; }),
    Promise.all(ligler.map(l => sureli(ligSayfasi(l), 4000).catch(() => null)))
  ]);
  const icerik = {};
  if (liste && liste.length) {
    // İstemcideki sırayla aynı: manşete eklenenler önde, ardından en yeniler
    const sirali = [...liste.filter(n => n.sabit === 'true'), ...liste.filter(n => n.sabit !== 'true')];
    const ilk = sirali[0], adet = Math.min(10, sirali.length);
    icerik.manset = `<div class="ms-kutu"><div class="ms-iz"><a class="manset-ana" href="${adres(ilk)}">${ilk.image ? resim(ilk.image, 1080, ilk.title, ' fetchpriority="high"') : ''}` +
      `<span class="tx"><span class="kat">${kacis(LIG_ADI[ilk.lig] || 'Manşet')}</span><h2>${kacis(ilk.title)}</h2><time>${tarihYaz(ilk.date)}</time></span></a></div></div>`;
    icerik.mansetyan = sirali.slice(adet, adet + 4).map(n =>
      `<a class="manset-k" href="${adres(n)}">${n.image ? resim(n.image, 256, n.title, ' loading="lazy"') : '<span class="bos"></span>'}<span><b>${kacis(n.title)}</b><time>${tarihYaz(n.date)}</time></span></a>`).join('');
    icerik.mansetgizli = '';
    icerik.herogizli = ' hidden';
    icerik.haberler = sirali.slice(0, 24).map(kart).join('');
    for (const b of ['takimlar', 'altyapi', 'milli', 'spor', 'gundem']) {
      const l = sirali.filter(n => n.bolum === b).slice(0, 4);
      icerik[b] = l.length ? `<div class="akis-izgara">${l.map(akisKarti).join('')}</div>` : '<div class="msg">Bu bölüme eklenen haberler burada görünecek.</div>';
    }
  }
  icerik.ligler = ligler.map((l, i) => ligKarti(l, tablolar[i])).join('');
  let html = SABLON;
  for (const [, ad] of SABLON.matchAll(/<!--SSR:(\w+)-->/g)) html = doldur(html, ad, icerik[ad]);
  gonder(res, 200, html, liste ? 's-maxage=120, stale-while-revalidate=900' : 'no-store');
}

/* Lig sayfası */
const skorVar = m => m.evSet !== '' || m.misSet !== '';
function macHtml(m) {
  const bilgi = [skorVar(m) ? m.saat : '', m.salon, m.yayin, m.setler].filter(Boolean).map(kacis).join(' · ');
  return `<div class="mac"><span class="ev">${kacis(m.ev)}</span><span class="skor${skorVar(m) ? '' : ' yok'}">${skorVar(m) ? kacis(m.evSet) + ' - ' + kacis(m.misSet) : kacis(m.saat || 'vs')}</span><span class="mis">${kacis(m.misafir)}</span><span class="bilgi">${bilgi}</span></div>`;
}
function haftaHtml(h, acik) {
  let gun = '';
  return `<details${acik ? ' open' : ''}><summary>${kacis(h.ad)}${acik ? ' <i>Bu Hafta</i>' : ''}</summary>${h.maclar.map(m => {
    const g = m.tarih !== gun ? `<div class="gun">${kacis(gun = m.tarih)}</div>` : '';
    return g + macHtml(m);
  }).join('')}</details>`;
}
// Tablodan çıkan kısa özet: lider ve İzmir takımlarının yeri
function ozetHtml(ad, satirlar) {
  if (!satirlar.length) return '';
  const l = satirlar[0], izmir = satirlar.filter(t => IZMIR.test(t.takim));
  const oynandi = satirlar.some(t => +t.o > 0);
  if (!oynandi) return '';
  return `<p>${kacis(ad)} puan durumunda ilk sırada ${kacis(l.p)} puanla <b>${kacis(l.takim)}</b> var.</p>` +
    (izmir.length ? `<h2>İzmir Takımları</h2><ul class="izmir">${izmir.map(t => `<li><b>${kacis(t.takim)}</b><span>${kacis(t.sira)}. sıra · ${kacis(t.p)} puan · ${kacis(t.g)} galibiyet, ${kacis(t.m)} mağlubiyet</span></li>`).join('')}</ul>` : '');
}
async function ligSayfa(res, lig, istenen) {
  const ad = LIG_ADI[lig];
  const grup = istenen || VARSAYILAN_GRUP[lig] || '';
  const [p, f, liste] = await Promise.all([
    sureli(ligSayfasi(lig, { grup }), 9000).catch(e => { console.error('Lig puan:', lig, e.message); return null; }),
    sureli(ligSayfasi(lig, { sekme: 'fikstur', grup }), 9000).catch(e => { console.error('Lig fikstür:', lig, e.message); return null; }),
    sureli(haberler(), 8000).catch(() => null)
  ]);
  const satirlar = p ? tablo(p.html) : [], hafta = f ? haftalar(f.html) : [], bu = hafta.length ? buHaftaIndex(hafta) : -1;
  const gruplar = (p || f || { gruplar: [] }).gruplar, secili = (p || f || {}).grup || '';
  const grupAdi = (gruplar.find(g => g.deger === secili) || {}).ad || '';
  const haber = (liste || []).filter(n => n.lig === lig).slice(0, 12);
  const baslik = `${ad}${grupAdi ? ' ' + grupAdi : ''} Puan Durumu, Fikstür ve Haberler`;
  const aciklama = `${LIGLER[lig]} güncel puan durumu, haftalık fikstür, maç sonuçları ve İzmir takımlarının haberleri.`;
  const url = `${SITE}/lig/${lig}`;
  const kaynak = `${TVF}/lig/${lig}`;
  const yok = ne => `<div class="msg">${ne} şu an alınamadı. <a href="${kaynak}" target="_blank" rel="noopener">TVF sayfasını açın →</a></div>`;

  const govde = `
  <nav class="yerim" aria-label="Konum"><a href="/">Ana Sayfa</a> › ${ad}</nav>
  <nav class="ligler" aria-label="Ligler">${Object.entries(LIG_ADI).map(([k, a]) => `<a href="/lig/${k}"${k === lig ? ' class="aktif" aria-current="page"' : ''}>${a}</a>`).join('')}</nav>
  <h1>${kacis(ad)}${grupAdi ? ' · ' + kacis(grupAdi) : ''}</h1>
  ${gruplar.length ? `<nav class="gruplar" aria-label="Gruplar">${gruplar.map(g => `<a rel="nofollow" href="/lig/${lig}?grup=${encodeURIComponent(g.deger)}"${g.deger === secili ? ' class="aktif" aria-current="true"' : ''}>${kacis(g.ad)}</a>`).join('')}</nav>` : ''}
  <div class="duzen">
    <div>
      <section class="kutu">${ozetHtml(ad + (grupAdi ? ' ' + grupAdi : ''), satirlar)}
        <h2>Puan Durumu</h2>
        ${satirlar.length ? `<div class="kay"><table><thead><tr><th>#</th><th class="t">Takım</th><th title="Oynadığı maç">O</th><th title="Galibiyet">G</th><th title="Mağlubiyet">M</th><th title="Alınan set">A</th><th title="Verilen set">V</th><th title="Puan">P</th></tr></thead><tbody>${
          satirlar.map(t => `<tr${IZMIR.test(t.takim) ? ' class="iz"' : ''}><td>${kacis(t.sira)}</td><td class="t">${kacis(t.takim)}</td><td>${kacis(t.o)}</td><td>${kacis(t.g)}</td><td>${kacis(t.m)}</td><td>${kacis(t.a)}</td><td>${kacis(t.v)}</td><td><b>${kacis(t.p)}</b></td></tr>`).join('')
        }</tbody></table></div>` : p ? '<div class="msg">Bu lig için henüz puan tablosu yayınlanmadı.</div>' : yok('Puan durumu')}
      </section>
      <section class="kutu"><h2>Fikstür ve Sonuçlar</h2>
        ${hafta.length ? hafta.map((h, i) => haftaHtml(h, i === bu)).join('') : f ? '<div class="msg">Bu lig için henüz fikstür yayınlanmadı.</div>' : yok('Fikstür')}
        <p class="kaynak">Puan durumu ve fikstür kaynağı: <a href="${kaynak}" target="_blank" rel="noopener">Türkiye Voleybol Federasyonu</a></p>
      </section>
    </div>
    <section><h2>${ad} Haberleri</h2>
      ${haber.length ? haber.map(n => `<a class="haber" href="${adres(n)}">${n.image ? resim(n.image, 256, n.title, ' loading="lazy"') : '<span class="bos"></span>'}<span><b>${kacis(n.title)}</b><time>${tarihYaz(n.date)}</time><small>${kacis(duzMetin(n.body).slice(0, 130))}…</small></span></a>`).join('') : '<div class="msg">Bu lig için henüz haber yok.</div>'}
    </section>
  </div>`;
  gonder(res, 200, sayfa({ baslik, aciklama, url, govde, dizin: !istenen }), p && f ? 's-maxage=300, stale-while-revalidate=3600' : 's-maxage=30');
}

function sayfa({ baslik, aciklama, url, govde, dizin }) {
  return `<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${kacis(baslik)} | İzmir Voleybol Medya</title>
<meta name="description" content="${kacis(aciklama)}">
<meta name="robots" content="${dizin ? 'index' : 'noindex'}, follow, max-image-preview:large">
<link rel="canonical" href="${kacis(url)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="İzmir Voleybol Medya">
<meta property="og:locale" content="tr_TR">
<meta property="og:title" content="${kacis(baslik)}">
<meta property="og:description" content="${kacis(aciklama)}">
<meta property="og:url" content="${kacis(url)}">
<meta property="og:image" content="${SITE}/editor/ikon-512.png">
<meta name="theme-color" content="#0b1f4d">
<link rel="icon" href="/editor/ikon-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&family=Barlow:wght@400;500;600&display=swap" rel="stylesheet">
<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
<script defer src="/_vercel/insights/script.js"></script>
<script src="/cerez.js"></script>
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-9798524131017882" crossorigin="anonymous"></script>
<style>
:root{--ink:#0b1f4d;--blue:#1e4fd8;--sky:#eaf1ff;--gold:#ffc21a;--muted:#5b6b8c;--line:#d6e0f5}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:'Barlow',system-ui,sans-serif;background:#f6f9ff;color:var(--ink);line-height:1.6}
a{color:inherit;text-decoration:none}
h1,h2,.marka b,.ust nav a,summary{font-family:'Barlow Condensed',sans-serif}
.wrap{max-width:1160px;margin:0 auto;padding:0 20px}
:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.ust{background:var(--ink);color:#fff}
.ust::before{content:"";display:block;height:5px;background:linear-gradient(90deg,var(--blue) 0 34%,var(--gold) 34% 67%,#fff 67%)}
.ust .wrap{display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:70px;flex-wrap:wrap}
.marka{display:flex;align-items:center;gap:10px}.marka img{width:48px;height:48px}
.marka b{font-size:1.5rem;font-weight:800;line-height:1}.marka i{font-style:normal;color:var(--gold)}
.ust nav{display:flex;gap:4px 20px;flex-wrap:wrap}.ust nav a{font-size:1.1rem;font-weight:700;padding:8px 0}.ust nav a:hover{color:var(--gold)}
.yerim{font-size:.88rem;color:var(--muted);margin:22px 0 12px}.yerim a,.msg a,.kaynak a{color:var(--blue);font-weight:600}
.ligler,.gruplar{display:flex;flex-wrap:wrap;gap:8px}
.ligler a,.gruplar a{background:#fff;border:1px solid var(--line);border-radius:999px;padding:7px 15px;font-weight:600}
.gruplar{margin-bottom:18px}.gruplar a{padding:4px 12px;font-size:.9rem}
.ligler a:hover,.gruplar a:hover{border-color:var(--blue)}.ligler .aktif,.gruplar .aktif{background:var(--ink);color:#fff;border-color:var(--ink)}
h1{font-size:clamp(2rem,5vw,2.8rem);font-weight:800;line-height:1.1;margin:20px 0 14px}
h2{font-size:1.5rem;line-height:1.2;margin:0 0 12px}
.duzen{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:28px;align-items:start;padding-bottom:44px}
.kutu{background:#fff;border:1px solid var(--line);border-radius:14px;padding:22px;margin-bottom:22px}.kutu>p{margin-bottom:16px}
.izmir{list-style:none;margin-bottom:22px}.izmir li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 14px;padding:8px 0;border-bottom:1px solid var(--line)}.izmir span{color:var(--muted)}
.kay{overflow-x:auto}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}
th,td{padding:9px 7px;text-align:center;border-bottom:1px solid var(--line)}th{font-size:.82rem;color:var(--muted)}.t{text-align:left}.iz{background:#fff6da}
details{border-bottom:1px solid var(--line)}summary{cursor:pointer;font-size:1.2rem;font-weight:700;padding:11px 0}summary i{font-style:normal;font-size:.85rem;background:var(--gold);border-radius:4px;padding:2px 8px;margin-left:6px}
.gun{font-weight:700;color:var(--blue);padding:10px 0 4px}
.mac{display:grid;grid-template-columns:1fr auto 1fr;gap:4px 12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)}
.ev{text-align:right}.ev,.mis{font-weight:600;line-height:1.25;overflow-wrap:anywhere}.skor{background:var(--ink);color:#fff;border-radius:6px;padding:3px 11px;font-weight:700;white-space:nowrap}.skor.yok{background:var(--sky);color:var(--ink)}
.bilgi{grid-column:1/-1;text-align:center;font-size:.83rem;color:var(--muted)}
.kaynak{font-size:.9rem;color:var(--muted);margin:16px 0 0!important}
.haber{display:flex;gap:12px;background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px;margin-bottom:10px}.haber:hover{border-color:var(--blue)}
.haber img,.bos{width:104px;height:78px;flex:none;object-fit:cover;border-radius:8px;background:var(--sky)}
.haber b{display:block;line-height:1.25}.haber time{font-size:.8rem;color:var(--blue);font-weight:600}.haber small{display:block;color:var(--muted);line-height:1.4}
.msg{padding:16px 0;color:var(--muted)}
footer{background:var(--ink);color:#c9d8ff;padding:26px 20px;text-align:center;font-size:.9rem}footer b{display:block;color:#fff;font-size:1.2rem}
footer div{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 16px;margin-top:12px}footer a{padding:4px 0}footer a:hover{color:#fff;text-decoration:underline}
@media(max-width:900px){.duzen{grid-template-columns:minmax(0,1fr)}}
@media(max-width:600px){.kutu{padding:16px}.marka b{font-size:1.25rem}.marka img{width:40px;height:40px}.ust nav a{font-size:1rem}th,td{padding:8px 5px;font-size:.92rem}}
</style>
</head>
<body>
<header class="ust"><div class="wrap">
  <a class="marka" href="/"><img src="/images/logo-256.webp" alt="İzmir Voleybol Medya logosu" width="48" height="48"><b>İZMİR VOLEYBOL <i>MEDYA</i></b></a>
  <nav aria-label="Ana menü"><a href="/#haberler">Haberler</a><a href="/#bolum/takimlar">İzmir Takımlarımız</a><a href="/#bolum/altyapi">İzmir Altyapı</a><a href="/#program">Maç Programı</a><a href="/#canli">Canlı Yayın</a></nav>
</div></header>
<main class="wrap">${govde}
</main>
<footer><b>İZMİR VOLEYBOL MEDYA</b>İzmir voleybol haberleri, maç sonuçları ve canlı yayınlar
  <div><a href="/hakkimizda">Hakkımızda</a><a href="/kunye">Künye</a><a href="/kvkk">KVKK Aydınlatma Metni</a><a href="/cerez-politikasi">Çerez Politikası</a><a href="/kullanim-kosullari">Kullanım Koşulları</a><a href="/iletisim">İletişim</a><a href="#" onclick="cerezTercihleri();return false">Çerez Tercihleri</a></div>
</footer>
</body>
</html>`;
}

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const lig = q.get('lig');
  if (!lig) return anaSayfa(res);
  if (!Object.hasOwn(LIG_ADI, lig)) {
    return gonder(res, 404, sayfa({ baslik: 'Sayfa bulunamadı', aciklama: '', url: SITE + '/', dizin: false, govde: '<h1>Sayfa bulunamadı</h1><p class="msg"><a href="/">Ana sayfaya dönün →</a></p>' }), 's-maxage=60');
  }
  return ligSayfa(res, lig, (q.get('grup') || '').slice(0, 10));
};
