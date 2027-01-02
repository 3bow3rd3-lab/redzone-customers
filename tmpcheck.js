
/* ============================================================
   ØµÙØ­Ø© Ø§Ù„Ø²Ø¨ÙˆÙ† â€” Red Zone Club
   ØªØ®Ø§Ø·Ø¨ Firebase Ù…Ø¨Ø§Ø´Ø±Ø© Ø¹Ø¨Ø± REST (Ø¨Ù„Ø§ Ø­Ø²Ù…Ø© SDK ÙˆØ¨Ù„Ø§ Ø®Ø§Ø¯Ù…):
   - ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„/Ø§Ù„Ø­Ø³Ø§Ø¨ Ø¹Ø¨Ø± Firebase Authentication (Identity Toolkit REST)
   - Ø§Ù„Ø¨ÙŠØ§Ù†Ø§Øª Ø¹Ø¨Ø± Realtime Database REST
   Ø¬Ù…ÙŠØ¹ Ø§Ù„ØµÙ„Ø§Ø­ÙŠØ§Øª Ù…Ø­ÙƒÙˆÙ…Ø© Ø¨Ù‚ÙˆØ§Ø¹Ø¯ firebase-rules.json ÙÙŠ Ù…Ø´Ø±ÙˆØ¹ Ø§Ù„ØµØ§Ù„Ø©.
   ============================================================ */

const LS = { tok:'rz_tok', ref:'rz_ref', exp:'rz_exp', phone:'rz_phone', name:'rz_name', pts:'rz_pts' };
let idToken=null, refreshToken=null, tokExp=0, myPhone=null, myName='';
let bookWhen='now';
let ALL_GAMES={};
let GAME_IMG_CACHE={};


function $(id){ return document.getElementById(id); }
function toast(msg){ const t=$('toast'); t.textContent=msg; t.classList.remove('hidden');
  clearTimeout(toast._h); toast._h=setTimeout(()=>t.classList.add('hidden'),3200); }
function go(scr){
  const inv = sessionStorage.getItem('rz_invite');
  // Ø§Ù„Ù‚Ø§Ø¯Ù… Ù…Ù† Ø±Ù…Ø² Ø¯Ø¹ÙˆØ© ÙŠÙÙØªØ­ Ù„Ù‡ Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„Ø­Ø³Ø§Ø¨ Ù…Ø¹ Ø±Ù‚Ù… ØµØ¯ÙŠÙ‚Ù‡
  if (inv){ $('su-ref').value = inv; if (scr==='login' && !go.shown) scr='signup'; go.shown = true; }
  ['login','signup'].forEach(s=>$('sc-'+s).classList.toggle('hidden', s!==scr));
}
function invite(){
  const box = $('qrBox');
  if (box.style.display !== 'none'){ box.style.display='none'; return; }
  const q = qrcode(0, 'M'); q.addData(`${location.origin}${location.pathname}?ref=${myPhone}`); q.make();
  $('qrImg').innerHTML = q.createSvgTag({ cellSize:6, margin:8, scalable:true });
  box.style.display='block'; box.scrollIntoView({behavior:'smooth'});
}
const invitedBy = (new URLSearchParams(location.search).get('ref') || '').replace(/\D/g,'');
if (invitedBy) sessionStorage.setItem('rz_invite', invitedBy);
function digitsOnly(s){ return (s||'').replace(/[^0-9]/g,''); }
function validPhone(s){ const d=digitsOnly(s); return d.length>=8 && d.length<=15 ? d : null; }
function validPin(s){ return /^[0-9]{6}$/.test(s||''); }
function fmt(n){ return Math.round(n).toLocaleString('en-US'); }

/* ---------------- Firebase Auth REST (Identity Toolkit) ---------------- */
async function authCall(path, body){
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:${path}?key=${FB_API_KEY}`, {
    method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(body)
  });
  const j = await r.json();
  if (!r.ok) throw new Error(j?.error?.message || 'auth_error');
  return j;
}
async function signUp(phone, pin){
  return authCall('signUp', { email: phone+EMAIL_DOMAIN, password: pin, returnSecureToken: true });
}
async function signIn(phone, pin){
  return authCall('signInWithPassword', { email: phone+EMAIL_DOMAIN, password: pin, returnSecureToken: true });
}
async function refreshIdToken(){
  const r = await fetch(`https://securetoken.googleapis.com/v1/token?key=${FB_API_KEY}`, {
    method:'POST', headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:`grant_type=refresh_token&refresh_token=${encodeURIComponent(refreshToken)}`
  });
  const j = await r.json();
  if(!r.ok) throw new Error('refresh_failed');
  idToken = j.id_token; refreshToken = j.refresh_token; tokExp = Date.now() + (parseInt(j.expires_in||'3600')*1000);
  localStorage.setItem(LS.tok, idToken); localStorage.setItem(LS.ref, refreshToken); localStorage.setItem(LS.exp, String(tokExp));
}
async function ensureToken(){
  if (!refreshToken) throw new Error('no_session');
  if (Date.now() > tokExp - 60000) await refreshIdToken();
  return idToken;
}
function saveSession(j, phone, name){
  idToken=j.idToken||j.id_token; refreshToken=j.refreshToken||j.refresh_token;
  tokExp = Date.now() + (parseInt(j.expiresIn||j.expires_in||'3600')*1000);
  myPhone=phone; myName=name;
  localStorage.setItem(LS.tok, idToken); localStorage.setItem(LS.ref, refreshToken);
  localStorage.setItem(LS.exp, String(tokExp)); localStorage.setItem(LS.phone, phone); localStorage.setItem(LS.name, name);
}
function clearSession(){
  idToken=refreshToken=null; myPhone=null;
  [LS.tok,LS.ref,LS.exp,LS.phone,LS.name,LS.pts].forEach(k=>localStorage.removeItem(k));
}

/* ---------------- Realtime Database REST ---------------- */
async function dbGet(path, auth=true){
  const url = `${FB_DB_URL}/${path}.json` + (auth ? `?auth=${await ensureToken()}` : '');
  const r = await fetch(url);
  if (!r.ok) throw new Error('db_get_'+r.status);
  return r.json();
}
async function dbPut(path, value){
  const url = `${FB_DB_URL}/${path}.json?auth=${await ensureToken()}`;
  const r = await fetch(url, { method:'PUT', body: JSON.stringify(value) });
  if (!r.ok) throw new Error('db_put_'+r.status);
  return r.json();
}
async function dbPatch(path, value){
  const url = `${FB_DB_URL}/${path}.json?auth=${await ensureToken()}`;
  const r = await fetch(url, { method:'PATCH', body: JSON.stringify(value) });
  if (!r.ok) throw new Error('db_patch_'+r.status);
  return r.json();
}

/* ---------------- ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„ / Ø¥Ù†Ø´Ø§Ø¡ Ø­Ø³Ø§Ø¨ ---------------- */
$('li-go').onclick = async ()=>{
  const phone = validPhone($('li-phone').value);
  const pin = $('li-pin').value.trim();
  $('li-err').textContent='';
  if (!phone){ $('li-err').textContent='Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù… Ù‡Ø§ØªÙ ØµØ­ÙŠØ­Ø§Ù‹'; return; }
  if (!validPin(pin)){ $('li-err').textContent='Ø§Ù„Ø±Ù…Ø² Ø§Ù„Ø³Ø±ÙŠ 6 Ø£Ø±Ù‚Ø§Ù…'; return; }
  $('li-go').disabled=true; $('li-go').textContent='Ø¬Ø§Ø±Ù Ø§Ù„Ø¯Ø®ÙˆÙ„â€¦';
  try{
    const j = await signIn(phone, pin);
    saveSession(j, phone, localStorage.getItem(LS.name)||'');
    await loadProfileAndHome(true);
  }catch(e){
    $('li-err').textContent = /INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND/.test(e.message)
      ? 'Ø±Ù‚Ù… Ø§Ù„Ù‡Ø§ØªÙ Ø£Ùˆ Ø§Ù„Ø±Ù…Ø² Ø§Ù„Ø³Ø±ÙŠ ØºÙŠØ± ØµØ­ÙŠØ­' : 'ØªØ¹Ø°Ù‘Ø± Ø§Ù„Ø§ØªØµØ§Ù„ØŒ Ø­Ø§ÙˆÙ„ Ù…Ø±Ø© Ø£Ø®Ø±Ù‰';
  }finally{ $('li-go').disabled=false; $('li-go').textContent='ØªØ³Ø¬ÙŠÙ„ Ø§Ù„Ø¯Ø®ÙˆÙ„'; }
};

$('su-go').onclick = async ()=>{
  const name = ($('su-name').value||'').trim();
  const phone = validPhone($('su-phone').value);
  const pin = $('su-pin').value.trim();
  $('su-err').textContent='';
  if (!name){ $('su-err').textContent='Ø§ÙƒØªØ¨ Ø§Ø³Ù…Ùƒ'; return; }
  if (!phone){ $('su-err').textContent='Ø£Ø¯Ø®Ù„ Ø±Ù‚Ù… Ù‡Ø§ØªÙ ØµØ­ÙŠØ­Ø§Ù‹'; return; }
  if (!validPin(pin)){ $('su-err').textContent='Ø§Ù„Ø±Ù…Ø² Ø§Ù„Ø³Ø±ÙŠ 6 Ø£Ø±Ù‚Ø§Ù…'; return; }
  $('su-go').disabled=true; $('su-go').textContent='Ø¬Ø§Ø±Ù Ø§Ù„Ø¥Ù†Ø´Ø§Ø¡â€¦';
  try{
    const j = await signUp(phone, pin);
    saveSession(j, phone, name);
    // Ø¥Ù†Ø´Ø§Ø¡ Ø³Ø¬Ù„ Ø§Ù„Ø²Ø¨ÙˆÙ† (uid = Ø­Ø³Ø§Ø¨Ù‡ ÙÙŠ Firebase Authentication)
    const ref = $('su-ref').value.replace(/\D/g,'');
    await dbPut(`customers/${phone}`, { uid: j.localId, name, pts: 0, active: false, t: Date.now(), ...(/^\d{8,15}$/.test(ref) && ref !== phone ? { ref } : {}) });
    localStorage.setItem(LS.pts, '0');
    await loadProfileAndHome(true);
    toast('ØªÙ… Ø¥Ù†Ø´Ø§Ø¡ Ø­Ø³Ø§Ø¨ÙƒØŒ Ø£Ù‡Ù„Ø§Ù‹ Ø¨Ùƒ!');
  }catch(e){
    $('su-err').textContent = /EMAIL_EXISTS/.test(e.message)
      ? 'Ù‡Ø°Ø§ Ø§Ù„Ø±Ù‚Ù… Ù…Ø³Ø¬ÙŽÙ‘Ù„ Ù…Ø³Ø¨Ù‚Ø§Ù‹ØŒ Ø³Ø¬Ù‘Ù„ Ø§Ù„Ø¯Ø®ÙˆÙ„ Ø¨Ø¯Ù„Ø§Ù‹ Ù…Ù† Ø°Ù„Ùƒ' : 'ØªØ¹Ø°Ù‘Ø± Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„Ø­Ø³Ø§Ø¨ØŒ Ø­Ø§ÙˆÙ„ Ù…Ø±Ø© Ø£Ø®Ø±Ù‰';
  }finally{ $('su-go').disabled=false; $('su-go').textContent='Ø¥Ù†Ø´Ø§Ø¡ Ø§Ù„Ø­Ø³Ø§Ø¨'; }
};

function logout(){ clearSession(); go('login'); $('sc-home').classList.add('hidden'); }

/* ---------------- Ø§Ù„Ø´Ø§Ø´Ø© Ø§Ù„Ø±Ø¦ÙŠØ³ÙŠØ© ---------------- */
async function loadProfileAndHome(first){
  try{
    const c = await dbGet(`customers/${myPhone}`);
    if (!c){ logout(); toast('Ù‡Ø°Ø§ Ø§Ù„Ø­Ø³Ø§Ø¨ Ù…Ø­Ø°ÙˆÙØŒ Ø±Ø§Ø¬Ø¹ Ø§Ù„ØµØ§Ù„Ø©'); return; }
    if (c){
      loadHistory(); setTimeout(loadHistory, 2500);
      myName = c.name || myName;
      const pts = c.pts || 0;
      const prevPts = parseInt(localStorage.getItem(LS.pts)||'0', 10);
      if (!first && pts > prevPts){
        toast(`+${pts-prevPts} Ù†Ù‚Ø·Ø© â€” Ø´ÙƒØ±Ø§Ù‹ Ù„Ø²ÙŠØ§Ø±ØªÙ†Ø§!`);
      }
      localStorage.setItem(LS.pts, String(pts));
      renderPts(pts);
      $('activeNote').textContent = c.active ? '' : 'Ø¨Ø§Ù†ØªØ¸Ø§Ø± ØªÙØ¹ÙŠÙ„ Ø§Ù„Ù…ÙˆØ¸Ù Ù„Ø­Ø³Ø§Ø¨Ùƒ Ø¹Ù†Ø¯ Ø£ÙˆÙ„ Ø²ÙŠØ§Ø±Ø©';
    }
  }catch(e){ /* ØªØ¬Ø§Ù‡Ù„ ÙØ´Ù„ Ø§Ù„ØªØ­Ø¯ÙŠØ« Ø§Ù„ØµØ§Ù…Øª */ }

  $('hi').textContent = `Ø£Ù‡Ù„Ø§Ù‹ØŒ ${myName||''}`;
  go(null); $('sc-login').classList.add('hidden'); $('sc-signup').classList.add('hidden');
  $('sc-home').classList.remove('hidden');

  rotateQuote();
  refreshFree();
  refreshTour();
  refreshSession();
  refreshBookingStatus();
}

var goal = 1000, reward = 'Ø³Ø§Ø¹Ø© Ù…Ø¬Ø§Ù†ÙŠØ©', lastPts = 0;
function renderPts(pts){
  lastPts = pts;
  $('ptsNum').textContent = fmt(pts);
  $('goalNum').textContent = fmt(goal);
  $('ptsBar').style.width = Math.min(100, pts*100/goal) + '%';
  $('ptsLeft').textContent = pts>=goal ? `Ù…Ø¨Ø±ÙˆÙƒ! Ø¬Ø§Ø¦Ø²ØªÙƒ Ø¬Ø§Ù‡Ø²Ø©: ${reward}` : `Ø¨Ø§Ù‚ÙŠ ${goal-pts} Ù†Ù‚Ø·Ø© Ù„Ù„Ø­ØµÙˆÙ„ Ø¹Ù„Ù‰ ${reward}`;
}
function rotateQuote(){}

const esc = t => String(t).replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
var wanted = 0, taken = [];
function watchDev(){
  const d = +$('bookDev').value; if (!d) return;
  wanted = d; if (window.Notification) Notification.requestPermission();
  toast(`Ø³Ù†Ù†Ø¨Ù‡Ùƒ Ø¹Ù†Ø¯ ÙØ±Ø§Øº Ø¬Ù‡Ø§Ø² ${d} Ù…Ø§ Ø¯Ø§Ù…Øª Ø§Ù„ØµÙØ­Ø© Ù…ÙØªÙˆØ­Ø©`); refreshFree();
}
async function refreshExtra(){
  loadHistory();
  try{
    const all = await dbGet('slots') || {};
    taken = Object.entries(all).filter(([k,t])=>Date.now()-t < 72000000).map(([k])=>{ const [d,h]=k.split('_'); return { d:+d, m:+h.slice(0,2)*60 + +h.slice(2), txt:`${h.slice(0,2)}:${h.slice(2)}` }; });
    $('slotsTxt').textContent = taken.length ? 'Ù…Ø­Ø¬ÙˆØ²: ' + taken.map(s=>`Ø¬Ù‡Ø§Ø² ${s.d} Ø§Ù„Ø³Ø§Ø¹Ø© ${s.txt}`).join('ØŒ ') : '';
  }catch(e){ /* ØªØ¬Ø§Ù‡Ù„ */ }
}
async function loadDebt(){
  try{
    const n = await dbGet(`mydebt/${myPhone}`);
    $('debtCard').style.display = n > 0 ? 'block' : 'none';
    if (n > 0) $('debtTxt').textContent = `${fmt(n)} Ù„.Ø³`;
  }catch(e){ /* ØªØ¬Ø§Ù‡Ù„ */ }
}
async function loadHistory(){
  loadDebt();
  try{
    const h = Object.values(await dbGet(`history/${myPhone}`) || {}).sort((a,b)=>b.t-a.t).slice(0,30);
    const up = h.filter(x=>x.d>0); // Ø§Ù„Ø²ÙŠØ§Ø¯Ø§Øª ÙÙ‚Ø·
    $('histList').innerHTML = !up.length ? 'Ù„Ø§ ÙŠÙˆØ¬Ø¯ Ø³Ø¬Ù„ Ø¨Ø¹Ø¯' : up.map(x=>`<div class="line"><span>${esc(x.r==='ØªØ¹Ø¯ÙŠÙ„ Ù…Ù† Ø§Ù„Ø¥Ø¯Ø§Ø±Ø©' ? 'Ù‡Ø¯ÙŠØ© Ù…Ù† Ø§Ù„Ø¥Ø¯Ø§Ø±Ø©' : x.r)} Â· ${new Date(x.t).toLocaleDateString('en-GB')}</span><span dir="ltr">${x.d>0?'+':''}${x.d|0}</span></div>`).join('');
  }catch(e){ /* ØªØ¬Ø§Ù‡Ù„ */ }
}
var tour = null;
async function refreshTour(){
  try{
    tour = await dbGet('tour', false);
    $('tourCard').style.display = tour ? 'block' : 'none'; if (!tour) return;
    const me = await dbGet(`tourp/${myPhone}`).catch(()=>null);
    const mine = me && me.tid === tour.id;
    $('tourTxt').innerHTML = `<div>${esc(tour.game)} Â· ${esc(tour.when)}</div><div class="muted">Ø§Ù„Ø±Ø³Ù… ${fmt(tour.fee)} Ù„.Ø³ Â· Ø§Ù„Ø¬Ø§Ø¦Ø²Ø© ${fmt(tour.prize)} Ù„.Ø³ Â· Ø§Ù„Ù…Ù‚Ø§Ø¹Ø¯ ${tour.seats|0}</div>` +
      (tour.winner ? `<div>ðŸ¥‡ Ø§Ù„ÙØ§Ø¦Ø²: ${esc(tour.winner)}</div>` : '') +
      (mine ? `<div>${me.paid ? 'âœ… Ø§Ø´ØªØ±Ø§ÙƒÙƒ Ù…Ø¤ÙƒØ¯' : 'â³ Ù…Ø³Ø¬Ù‘Ù„ØŒ Ø§Ø¯ÙØ¹ Ø§Ù„Ø±Ø³Ù… ÙÙŠ Ø§Ù„ØµØ§Ù„Ø© Ù„ØªØ£ÙƒÙŠØ¯ Ù…Ù‚Ø¹Ø¯Ùƒ'}</div>` : '');
    $('tourBtn').style.display = mine || tour.round || tour.winner ? 'none' : 'block';
  }catch(e){ /* ØªØ¬Ø§Ù‡Ù„ */ }
}
async function joinTour(){
  if (!tour) return;
  try{ await dbPut(`tourp/${myPhone}`, { tid: tour.id, name: myName, paid: false }); toast('ØªÙ… ØªØ³Ø¬ÙŠÙ„Ùƒ'); refreshTour(); }
  catch(e){ toast('ØªØ¹Ø°Ù‘Ø± Ø§Ù„ØªØ³Ø¬ÙŠÙ„ØŒ Ø±Ø§Ø¬Ø¹ Ø§Ù„ØµØ§Ù„Ø©'); }
}
var openMin = null, closeMin = null;
// ÙŠÙ‚Ø¨Ù„ 16:00 ÙˆÙƒØ°Ù„Ùƒ Ø§Ù„Ù‚ÙŠÙ… Ø§Ù„Ù‚Ø¯ÙŠÙ…Ø© Ù…Ø«Ù„ 4:00pm
function toMin(v){
  const m = /^\s*(\d{1,2}):(\d{2})\s*(am|pm)?\s*$/i.exec(v || ''); if (!m) return null;
  let h = +m[1]; if (m[3]) h = h % 12 + (m[3].toLowerCase()==='pm' ? 12 : 0);
  return h < 24 && +m[2] < 60 ? h*60 + +m[2] : null;
}
// Ø§Ù„Ø¥ØºÙ„Ø§Ù‚ Ù‚Ø¯ ÙŠÙƒÙˆÙ† Ø¨Ø¹Ø¯ Ù…Ù†ØªØµÙ Ø§Ù„Ù„ÙŠÙ„
function inHours(t){
  if (openMin===null || closeMin===null || openMin===closeMin) return true;
  return openMin < closeMin ? (t>=openMin && t<closeMin) : (t>=openMin || t<closeMin);
}
const t12 = m => `${Math.floor(m/60)%12 || 12}:${String(m%60).padStart(2,'0')} ${m<720 ? 'Øµ' : 'Ù…'}`;
function showShop(){
  if (openMin===null || closeMin===null) return;
  const d = new Date(), open = inHours(d.getHours()*60 + d.getMinutes());
  $('shopState').textContent = open ? 'Ø§Ù„ØµØ§Ù„Ø© Ù…ÙØªÙˆØ­Ø© Ø§Ù„Ø¢Ù†' : 'Ø§Ù„ØµØ§Ù„Ø© Ù…ØºÙ„Ù‚Ø© Ø§Ù„Ø¢Ù†';
  $('shopDot').style.background = open ? 'var(--green)' : 'var(--red)';
  $('shopBox').classList.toggle('closed', !open);
  $('hoursTxt').textContent = `Ù…Ù† ${t12(openMin)} Ø¥Ù„Ù‰ ${t12(closeMin)}`;
}
setInterval(showShop, 30000);
async function setShow(v){
  try{ await dbPut(`customers/${myPhone}/show`, v); toast(v ? 'Ø³ÙŠØ¸Ù‡Ø± Ø§Ø³Ù…Ùƒ ÙÙŠ Ø§Ù„Ù„ÙˆØ­Ø©' : 'Ø£ÙØ®ÙÙŠ Ø§Ø³Ù…Ùƒ'); }
  catch(e){ $('showMe').checked = !v; toast('ØªØ¹Ø°Ù‘Ø± Ø§Ù„Ø­ÙØ¸'); }
}
async function cancelBooking(){
  if (!lastBookingId || !confirm('Ø¥Ù„ØºØ§Ø¡ Ø§Ù„Ø­Ø¬Ø²ØŸ')) return;
  try{
    const b = await dbGet(`bookings/${lastBookingId}`);
    const m = /^(\d\d):(\d\d) #(\d+)$/.exec((b && b.when) || '');
    const send = async body => (await fetch(`${FB_DB_URL}/.json?auth=${await ensureToken()}`, { method:'PATCH', body: JSON.stringify(body) })).ok;
    const mark = { [`bookings/${lastBookingId}/st`]: 'cx' };
    const full = m ? { ...mark, [`slots/${m[3]}_${m[1]}${m[2]}`]: null, [`slotu/${m[3]}_${m[1]}${m[2]}`]: null } : mark;
    if (!(await send(full)) && !(await send(mark))) throw new Error();
    lastBookingId = null; localStorage.removeItem('rz_last_booking');
    $('bookStatus').textContent = 'Ø£ÙÙ„ØºÙŠ Ø§Ù„Ø­Ø¬Ø²'; $('cancelBtn').style.display = 'none';
  }catch(e){ toast('ØªØ¹Ø°Ù‘Ø± Ø§Ù„Ø¥Ù„ØºØ§Ø¡ØŒ Ø±Ø§Ø¬Ø¹ Ø§Ù„ØµØ§Ù„Ø©'); }
}
function notifyStatus(b){
  const key = `${lastBookingId}:${b.st}`;
  if (localStorage.getItem('rz_bst') === key) return;
  localStorage.setItem('rz_bst', key);
  const msg = { ok:'âœ… Ù‚ÙØ¨Ù„ Ø­Ø¬Ø²Ùƒ', no:'âŒ Ø±ÙÙØ¶ Ø­Ø¬Ø²Ùƒ', late:'âŒ› Ø§Ù†ØªÙ‡Ù‰ Ø­Ø¬Ø²Ùƒ Ù„ØªØ£Ø®Ø± Ø§Ù„ÙˆØµÙˆÙ„' }[b.st];
  if (!msg) return;
  toast(msg); if (navigator.vibrate) navigator.vibrate([200,100,200]);
  if (window.Notification && Notification.permission==='granted') navigator.serviceWorker.ready.then(r=>r.showNotification('Red Zone Club',{body:msg,icon:'rz-192.png'}));
}
function openBook(){ $('bookPage').style.display='block'; history.pushState({book:1}, ''); refreshExtra(); }
window.addEventListener('popstate', ()=>{ $('bookPage').style.display='none'; });
new MutationObserver(()=>{ $('mainBook').textContent = $('bookStatus').textContent; }).observe($('bookStatus'), { childList:true, characterData:true, subtree:true });
var maint = '';
const PAD = '<svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10a5 5 0 0 1 5 5l-1 5a2.5 2.5 0 0 1-4.3 1L15 16H9l-1.7 2a2.5 2.5 0 0 1-4.3-1l-1-5a5 5 0 0 1 5-5Z"/><path d="M7 10v4M5 12h4M16 11h.01M18 13h.01"/></svg>';
async function refreshFree(){
  try{
    const p = await (await fetch(`${FB_DB_URL}/public.json`)).json() || {};
    $('freeTxt').textContent = (p.free==null ? 'â€”' : `${p.free} Ø¬Ù‡Ø§Ø² ÙØ§Ø±Øº`);
    $('hoursTxt').textContent = p.open && p.close ? `Ù…Ù† ${p.open} Ø¥Ù„Ù‰ ${p.close}` : 'â€”';
    const wa = String(p.wa || '').replace(/\D/g,'').replace(/^0(?=9)/,'963');
    $('waBtn').style.display = wa ? '' : 'none'; if (wa) $('waBtn').href = `https://wa.me/${wa}`;
    const map = /^https:\/\//.test(p.map || '') ? p.map : '';
    $('mapBtn').style.display = map ? '' : 'none'; if (map) $('mapBtn').href = map;
    let top = []; try{ top = JSON.parse(p.top || '[]'); }catch(e){}
    $('topList').innerHTML = top.map((t,i)=>`<div class="line"><span>${i+1}. ${esc(t.n)}</span><span>${fmt(t.p|0)} Ù†Ù‚Ø·Ø©</span></div>`).join('') || 'â€”';
    if (myPhone && idToken) dbGet(`customers/${myPhone}`).then(c=>{ $('showMe').checked = !!(c && c.show); }).catch(()=>{});
    openMin = toMin(p.open); closeMin = toMin(p.close); showShop();
    goal = p.goal || 1000; reward = p.reward || 'Ø³Ø§Ø¹Ø© Ù…Ø¬Ø§Ù†ÙŠØ©'; renderPts(lastPts);
    const devs = [...(p.devs || '')];
    maint = p.maint || '';
    devs.forEach((d,i)=>{ if (maint[i]==='1') devs[i]='m'; });
    if (devs.length) $('freeTxt').textContent = `${devs.filter(d=>d==='0').length} Ø¬Ù‡Ø§Ø² ÙØ§Ø±Øº`;
    const stName = d => d==='m' ? 'ØµÙŠØ§Ù†Ø©' : (d==='1' ? 'Ù…Ø´ØºÙˆÙ„' : 'ÙØ§Ø±Øº');
    $('offerCard').style.display = p.offer ? 'block' : 'none'; $('offerTxt').textContent = p.offer || '';
    let menu = []; try{ menu = JSON.parse(p.menu || '[]'); }catch(e){}
    $('menuList').innerHTML = menu.map(m=>`<div class="line"><span>${esc(m.n)}</span><span>${fmt(m.p)} Ù„.Ø³</span></div>`).join('') || 'â€”';
    if (wanted && devs[wanted-1]==='0'){
      const msg = `Ø¬Ù‡Ø§Ø² ${wanted} ØµØ§Ø± ÙØ§Ø±ØºØ§Ù‹`; wanted = 0; toast(msg);
      if (navigator.vibrate) navigator.vibrate([300,150,300]);
      if (window.Notification && Notification.permission==='granted') navigator.serviceWorker.ready.then(r=>r.showNotification('Red Zone Club',{body:msg,icon:'rz-192.png'}));
    }
    let games = {}; try{
      let raw = p.games;
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch(e){} }
      if (typeof raw === 'string') { try { raw = JSON.parse(raw); } catch(e){} }
      games = (raw && typeof raw === 'object') ? raw : {};
    }catch(e){}
    ALL_GAMES = games;
    $('devList').innerHTML = devs.map((d,i)=>`<div class="dev ${d==='m'?'fix':d==='1'?'busy':'free'}" onclick="openGames(${i+1})">${PAD}<b>Ø¬Ù‡Ø§Ø² ${i+1}</b><span>${stName(d)}</span><span class="games-hint">Ø§Ø¶ØºØ· Ù„ØªØ±Ù‰ Ø§Ù„Ø£Ù„Ø¹Ø§Ø¨</span></div>`).join('');
    const ds = $('drinkSel'), was = ds.value;
    let mn = []; try{ mn = JSON.parse(p.menu || '[]'); }catch(e){}
    ds.innerHTML = mn.map(m=>`<option value="${esc(m.n)}">${esc(m.n)} Â· ${fmt(m.p)} Ù„.Ø³</option>`).join('');
    if (was) ds.value = was;
    refreshWait(devs);
    const sel = $('bookDev'), keep = sel.value;
    sel.innerHTML = devs.map((d,i)=>`<option value="${i+1}" ${d==='m'?'disabled':''}>Ø¬Ù‡Ø§Ø² ${i+1} (${d==='m'?'ÙÙŠ Ø§Ù„ØµÙŠØ§Ù†Ø©':stName(d)+' Ø§Ù„Ø¢Ù†'})</option>`).join('');
    if (keep) sel.value = keep;
  }catch(e){ $('freeTxt').textContent='â€”'; }
}

/* Ø·Ù„Ø¨Ø§Øª Ø§Ù„Ø¬Ù„Ø³Ø©ØŒ Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„Ø§Ù†ØªØ¸Ø§Ø±ØŒ Ø§Ù„ØªÙ‚ÙŠÙŠÙ… */
var stars = 5, inWait = false;
function drawStars(){ $('stars').innerHTML = [1,2,3,4,5].map(i=>`<span onclick="stars=${i};drawStars()">${i<=stars?'â˜…':'â˜†'}</span>`).join(''); }
function sessionExtras(s){
  $('reqCard').style.display = s ? 'block' : 'none';
  const key = 'rz_sess_' + myPhone;
  if (s){
    localStorage.setItem(key, s.dev); $('rateCard').style.display='none';
    $('extBtn').style.display = s.type==='timed' ? '' : 'none';
    if (inWait){ dbDel(`wait/${myPhone}`); inWait = false; }
    refreshReq();
  } else if (localStorage.getItem(key)){ drawStars(); $('rateCard').style.display='block'; }
}
async function dbDel(path){ await fetch(`${FB_DB_URL}/${path}.json?auth=${await ensureToken()}`, { method:'DELETE' }); }
async function sendReq(k, v){
  if (!v) return;
  const id = 'q'+Date.now()+'_'+Math.floor(Math.random()*9000+1000);
  try{
    await dbPut(`req/${id}`, { ph: myPhone, name: myName, k, v, t: Date.now(), st:'wait' });
    localStorage.setItem('rz_req', id); $('reqTxt').textContent = 'â³ Ø£ÙØ±Ø³Ù„ Ø·Ù„Ø¨Ùƒ';
    if (window.Notification && Notification.permission==='default') Notification.requestPermission();
  }catch(e){ toast('ØªØ¹Ø°Ù‘Ø± Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø·Ù„Ø¨'); }
}
async function refreshReq(){
  const id = localStorage.getItem('rz_req'); if (!id) return;
  const q = await dbGet(`req/${id}`).catch(()=>null); if (!q) return;
  const what = q.k==='drink' ? q.v : `ØªÙ…Ø¯ÙŠØ¯ ${q.v} Ø¯Ù‚ÙŠÙ‚Ø©`;
  $('reqTxt').textContent = { wait:`â³ Ø¨Ø§Ù†ØªØ¸Ø§Ø± Ø§Ù„Ù…ÙˆØ¸Ù: ${what}`, ok:`âœ… Ù‚ÙØ¨Ù„: ${what}`, no:`âŒ Ø±ÙÙØ¶: ${what}` }[q.st] || '';
}
async function sendRate(){
  const key = 'rz_sess_' + myPhone;
  try{
    await dbPut(`rate/r${Date.now()}_${Math.floor(Math.random()*9000+1000)}`, { ph: myPhone, dev: +localStorage.getItem(key) || 0, stars, note: $('rateNote').value.trim().slice(0,200), t: Date.now() });
    toast('Ø´ÙƒØ±Ø§Ù‹ Ù„ØªÙ‚ÙŠÙŠÙ…Ùƒ');
  }catch(e){ toast('ØªØ¹Ø°Ù‘Ø± Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„ØªÙ‚ÙŠÙŠÙ…'); return; }
  localStorage.removeItem(key); $('rateNote').value=''; stars=5; $('rateCard').style.display='none';
}
async function refreshWait(devs){
  const full = devs.length && !devs.includes('0');
  inWait = !!(await dbGet(`wait/${myPhone}`).catch(()=>null));
  const free = devs.includes('0');
  if (inWait && free && !sessionStorage.getItem('rz_freed')){
    sessionStorage.setItem('rz_freed','1'); toast('ØµØ§Ø± ÙÙŠ Ø¬Ù‡Ø§Ø² ÙØ§Ø±Øº');
    if (navigator.vibrate) navigator.vibrate([300,150,300]);
    if (window.Notification && Notification.permission==='granted') navigator.serviceWorker.ready.then(r=>r.showNotification('Red Zone Club',{body:'ØµØ§Ø± ÙÙŠ Ø¬Ù‡Ø§Ø² ÙØ§Ø±Øº', icon:'rz-192.png'}));
  }
  if (!free) sessionStorage.removeItem('rz_freed');
  $('waitBtn').style.display = (full || inWait) ? 'block' : 'none';
  $('waitBtn').textContent = inWait ? 'âœ– Ø£Ù„ØºÙ Ø¯ÙˆØ±ÙŠ' : 'â³ ÙƒÙ„ Ø§Ù„Ø£Ø¬Ù‡Ø²Ø© Ù…Ø´ØºÙˆÙ„Ø© â€” Ø³Ø¬Ù‘Ù„ Ø¯ÙˆØ±ÙŠ';
}
async function toggleWait(){
  try{
    if (inWait) await dbDel(`wait/${myPhone}`);
    else { await dbPut(`wait/${myPhone}`, { name: myName, t: Date.now() }); toast('Ø³ÙØ¬Ù‘Ù„ Ø¯ÙˆØ±Ùƒ'); if (window.Notification) Notification.requestPermission(); }
  }catch(e){ toast('ØªØ¹Ø°Ù‘Ø± Ø§Ù„ØªØ³Ø¬ÙŠÙ„'); }
  refreshFree();
}
async function refreshSession(){
  try{
    const s = await dbGet(`sessions/${myPhone}`);
    sessionExtras(s);
    if (!s){ $('sessCard').style.display='none'; return; }
    $('sessCard').style.display='block';
    const drinks = s.drinks ? Object.values(s.drinks) : [];
    let drTotal=0, drHtml='';
    drinks.forEach(d=>{ drTotal += (d.p||0)*(d.q||0); drHtml += `<div class="line"><span>${esc(d.n)} Ã— ${d.q|0}</span><span class="muted">${fmt((d.p||0)*(d.q||0))}</span></div>`; });
    let timeTxt='';
    if (s.type === 'timed'){
      const elapsed = Math.floor((Date.now()-s.start)/1000);
      const remain = Math.max(0, Math.round((s.mins||0)*60 - elapsed));
      timeTxt = `<div class="line"><span>Ø§Ù„ÙˆÙ‚Øª Ø§Ù„Ù…ØªØ¨Ù‚ÙŠ (ØªÙ‚Ø±ÙŠØ¨ÙŠ)</span><span style="font-weight:700;color:var(--amber)">${hms(remain)}</span></div>`;
    } else {
      const elapsed = Math.floor((Date.now()-s.start)/1000);
      timeTxt = `<div class="line"><span>Ù…Ø¶Ù‰ Ù…Ù† ÙˆÙ‚ØªÙƒ (ØªÙ‚Ø±ÙŠØ¨ÙŠ)</span><span style="font-weight:700">${hms(elapsed)}</span></div>`;
    }
    $('sessBody').innerHTML = `<div class="line"><span>Ø¬Ù‡Ø§Ø² ${s.dev|0}</span><span class="muted"></span></div>` + timeTxt + drHtml +
      `<div class="line" style="border-top:1px solid var(--line);padding-top:6px"><span>Ø§Ù„Ù…Ø´Ø±ÙˆØ¨Ø§Øª</span><span>${fmt(drTotal)}</span></div>`;
  }catch(e){ $('sessCard').style.display='none'; }
}
function hms(s){ s=Math.max(0,s); const h=Math.floor(s/3600), m=Math.floor(s%3600/60), c=Math.floor(s%60);
  return (h>0? h+':':'') + String(m).padStart(2,'0')+':'+String(c).padStart(2,'0'); }

async function gameCover(name){
  if (GAME_IMG_CACHE[name]!==undefined) return GAME_IMG_CACHE[name];
  if (GAME_IMG[name]) { GAME_IMG_CACHE[name]=GAME_IMG[name]; return GAME_IMG[name]; }
  if (!USE_ITUNES) { GAME_IMG_CACHE[name]=''; return ''; }
  try{
    const r = await fetch('https://itunes.apple.com/search?term='+encodeURIComponent(name)+'&entity=software&limit=1');
    const j = await r.json();
    const url = j.results && j.results[0] ? j.results[0].artworkUrl100 || j.results[0].artworkUrl60 : '';
    GAME_IMG_CACHE[name] = url || '';
    return GAME_IMG_CACHE[name];
  }catch(e){ GAME_IMG_CACHE[name]=''; return ''; }
}

async function openGames(devNum){
  const modal = $('gamesModal'), grid = $('gamesGrid'), title = $('gamesTitle');
  title.textContent = 'Ø§Ù„Ø£Ù„Ø¹Ø§Ø¨ Ø¹Ù„Ù‰ Ø¬Ù‡Ø§Ø² ' + devNum;
  const raw = ALL_GAMES[String(devNum)] || '';
  const list = raw.split(/[,ØŒ]/).map(s=>s.trim()).filter(Boolean);
  if (!list.length){ grid.innerHTML = '<div class="game-card" style="grid-column:1/-1;padding:20px;text-align:center;color:#8B93A7">Ù„Ø§ ØªÙˆØ¬Ø¯ Ø£Ù„Ø¹Ø§Ø¨ Ù…Ø­Ø¯Ø¯Ø© Ù„Ù‡Ø°Ø§ Ø§Ù„Ø¬Ù‡Ø§Ø²</div>'; modal.classList.remove('hidden'); return; }
  grid.innerHTML = list.map(g=>`<div class="game-card"><div style="aspect-ratio:3/4;background:#0a0f1e;display:flex;align-items:center;justify-content:center;color:#6b7280;font-size:28px">ðŸŽ®</div><div class="gn">${esc(g)}</div></div>`).join('');
  modal.classList.remove('hidden');
  $('gamesModal').onclick = function(e){ if (e.target === modal) closeGames(); };
  window.addEventListener('keydown', function k(e){ if (e.key==='Escape' && !modal.classList.contains('hidden')){ closeGames(); window.removeEventListener('keydown', k); } });
  // load covers async
  await Promise.all(list.map(async (g,i)=>{
    const url = await gameCover(g);
    const card = grid.children[i];
    if (!card) return;
    if (url){
      const img = document.createElement('img');
      img.src = url; img.alt = g; img.loading='lazy';
      const ph = card.querySelector('div');
      if (ph) ph.replaceWith(img);
    }
  }));
}
function closeGames(){ $('gamesModal').classList.add('hidden'); }

/* ---------------- Ø§Ù„Ø­Ø¬Ø² ---------------- */
function setWhen(w){ bookWhen=w; ['now','30m','1h'].forEach(k=>$('w-'+k).classList.toggle('on', k===w)); }
let bookBusy=false;
let lastBookingId = localStorage.getItem('rz_last_booking') || null;
async function sendBooking(){
  const at = $('bookAt').value;
  const dev = $('bookDev').value;
  if (!at || !dev){ $('bookStatus').textContent='Ø§Ø®ØªØ± Ø§Ù„Ø¬Ù‡Ø§Ø² ÙˆÙˆÙ‚Øª Ø§Ù„ÙˆØµÙˆÙ„'; return; }
  if (maint[dev-1]==='1'){ $('bookStatus').textContent='Ù‡Ø°Ø§ Ø§Ù„Ø¬Ù‡Ø§Ø² ÙÙŠ Ø§Ù„ØµÙŠØ§Ù†Ø©ØŒ Ø§Ø®ØªØ± ØºÙŠØ±Ù‡'; return; }
  if (!inHours(toMin(at))){ $('bookStatus').textContent=`Ø§Ù„ÙˆÙ‚Øª Ø®Ø§Ø±Ø¬ Ø§Ù„Ø¯ÙˆØ§Ù…ØŒ Ø§Ø®ØªØ± Ø¨ÙŠÙ† ${t12(openMin)} Ùˆ${t12(closeMin)}`; return; }
  if (bookBusy) return;
  if (window.Notification && Notification.permission==='default') Notification.requestPermission();
  bookWhen = `${at} #${dev}`;
  bookBusy=true; $('bookBtn').disabled=true; $('bookStatus').textContent='â³ Ø¬Ø§Ø±Ù Ø§Ù„Ø¥Ø±Ø³Ø§Ù„â€¦';
  const free = ()=>{ bookBusy=false; $('bookBtn').disabled=false; };
  // Ù„Ø§ Ù†Ù†ØªØ¸Ø± Ø£ÙƒØ«Ø± Ù…Ù† 4 Ø«ÙˆØ§Ù†Ù Ù„Ù‚Ø§Ø¦Ù…Ø© Ø§Ù„Ù…ÙˆØ§Ø¹ÙŠØ¯ Ø§Ù„Ù…Ø­Ø¬ÙˆØ²Ø©
  await Promise.race([refreshExtra(), new Promise(r=>setTimeout(r,4000))]);
  const mins = +at.slice(0,2)*60 + +at.slice(3);
  const busy = taken.some(s=>s.d===+dev && Math.min(Math.abs(s.m-mins), 1440-Math.abs(s.m-mins)) < 60);
  if (busy){ $('bookStatus').textContent='Ø§Ù„Ø¬Ù‡Ø§Ø² Ù…Ø­Ø¬ÙˆØ² Ù‚Ø±Ø¨ Ù‡Ø°Ø§ Ø§Ù„ÙˆÙ‚ØªØŒ Ø§Ø®ØªØ± ÙˆÙ‚ØªØ§Ù‹ Ø£Ùˆ Ø¬Ù‡Ø§Ø²Ø§Ù‹ Ø¢Ø®Ø±'; free(); return; }
  try{
    const id = 'b'+Date.now()+'_'+Math.floor(Math.random()*9000+1000);
    // ÙƒØªØ§Ø¨Ø© ÙˆØ§Ø­Ø¯Ø©: Ø¥Ù…Ø§ ÙŠÙØ­ÙØ¸ Ø§Ù„Ù…ÙˆØ¹Ø¯ ÙˆØ§Ù„Ø·Ù„Ø¨ Ù…Ø¹Ø§Ù‹ Ø£Ùˆ Ù„Ø§ ÙŠÙØ­ÙØ¸ Ø´ÙŠØ¡
    const r = await fetch(`${FB_DB_URL}/.json?auth=${await ensureToken()}`, { method:'PATCH', signal: AbortSignal.timeout(20000), body: JSON.stringify({
      [`slots/${+dev}_${at.replace(':','')}`]: { '.sv':'timestamp' },
      [`slotu/${+dev}_${at.replace(':','')}`]: myPhone,
      [`lastbook/${myPhone}`]: { id, t: { '.sv':'timestamp' } },
      [`bookings/${id}`]: { ph: myPhone, name: myName, when: bookWhen, t: Date.now(), st:'wait' }
    }) });
    if (!r.ok) throw new Error(r.status);
    lastBookingId = id; localStorage.setItem('rz_last_booking', id);
    renderBookingStatus({ st:'wait', when: bookWhen });
    toast('ØªÙ… Ø¥Ø±Ø³Ø§Ù„ Ø·Ù„Ø¨ Ø§Ù„Ø­Ø¬Ø²');
  }catch(e){
    const until = await dbGet(`blocked/${myPhone}`).catch(()=>null);
    const me = await dbGet(`customers/${myPhone}`).catch(()=>null);
    $('bookStatus').textContent = until > Date.now() ? `Ø£Ù†Øª Ù…Ù…Ù†ÙˆØ¹ Ù…Ù† Ø§Ù„Ø­Ø¬Ø² Ù…Ø¤Ù‚ØªØ§Ù‹ØŒ Ø­Ø§ÙˆÙ„ Ø¨Ø¹Ø¯ ${Math.ceil((until-Date.now())/60000)} Ø¯Ù‚ÙŠÙ‚Ø©`
      : me && !me.active ? 'Ø­Ø³Ø§Ø¨Ùƒ ØºÙŠØ± Ù…ÙØ¹Ù‘Ù„ Ø¨Ø¹Ø¯ØŒ ÙØ¹Ù‘Ù„Ù‡ ÙÙŠ Ø§Ù„ØµØ§Ù„Ø© Ù„ØªØªÙ…ÙƒÙ† Ù…Ù† Ø§Ù„Ø­Ø¬Ø²'
      : e.message==='401' ? 'Ù„Ø§ ÙŠÙ…ÙƒÙ† Ø§Ù„Ø­Ø¬Ø² Ø§Ù„Ø¢Ù†: Ø§Ù†ØªØ¸Ø± 3 Ø¯Ù‚Ø§Ø¦Ù‚ Ø¨Ø¹Ø¯ Ø·Ù„Ø¨Ùƒ Ø§Ù„Ø³Ø§Ø¨Ù‚ØŒ Ø£Ùˆ Ø§Ø®ØªØ± Ù…ÙˆØ¹Ø¯Ø§Ù‹ Ø¢Ø®Ø±'
      : `ØªØ¹Ø°Ù‘Ø± Ø¥Ø±Ø³Ø§Ù„ Ø§Ù„Ø·Ù„Ø¨ (Ø±Ù…Ø² ${e.message})ØŒ Ø±Ø§Ø¬Ø¹ Ø§Ù„ØµØ§Ù„Ø©.`;
  }
  finally{ bookBusy=false; $('bookBtn').disabled=false; }
}
function renderBookingStatus(b){
  const w = b.when==='now'?'Ø§Ù„Ø¢Ù†':(b.when==='30m'?'Ø¨Ø¹Ø¯ 30 Ø¯Ù‚ÙŠÙ‚Ø©':(b.when==='1h'?'Ø¨Ø¹Ø¯ Ø³Ø§Ø¹Ø©':b.when.replace('#','Â· Ø¬Ù‡Ø§Ø² ')));
  const map = { wait:'â³ Ø¨Ø§Ù†ØªØ¸Ø§Ø± ØªØ£ÙƒÙŠØ¯ Ø§Ù„ØµØ§Ù„Ø©', ok:'âœ… ØªÙ… ØªØ£ÙƒÙŠØ¯ Ø­Ø¬Ø²ÙƒØŒ Ù†Ø­Ù† Ø¨Ø§Ù†ØªØ¸Ø§Ø±Ùƒ', no:'âŒ ØªØ¹Ø°Ù‘Ø± Ø§Ù„Ø­Ø¬Ø² Ø§Ù„Ø¢Ù†ØŒ Ø¬Ø±Ù‘Ø¨ Ù…ÙˆØ¹Ø¯Ø§Ù‹ Ø¢Ø®Ø±', in:'ðŸŽ® Ø£Ù‡Ù„Ø§Ù‹ Ø¨ÙƒØŒ Ø§Ø³ØªÙ…ØªØ¹', late:'âŒ› Ø§Ù†ØªÙ‡Ù‰ Ø§Ù„Ø­Ø¬Ø² Ù„ØªØ£Ø®Ø±Ùƒ Ø£ÙƒØ«Ø± Ù…Ù† Ø±Ø¨Ø¹ Ø³Ø§Ø¹Ø©', cx:'Ø£ÙÙ„ØºÙŠ Ø§Ù„Ø­Ø¬Ø²' };
  $('cancelBtn').style.display = (b.st==='wait' || b.st==='ok') ? '' : 'none';
  notifyStatus(b);
  $('bookStatus').textContent = `${map[b.st]||''} Â· ${w}`;
}
async function refreshBookingStatus(){
  if (!lastBookingId) return;
  try{
    const b = await dbGet(`bookings/${lastBookingId}`);
    if (b) renderBookingStatus(b); else { lastBookingId=null; localStorage.removeItem('rz_last_booking'); $('bookStatus').textContent=''; $('cancelBtn').style.display='none'; }
  }catch(e){ /* ØªØ¬Ø§Ù‡Ù„ */ }
}

/* ---------------- Ø§Ù„ØªØ«Ø¨ÙŠØª ÙƒØªØ·Ø¨ÙŠÙ‚ ---------------- */
let deferredPrompt=null;
const hideInstall = ()=>{ $('installCard').style.display='none'; };
if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) hideInstall();
localStorage.removeItem('rz_installed');
window.addEventListener('appinstalled', hideInstall);
window.addEventListener('beforeinstallprompt', (e)=>{
  e.preventDefault(); deferredPrompt=e;
  $('installCard').style.display='';
  $('installBtn').classList.remove('hidden');
  $('installHint').textContent='Ø§Ø¶ØºØ· Ø§Ù„Ø²Ø± Ø£Ø¯Ù†Ø§Ù‡ Ù„ØªØ«Ø¨ÙŠØª Ø§Ù„ØµÙØ­Ø© Ø¹Ù„Ù‰ Ù‡Ø§ØªÙÙƒ.';
});
$('installBtn').onclick = async ()=>{
  if (!deferredPrompt) return;
  deferredPrompt.prompt(); await deferredPrompt.userChoice; deferredPrompt=null;
  $('installBtn').classList.add('hidden');
};
if ('serviceWorker' in navigator){
  window.addEventListener('load', ()=>{ navigator.serviceWorker.register('sw.js').catch(()=>{}); });
}

/* ---------------- Ø¨Ø¯Ø¡ Ø§Ù„ØªØ´ØºÙŠÙ„ ---------------- */
(async function init(){
  refreshToken = localStorage.getItem(LS.ref);
  myPhone = localStorage.getItem(LS.phone);
  myName = localStorage.getItem(LS.name) || '';
  tokExp = parseInt(localStorage.getItem(LS.exp)||'0', 10);
  idToken = localStorage.getItem(LS.tok);
  if (refreshToken && myPhone){
    try{ await ensureToken(); await loadProfileAndHome(false); }
    catch(e){ clearSession(); go('login'); }
  } else go('login');

  // ØªØ­Ø¯ÙŠØ« Ø®ÙÙŠÙ ÙƒÙ„ 20 Ø«Ø§Ù†ÙŠØ© Ù„Ù†Ù‚Ø§Ø·ÙŠ ÙˆØ¬Ù„Ø³ØªÙŠ ÙˆØ§Ù„Ø£Ø¬Ù‡Ø²Ø© Ø§Ù„ÙØ§Ø±ØºØ© (Ø·Ø§Ù„Ù…Ø§ Ø§Ù„ØµÙØ­Ø© Ù…ÙØªÙˆØ­Ø© ÙˆÙ…Ø³Ø¬ÙŽÙ‘Ù„Ø© Ø§Ù„Ø¯Ø®ÙˆÙ„)
  /* ØªØ­Ø¯ÙŠØ« Ù„Ø­Ø¸ÙŠ: Ø¨Ø« Ù…Ø¨Ø§Ø´Ø± Ù…Ù† Firebase */
let streams = [], streamKey = '';
async function live(){
  if (!myPhone || !refreshToken){ streams.forEach(s=>s.close()); streams=[]; streamKey=''; return; }
  try{ await ensureToken(); }catch(e){ return; }
  const key = [myPhone, lastBookingId, idToken].join();
  if (key === streamKey) return;
  streamKey = key; streams.forEach(s=>s.close());
  const watch = (path, fn) => {
    const s = new EventSource(`${FB_DB_URL}/${path}.json?auth=${idToken}`);
    s.addEventListener('put', fn); s.addEventListener('patch', fn); return s;
  };
  streams = [watch(`customers/${myPhone}`, ()=>loadProfileAndHome(false)),
    watch(`sessions/${myPhone}`, refreshSession), watch('public', refreshFree)];
  const rq = localStorage.getItem('rz_req'); if (rq) streams.push(watch(`req/${rq}`, refreshReq));
}
// Ø§Ù„Ø¨Ø§Ù‚ÙŠ ÙŠÙØ­Ø¯ÙŽÙ‘Ø« Ø¯ÙˆØ±ÙŠØ§Ù‹ Ø­ØªÙ‰ Ù„Ø§ ØªÙ†Ø´ØºÙ„ ÙƒÙ„ Ø§Ù„Ø§ØªØµØ§Ù„Ø§Øª ÙˆÙŠØ¹Ù„Ù‚ Ø²Ø± Ø§Ù„Ø­Ø¬Ø²
setInterval(()=>{ if (myPhone && refreshToken && !document.hidden){ refreshBookingStatus(); refreshExtra(); refreshTour(); } }, 8000);
setInterval(live, 1000);
setInterval(()=>{ if (myPhone && refreshToken){ loadProfileAndHome(false); } }, 20000);
})();

