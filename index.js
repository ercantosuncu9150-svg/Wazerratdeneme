const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');
const os = require('os');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(express.json());

let veritabani = { linkler: {}, ziyaretler: {} };

function veriYukle() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      veritabani = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      console.log('✅ Veriler yüklendi');
    }
  } catch(e) {
    console.error('Yükleme hatası:', e.message);
  }
}

function veriKaydet() {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(veritabani, null, 2));
    console.log('💾 Veriler kaydedildi');
  } catch(e) {
    console.error('Kayıt hatası:', e.message);
  }
}

veriYukle();

async function ipBilgi(ip) {
  try {
    const cevap = await axios.get(`http://ip-api.com/json/${ip}?fields=status,country,regionName,city,isp,org,timezone,lat,lon,query,as,asname,reverse,mobile,proxy,hosting`);
    if (cevap.data.status === 'success') {
      return {
        ip: cevap.data.query || ip,
        ulke: cevap.data.country || 'Bilinmiyor',
        sehir: cevap.data.city || 'Bilinmiyor',
        bolge: cevap.data.regionName || 'Bilinmiyor',
        isp: cevap.data.isp || cevap.data.org || 'Bilinmiyor',
        as: cevap.data.as || 'Bilinmiyor',
        asname: cevap.data.asname || 'Bilinmiyor',
        zamanDilimi: cevap.data.timezone || 'Bilinmiyor',
        enlem: cevap.data.lat || 0,
        boylam: cevap.data.lon || 0,
        mobil: cevap.data.mobile || false,
        proxy: cevap.data.proxy || false,
        hosting: cevap.data.hosting || false
      };
    }
    return { ip, ulke: 'Bilinmiyor', sehir: 'Bilinmiyor', bolge: 'Bilinmiyor', isp: 'Bilinmiyor', as: 'Bilinmiyor', asname: 'Bilinmiyor', zamanDilimi: 'Bilinmiyor', enlem: 0, boylam: 0, mobil: false, proxy: false, hosting: false };
  } catch(e) {
    return { ip, ulke: 'Hata', sehir: 'Hata', bolge: 'Hata', isp: 'Hata', as: 'Hata', asname: 'Hata', zamanDilimi: 'Hata', enlem: 0, boylam: 0, mobil: false, proxy: false, hosting: false };
  }
}

// Cihaz bilgilerini çıkar
function cihazBilgi(userAgent) {
  const bilgi = {
    tarayici: 'Bilinmiyor',
    isletimSistemi: 'Bilinmiyor',
    cihaz: 'Bilinmiyor',
    mobil: false,
    masaustu: false,
    tablet: false
  };
  
  if (!userAgent) return bilgi;
  
  // Tarayıcı
  if (userAgent.includes('Chrome') && !userAgent.includes('Edg')) bilgi.tarayici = 'Chrome';
  else if (userAgent.includes('Firefox')) bilgi.tarayici = 'Firefox';
  else if (userAgent.includes('Safari') && !userAgent.includes('Chrome')) bilgi.tarayici = 'Safari';
  else if (userAgent.includes('Edg')) bilgi.tarayici = 'Edge';
  else if (userAgent.includes('Opera')) bilgi.tarayici = 'Opera';
  else if (userAgent.includes('Brave')) bilgi.tarayici = 'Brave';
  
  // İşletim Sistemi
  if (userAgent.includes('Windows')) bilgi.isletimSistemi = 'Windows';
  else if (userAgent.includes('Mac OS')) bilgi.isletimSistemi = 'macOS';
  else if (userAgent.includes('Linux')) bilgi.isletimSistemi = 'Linux';
  else if (userAgent.includes('Android')) bilgi.isletimSistemi = 'Android';
  else if (userAgent.includes('iOS') || userAgent.includes('iPhone') || userAgent.includes('iPad')) bilgi.isletimSistemi = 'iOS';
  
  // Cihaz tipi
  if (userAgent.includes('Mobile') || userAgent.includes('Android') || userAgent.includes('iPhone')) {
    bilgi.mobil = true;
    bilgi.cihaz = 'Mobil';
  } else if (userAgent.includes('Tablet') || userAgent.includes('iPad')) {
    bilgi.tablet = true;
    bilgi.cihaz = 'Tablet';
  } else {
    bilgi.masaustu = true;
    bilgi.cihaz = 'Masaüstü';
  }
  
  return bilgi;
}

app.post('/api/olustur', (req, res) => {
  const { url, baslik } = req.body;
  if (!url) return res.status(400).json({ hata: 'URL gerekli' });
  
  const id = crypto.randomBytes(4).toString('hex');
  const kod = crypto.randomBytes(3).toString('hex');
  
  veritabani.linkler[id] = {
    url: url,
    baslik: baslik || 'İsimsiz',
    kod: kod,
    olusturma: Date.now(),
    tiklanma: 0
  };
  
  veritabani.ziyaretler[id] = [];
  veriKaydet();
  
  res.json({
    id: id,
    kod: kod,
    link: `https://senin-siten.com/z/${kod}`
  });
});

app.get('/z/:kod', async (req, res) => {
  const kod = req.params.kod;
  let bulunanId = null;
  
  for (const [id, veri] of Object.entries(veritabani.linkler)) {
    if (veri.kod === kod) {
      bulunanId = id;
      break;
    }
  }
  
  if (!bulunanId) return res.status(404).send('Link bulunamadı');
  
  const link = veritabani.linkler[bulunanId];
  link.tiklanma++;
  
  let ip = req.headers['x-forwarded-for'] || req.ip || req.connection.remoteAddress;
  if (ip.includes(',')) ip = ip.split(',')[0].trim();
  if (ip === '::1' || ip === '127.0.0.1') ip = '8.8.8.8';
  
  const userAgent = req.headers['user-agent'];
  const referer = req.headers['referer'] || 'Doğrudan';
  const acceptLanguage = req.headers['accept-language'] || 'Bilinmiyor';
  
  const bilgi = await ipBilgi(ip);
  const cihaz = cihazBilgi(userAgent);
  
  // Ek bilgiler
  const saat = new Date();
  const gun = saat.toLocaleDateString('tr-TR');
  const saatStr = saat.toLocaleTimeString('tr-TR');
  
  const ziyaret = {
    id: crypto.randomBytes(4).toString('hex'),
    zaman: Date.now(),
    gun: gun,
    saat: saatStr,
    ip: bilgi.ip,
    ulke: bilgi.ulke,
    sehir: bilgi.sehir,
    bolge: bilgi.bolge,
    isp: bilgi.isp,
    as: bilgi.as,
    asname: bilgi.asname,
    zamanDilimi: bilgi.zamanDilimi,
    enlem: bilgi.enlem,
    boylam: bilgi.boylam,
    mobil: bilgi.mobil,
    proxy: bilgi.proxy,
    hosting: bilgi.hosting,
    tarayici: cihaz.tarayici,
    isletimSistemi: cihaz.isletimSistemi,
    cihazTipi: cihaz.cihaz,
    cihazMobil: cihaz.mobil,
    userAgent: userAgent,
    referer: referer,
    dil: acceptLanguage
  };
  
  if (!veritabani.ziyaretler[bulunanId]) veritabani.ziyaretler[bulunanId] = [];
  veritabani.ziyaretler[bulunanId].push(ziyaret);
  veriKaydet();
  
  console.log(`📍 ${bilgi.ulke} - ${bilgi.sehir} - ${bilgi.isp} - ${cihaz.cihaz} - ${cihaz.tarayici}`);
  
  res.redirect(link.url);
});

app.get('/api/istatistik/:id', (req, res) => {
  const id = req.params.id;
  if (!veritabani.linkler[id]) {
    return res.status(404).json({ hata: 'Bulunamadı' });
  }
  
  res.json({
    link: veritabani.linkler[id],
    ziyaretler: veritabani.ziyaretler[id] || []
  });
});

app.get('/api/linkler', (req, res) => {
  const sonuc = [];
  for (const [id, veri] of Object.entries(veritabani.linkler)) {
    sonuc.push({
      id: id,
      ...veri,
      ziyaretSayisi: veritabani.ziyaretler[id] ? veritabani.ziyaretler[id].length : 0
    });
  }
  res.json(sonuc);
});

app.delete('/api/sil/:id', (req, res) => {
  const id = req.params.id;
  if (veritabani.linkler[id]) {
    delete veritabani.linkler[id];
    delete veritabani.ziyaretler[id];
    veriKaydet();
    res.json({ basarili: true });
  } else {
    res.status(404).json({ hata: 'Bulunamadı' });
  }
});

app.get('/api/ping', (req, res) => {
  res.json({ durum: 'aktif', zaman: Date.now() });
});

// ============ WEB ARABIRIM ============
app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html lang="tr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>Link Takip Sistemi</title>
<style>
* { margin:0; padding:0; box-sizing:border-box; }
body {
  background: #0a0a1a;
  font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
  padding: 15px;
  color: #fff;
  min-height: 100vh;
}
.container { max-width: 500px; margin: 0 auto; }
.header {
  text-align: center;
  padding: 20px 0 25px;
}
.header h1 {
  font-size: 26px;
  background: linear-gradient(135deg, #00d4ff, #7b2ffc);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}
.header p { color: #666; font-size: 13px; margin-top: 5px; }
.card {
  background: rgba(255,255,255,0.04);
  border: 1px solid rgba(255,255,255,0.06);
  border-radius: 16px;
  padding: 18px;
  margin-bottom: 15px;
}
.card h2 {
  font-size: 15px;
  color: #aaa;
  margin-bottom: 12px;
  font-weight: 500;
}
input {
  width: 100%;
  padding: 12px 14px;
  background: rgba(255,255,255,0.06);
  border: 1px solid rgba(255,255,255,0.08);
  border-radius: 10px;
  color: #fff;
  font-size: 14px;
  margin-bottom: 10px;
  outline: none;
}
input:focus {
  border-color: #7b2ffc;
  box-shadow: 0 0 20px rgba(123,47,252,0.15);
}
input::placeholder { color: #555; }
button {
  width: 100%;
  padding: 12px;
  background: linear-gradient(135deg, #7b2ffc, #00d4ff);
  border: none;
  border-radius: 10px;
  color: #fff;
  font-size: 15px;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s;
}
button:hover {
  transform: scale(1.02);
  box-shadow: 0 0 30px rgba(123,47,252,0.3);
}
button.danger {
  background: linear-gradient(135deg, #ff0040, #ff4400);
}
button.small {
  width: auto;
  padding: 6px 14px;
  font-size: 12px;
  margin: 2px;
}
.link-box {
  background: rgba(0,212,255,0.06);
  border: 1px solid rgba(0,212,255,0.15);
  border-radius: 10px;
  padding: 12px;
  margin-top: 10px;
  word-break: break-all;
  font-size: 13px;
  color: #00d4ff;
  display: none;
}
.link-box .value { font-weight: 500; }
.link-box .copy-btn {
  display: inline-block;
  padding: 6px 14px;
  background: rgba(0,212,255,0.15);
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
  margin-top: 8px;
  color: #00d4ff;
  border: none;
  width: auto;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
th {
  text-align: left;
  color: #666;
  padding: 8px 4px;
  border-bottom: 1px solid rgba(255,255,255,0.05);
  font-weight: 500;
}
td {
  padding: 8px 4px;
  border-bottom: 1px solid rgba(255,255,255,0.03);
  word-break: break-all;
}
.loading { color: #666; font-size: 13px; text-align: center; padding: 20px; }
.hidden { display: none; }
.ziyaret-item {
  padding: 12px;
  border-bottom: 1px solid rgba(255,255,255,0.04);
  font-size: 13px;
}
.ziyaret-item .zaman { color: #666; font-size: 11px; }
.ziyaret-item .ip { color: #00d4ff; font-weight: 500; }
.ziyaret-item .konum { color: #7b2ffc; }
.ziyaret-item .isp { color: #ff8800; }
.ziyaret-item .cihaz { color: #00ff88; }
.ziyaret-item .detay { color: #888; font-size: 12px; }
.badge {
  display: inline-block;
  padding: 2px 10px;
  border-radius: 10px;
  font-size: 10px;
  margin: 2px;
}
.badge-green { background: rgba(0,212,255,0.15); color: #00d4ff; }
.badge-red { background: rgba(255,0,64,0.15); color: #ff0040; }
.badge-orange { background: rgba(255,136,0,0.15); color: #ff8800; }
#ziyaretList { max-height: 500px; overflow-y: auto; }
</style>
</head>
<body>
<div class="container">
<div class="header">
<h1>🎯 Link Takip Sistemi</h1>
<p>Rastgele link oluştur, her şeyi takip et</p>
</div>

<div class="card">
<h2>➕ Yeni Link Oluştur</h2>
<input type="text" id="urlInput" placeholder="Hedef URL (https://...)" />
<input type="text" id="baslikInput" placeholder="Link Başlığı (isteğe bağlı)" />
<button onclick="linkOlustur()">🚀 Link Oluştur</button>
<div class="link-box" id="linkBox">
<div class="value" id="olusanLink"></div>
<button class="copy-btn" onclick="kopyala()">📋 Kopyala</button>
</div>
</div>

<div class="card">
<h2>📊 Linklerim</h2>
<div id="linkListesi"><div class="loading">Henüz link oluşturulmamış</div></div>
</div>

<div class="card hidden" id="detayKarti">
<h2>📍 Ziyaretçi Detayları</h2>
<div id="ziyaretList"><div class="loading">Ziyaretçi yok</div></div>
</div>
</div>

<script>
let linkler = [];

async function linkOlustur() {
  const url = document.getElementById('urlInput').value.trim();
  const baslik = document.getElementById('baslikInput').value.trim();
  if (!url) { alert('Lütfen bir URL girin'); return; }
  
  try {
    const res = await fetch('/api/olustur', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, baslik })
    });
    const data = await res.json();
    
    document.getElementById('linkBox').style.display = 'block';
    document.getElementById('olusanLink').textContent = data.link;
    
    document.getElementById('urlInput').value = '';
    document.getElementById('baslikInput').value = '';
    
    linkleriYenile();
  } catch(e) {
    alert('Hata oluştu: ' + e.message);
  }
}

function kopyala() {
  const link = document.getElementById('olusanLink').textContent;
  navigator.clipboard.writeText(link);
  alert('Link kopyalandı!');
}

async function linkleriYenile() {
  try {
    const res = await fetch('/api/linkler');
    linkler = await res.json();
    renderLinkListesi();
  } catch(e) {
    console.error('Hata:', e);
  }
}

function renderLinkListesi() {
  const div = document.getElementById('linkListesi');
  if (!linkler.length) {
    div.innerHTML = '<div class="loading">Henüz link oluşturulmamış</div>';
    return;
  }
  
  let html = '<table><tr><th>Başlık</th><th>Tıklanma</th><th>İşlem</th></tr>';
  linkler.forEach(l => {
    html += \`<tr>
      <td>\${l.baslik || 'İsimsiz'}</td>
      <td>\${l.tiklanma || 0}</td>
      <td>
        <button class="small" onclick="detayGoster('\${l.id}')">👁 Detay</button>
        <button class="small danger" onclick="linkSil('\${l.id}')">🗑 Sil</button>
      </td>
    </tr>\`;
  });
  html += '</table>';
  div.innerHTML = html;
}

async function detayGoster(id) {
  try {
    const res = await fetch('/api/istatistik/' + id);
    const data = await res.json();
    
    document.getElementById('detayKarti').classList.remove('hidden');
    
    const list = document.getElementById('ziyaretList');
    const ziyaretler = data.ziyaretler || [];
    
    if (!ziyaretler.length) {
      list.innerHTML = '<div class="loading">Bu linke henüz tıklanmadı</div>';
      return;
    }
    
    let html = '';
    ziyaretler.forEach(z => {
      const zaman = new Date(z.zaman).toLocaleString('tr-TR');
      html += \`<div class="ziyaret-item">
        <div><span class="ip">\${z.ip}</span></div>
        <div><span class="konum">📍 \${z.ulke} - \${z.sehir}</span></div>
        <div><span class="isp">📡 \${z.isp}</span></div>
        <div><span class="cihaz">📱 \${z.cihazTipi || 'Bilinmiyor'} - \${z.tarayici || 'Bilinmiyor'}</span></div>
        <div class="detay">🕐 \${zaman}</div>
        <div class="detay">🌐 \${z.tarayici || 'Bilinmiyor'} - \${z.isletimSistemi || 'Bilinmiyor'}</div>
        <div class="detay">🔗 \${z.referer || 'Doğrudan'}</div>
        <div>
          \${z.mobil ? '<span class="badge badge-green">📱 Mobil</span>' : '<span class="badge badge-orange">💻 Masaüstü</span>'}
          \${z.proxy ? '<span class="badge badge-red">🛡 Proxy</span>' : ''}
        </div>
      </div>\`;
    });
    list.innerHTML = html;
    
    document.getElementById('detayKarti').scrollIntoView({ behavior: 'smooth' });
  } catch(e) {
    alert('Hata: ' + e.message);
  }
}

async function linkSil(id) {
  if (!confirm('Bu link silinsin mi?')) return;
  try {
    await fetch('/api/sil/' + id, { method: 'DELETE' });
    linkleriYenile();
    document.getElementById('detayKarti').classList.add('hidden');
  } catch(e) {
    alert('Hata: ' + e.message);
  }
}

linkleriYenile();
setInterval(linkleriYenile, 5000);
</script>
</body>
</html>
  `);
});

// ============ KEEP-ALIVE ============
setInterval(() => {
  try {
    fetch(`http://localhost:${PORT}/api/ping`).catch(() => {});
    console.log('💓 Keep-Alive');
  } catch(e) {}
}, 30000);

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🚀 Sunucu ${PORT} portunda çalışıyor`);
  console.log('📍 Tüm ziyaretçi bilgileri toplanıyor');
});

process.on('uncaughtException', (err) => {
  console.log('⚠️ Hata:', err.message);
});

process.on('unhandledRejection', (err) => {
  console.log('⚠️ Promise hatası:', err);
});