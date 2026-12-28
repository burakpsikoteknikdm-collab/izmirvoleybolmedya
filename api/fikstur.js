// TVF lig fikstürünü haftalara bölünmüş JSON olarak döndürür: /api/fikstur?lig=sultanlar-ligi&grup=B
const { TVF, LIGLER, ligSayfasi, gonder, haftalar, buHaftaIndex } = require('./_tvf');

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams;
  const lig = q.get('lig') || 'sultanlar-ligi';
  if (!LIGLER[lig]) return gonder(res, 400, { hata: 'Bilinmeyen lig' }, 'no-store');
  try {
    const s = await ligSayfasi(lig, { sekme: 'fikstur', grup: q.get('grup') });
    const liste = haftalar(s.html);
    gonder(res, 200, {
      lig, ad: LIGLER[lig], grup: s.grup, gruplar: s.gruplar,
      haftalar: liste, buHafta: buHaftaIndex(liste),
      kaynak: `${TVF}/lig/${lig}?sekme=fikstur`, guncelleme: new Date().toISOString()
    }, 's-maxage=300, stale-while-revalidate=3600');
  } catch (e) {
    gonder(res, 502, { hata: 'Fikstür şu an alınamadı.' }, 'no-store');
  }
};
