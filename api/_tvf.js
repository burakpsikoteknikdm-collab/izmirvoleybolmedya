// TVF lig sayfalarını okumak için ortak yardımcılar (alt çizgili dosyalar Vercel'de ayrı fonksiyon olmaz)
const TVF = 'https://tvf.org.tr';
const LIGLER = {
  'sultanlar-ligi': 'Vodafone Sultanlar Ligi',
  'efeler-ligi': 'SMS Grup Efeler Ligi',
  'kadinlar-1-ligi': 'Kadınlar 1. Ligi',
  'erkekler-1-ligi': 'Erkekler 1. Ligi',
  'kadinlar-2-ligi': 'Kadınlar 2. Ligi',
  'erkekler-2-ligi': 'Erkekler 2. Ligi'
};
const UA = { 'User-Agent': 'Mozilla/5.0 (izmirvoleybolmedya.com)' };

const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const metin = s => s
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<[^>]*>/g, ' ')
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
  .replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(\w+);/g, (m, n) => ENTITY[n] ?? m)
  .replace(/\s+/g, ' ')
  .trim();

// Grup seçici: <select ... wire:change="setFilter('GR', ...)"> <option value="A">
function gruplar(html) {
  const sel = html.match(/<select[^>]*setFilter\('(\w+)'[^>]*>([\s\S]*?)<\/select>/i);
  if (!sel) return { tip: '', liste: [], secili: '' };
  const liste = [...sel[2].matchAll(/<option value="([^"]*)"[^>]*>([\s\S]*?)<\/option>/gi)]
    .map(m => ({ deger: metin(m[1]), ad: metin(m[2]) }));
  // İlk seçenek bazen <option> etiketi olmadan geliyor; sayfadaki seçili değeri ekle
  const secili = (html.match(/&quot;selectedTypeValue&quot;:&quot;([^&]*)&quot;/) || [])[1];
  if (secili && !liste.some(x => x.deger === secili)) liste.unshift({ deger: secili, ad: 'Grup ' + secili });
  return { tip: sel[1], liste, secili: secili || (liste[0] && liste[0].deger) || '' };
}

// Lig sayfasını (istenirse fikstür sekmesiyle) indirir; varsayılan dışındaki bir grup istenirse
// Livewire bileşenine "setFilter" çağrısı gönderip o grubun HTML'ini döndürür.
async function ligSayfasi(lig, { sekme, grup } = {}) {
  const r = await fetch(`${TVF}/lig/${lig}${sekme ? '?sekme=' + sekme : ''}`, { headers: UA });
  if (!r.ok) throw new Error('TVF ' + r.status);
  const html = await r.text();
  const g = gruplar(html);
  if (!g.liste.length || !grup || grup === g.secili || !g.liste.some(x => x.deger === grup)) {
    return { html, gruplar: g.liste, grup: g.secili };
  }
  const dec = s => s.replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const snapshot = [...html.matchAll(/wire:snapshot="([^"]+)"/g)].map(m => dec(m[1])).find(s => s.includes('selectedType'));
  const csrf = (html.match(/data-csrf="([^"]+)"/) || html.match(/name="csrf-token" content="([^"]+)"/) || [])[1];
  const uri = (html.match(/data-update-uri="([^"]+)"/) || [])[1] || '/livewire/update';
  if (!snapshot || !csrf) throw new Error('Livewire bilgisi yok');
  const cerez = (r.headers.getSetCookie ? r.headers.getSetCookie() : []).map(c => c.split(';')[0]).join('; ');
  const u = await fetch(new URL(uri, TVF), {
    method: 'POST',
    headers: { ...UA, 'Content-Type': 'application/json', 'X-Livewire': '', 'X-CSRF-TOKEN': csrf, Cookie: cerez },
    body: JSON.stringify({ _token: csrf, components: [{ snapshot, updates: {}, calls: [{ path: '', method: 'setFilter', params: [g.tip, grup] }] }] })
  });
  if (!u.ok) throw new Error('Livewire ' + u.status);
  return { html: (await u.json()).components[0].effects.html, gruplar: g.liste, grup };
}

// Puan durumu tablosu (lig sayfası)
function tablo(html) {
  const t = (html.match(/tvf-standings[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/i) || [])[1] || '';
  return (t.match(/<tr[\s\S]*?<\/tr>/gi) || []).map(tr => {
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
    if (td.length < 9) return null;
    const logo = (td[1].match(/<img[^>]*src="([^"]+)"/i) || [])[1] || '';
    const [sira, , o, g, m, p, a, v, sav] = td.map(metin);
    return { sira, takim: metin(td[1]), logo: /^https:\/\//.test(logo) && !/logoyok/i.test(logo) ? logo : '', o, g, m, p, a, v, sav };
  }).filter(Boolean);
}

// Fikstür: haftalara bölünmüş maçlar (fikstür sekmesi)
function haftalar(html) {
  const liste = [];
  let hafta = null;
  for (const tr of html.match(/<tr[\s\S]*?<\/tr>/gi) || []) {
    if (/class="week"/.test(tr)) {
      hafta = { ad: metin(tr), maclar: [] };
      liste.push(hafta);
      continue;
    }
    if (!hafta) continue;
    const td = [...tr.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/gi)].map(m => m[1]);
    if (td.length < 8) continue;
    // Sütunlar: Tarih, Saat, Yayın, Salon, Ev sahibi, A seti, B seti, Misafir, Set sonuçları
    const [tarih, saat, yayin, salon, ev, evSet, misSet, misafir] = td.map(metin);
    const setler = (td[8] ? metin(td[8]).match(/\d+-\d+/g) || [] : []).join(' ');
    hafta.maclar.push({ tarih, saat, yayin, salon, ev, evSet, misSet, misafir, setler });
  }
  return liste.filter(h => h.maclar.length);
}

function gonder(res, kod, veri, onbellek) {
  res.statusCode = kod;
  res.setHeader('Cache-Control', onbellek);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(veri));
}

// "Bu hafta": tarihi bu haftaya (Türkiye saatiyle pazartesi–pazar) denk gelen ilk hafta;
// yoksa bugünden sonraki ilk hafta, o da yoksa son hafta.
function buHaftaIndex(liste) {
  const gun = t => { const [g, a, y] = t.split('.').map(Number); return Date.UTC(y, a - 1, g); };
  const tr = new Date(Date.now() + 3 * 3600e3);
  const bugun = Date.UTC(tr.getUTCFullYear(), tr.getUTCMonth(), tr.getUTCDate());
  const pzt = bugun - ((tr.getUTCDay() + 6) % 7) * 864e5, pzr = pzt + 6 * 864e5;
  const tarihler = liste.map(h => h.maclar.map(m => gun(m.tarih)).filter(x => !isNaN(x)));
  let i = tarihler.findIndex(d => d.some(x => x >= pzt && x <= pzr));
  if (i < 0) i = tarihler.findIndex(d => d.some(x => x >= bugun));
  return i < 0 ? liste.length - 1 : i;
}

module.exports = { buHaftaIndex, TVF, LIGLER, metin, ligSayfasi, gonder, tablo, haftalar };
