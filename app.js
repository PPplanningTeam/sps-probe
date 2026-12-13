// S01 probe page logic (throwaway).
(function () {
  'use strict';
  const CFG = window.CFG;
  const ITEMS = [
    ['1', 'รหัสยืนยัน 6 หลักถึงอีเมล @pp.ac.th · ตั้งรหัสผ่านเอง · Sheet ไม่มีรหัสจริง · รหัสยืนยันผิดเกิน/ใช้ซ้ำ/หมดอายุใช้ไม่ได้'],
    ['2', 'ชื่อผู้ใช้ + รหัสผ่าน → session token (HMAC) → คำสั่งถัดไปใช้ token · ชื่อนอกรายชื่อถูกปฏิเสธ · ผิด 5 ครั้งถูกล็อก'],
    ['3', 'web app แบบ Anyone เรียกได้จากเบราว์เซอร์ที่ไม่ได้ล็อกอิน Google'],
    ['4', 'token หมดอายุ/ถูกแก้ = ปฏิเสธ · หมดกลางการกรอกแล้วร่างยังอยู่'],
    ['5', 'Spreadsheet 10 ค่า เขียนแล้วอ่านกลับเป๊ะ'],
    ['6', 'ยิงพร้อมกัน 30 คำสั่ง (มัธยฐาน ≤ 3 วิ · สูงสุด ≤ 15 วิ · ล้ม 0)'],
    ['7', 'ไฟล์ 9 MB sha256 ตรง · สิทธิ์ผู้ดูที่โฟลเดอร์ ไม่มีอีเมล · ลบไม่ได้ · ถอนได้ · จับเวลา 50 โฟลเดอร์'],
    ['8', 'pp_planning เห็นไดเรกทอรีโดเมน pp.ac.th (นับจำนวน)'],
    ['9', 'โควตาอีเมลคงเหลือต่อวัน'],
    ['10', 'clasp deploy ด้วยคำสั่งเดียว'],
    ['11', 'หน้าพิมพ์ A4 TH Sarabun New ใน Chrome และ Edge']
  ];
  const $ = (id) => document.getElementById(id);
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { log('บันทึกในเครื่องไม่ได้: ' + e.message); } }
  };
  const ss = {
    get(k) { try { return sessionStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v === null ? sessionStorage.removeItem(k) : sessionStorage.setItem(k, v); } catch (e) { log('sessionStorage ใช้ไม่ได้'); } }
  };
  let R = store.get('sps.results', {});
  let S = { token: ss.get('sps.token'), user: JSON.parse(ss.get('sps.user') || 'null') };
  let timer = null;

  let lastBtn = null;
  function log(msg) {
    const line = new Date().toLocaleTimeString('th-TH') + '  ' + msg;
    const el = $('log'); el.textContent = line + '\n' + el.textContent;
    // feedback where the teacher is looking: under the section of the last button, plus a toast
    const sec = lastBtn && lastBtn.closest('section');
    if (sec) {
      let fb = sec.querySelector(':scope > .fb');
      if (!fb) { fb = document.createElement('div'); fb.className = 'fb'; sec.appendChild(fb); }
      fb.textContent = line + (fb.textContent ? '\n' + fb.textContent.split('\n').slice(0, 3).join('\n') : '');
    }
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(log._t); log._t = setTimeout(() => t.classList.remove('show'), 6000);
  }
  function setResult(id, status, note) {
    R[id] = { status: status, note: note, ts: new Date().toISOString() };
    store.set('sps.results', R);
    render();
    if (S.token) call('record', { item: id, pass: status === 'PASS', detail: { status: status, note: note } });
  }
  function render() {
    const tb = document.querySelector('#results tbody');
    tb.innerHTML = '';
    ITEMS.forEach(([id, label]) => {
      const r = R[id] || { status: 'WAIT', note: '' };
      const tr = document.createElement('tr');
      const st = { PASS: 'ผ่าน', FAIL: 'ไม่ผ่าน', WAIT: 'รอทดสอบ' }[r.status] || r.status;
      tr.innerHTML = '<td class="n"></td><td></td><td class="st"><span class="pill ' + r.status + '"></span></td><td></td>';
      tr.children[0].textContent = id;
      tr.children[1].textContent = label;
      tr.children[2].firstChild.textContent = st;
      tr.children[3].textContent = r.note || '';
      tb.appendChild(tr);
    });
    $('hello').textContent = S.user ? 'สวัสดี ' + S.user.name : 'ยังไม่ได้ล็อกอิน';
  }

  async function call(action, body) {
    const t = performance.now();
    let data;
    try {
      const res = await fetch(CFG.EXEC_URL, {
        method: 'POST', redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(Object.assign({ action: action, token: S.token }, body || {}))
      });
      const text = await res.text();
      try { data = JSON.parse(text); } catch (e) { data = { ok: false, code: 'NOT_JSON', http: res.status, finalUrl: res.url.slice(0, 80), snippet: text.slice(0, 120) }; }
    } catch (e) {
      data = { ok: false, code: 'NETWORK', message: String(e.message || e) };
    }
    data._clientMs = Math.round(performance.now() - t);
    return data;
  }

  // ---- item 2: login ----
  function draftKey() { return S.user ? 'sps.draft:' + S.user.email + ':71-001' : null; }
  const MSG = { BAD_LOGIN: 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง', LOCKED: 'บัญชีถูกล็อกชั่วคราว', CODE_WRONG: 'รหัสยืนยันไม่ถูกต้อง',
    CODE_EXPIRED: 'รหัสยืนยันหมดอายุ', CODE_USED: 'รหัสยืนยันนี้ใช้ไปแล้ว', CODE_TOO_MANY_TRIES: 'ใส่รหัสยืนยันผิดเกินกำหนด ต้องขอใหม่',
    PASSWORD_TOO_SHORT: 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัว' };
  const say = (r) => MSG[r.code] || r.code || '';
  const sub = (k, status, note) => { R[k] = { status: status, note: note }; store.set('sps.results', R); };
  const pass = (k) => R[k] && R[k].status === 'PASS';

  async function doLogin(username, password, quiet) {
    const ttlSec = $('shortTtl').checked ? 60 : undefined;
    const r = await call('login', { username: username, password: password, ttlSec: ttlSec });
    if (!r.ok) {
      if (!quiet) { $('hello').textContent = say(r) + (r.retryAfterSec ? ' (อีก ' + r.retryAfterSec + ' วินาที)' : ''); log('ล็อกอินไม่ผ่าน: ' + r.code); }
      return r;
    }
    S = { token: r.token, user: { name: r.name, email: r.email, username: r.username, exp: r.exp } };
    ss.set('sps.token', r.token); ss.set('sps.user', JSON.stringify(S.user));
    log('ล็อกอินสำเร็จ อายุ token ' + r.ttlSec + ' วินาที · hash ' + r.hashMs + ' ms (' + r.iter + ' รอบ) · รวม ' + r._clientMs + ' ms');
    const w = await call('whoami');
    sub('2ok', w.ok ? 'PASS' : 'FAIL', w.ok ? 'ล็อกอิน ' + (r._clientMs / 1000).toFixed(1) + ' วิ (hash ' + r.hashMs + ' ms) · คำสั่งถัดไปด้วย token ' + (w._clientMs / 1000).toFixed(1) + ' วิ' : 'whoami: ' + w.code);
    sum2();
    const p3 = R['3pre'];
    if (p3 && p3.status === 'PASS') setResult('3', 'PASS', p3.note + ' · ล็อกอินในหน้าต่างเดียวกันสำเร็จ');
    restoreDraft();
    startCountdown();
    render();
    return r;
  }
  $('btnLogin').onclick = () => doLogin($('u2').value, $('pw').value);
  $('btnUnknown').onclick = async () => {
    const r = await call('login', { username: 'no-such-user-' + Date.now().toString(36), password: 'whatever-123' });
    sub('2unknown', r.code === 'BAD_LOGIN' ? 'PASS' : 'FAIL', 'ชื่อนอกรายชื่อ → ' + (say(r) || 'เข้าได้!'));
    log('ชื่อนอกรายชื่อ → ' + r.code); sum2();
  };
  $('btnLockout').onclick = async () => {
    const u = $('u2').value, good = $('pw').value;
    if (!u || !good) { log('ใส่ชื่อผู้ใช้และรหัสผ่านที่ถูกต้องในข้อ 2 ก่อน'); return; }
    const codes = [];
    for (let i = 1; i <= 5; i++) codes.push((await call('login', { username: u, password: 'wrong-' + i + '-' + Date.now() })).code);
    const right = await call('login', { username: u, password: good });
    log('ผิด 5 ครั้ง: ' + codes.join(', ') + ' · ใส่ถูกทันที → ' + right.code);
    const locked = codes[4] === 'LOCKED' && right.code === 'LOCKED';
    if (!locked) { sub('2lock', 'FAIL', 'ไม่ถูกล็อก: ' + codes.join(',') + ' / ' + right.code); sum2(); return; }
    const wait = (right.retryAfterSec || 120) + 3;
    log('ถูกล็อกแล้ว รอ ' + wait + ' วินาทีแล้วลองใหม่อัตโนมัติ…');
    setTimeout(async () => {
      const after = await doLogin(u, good, true);
      sub('2lock', after.ok ? 'PASS' : 'FAIL', 'ผิด 5 ครั้ง → ล็อก (ใส่ถูกก็เข้าไม่ได้) · พ้น ' + wait + ' วิ → ' + (after.ok ? 'เข้าได้' : after.code) + ' (ระบบจริงล็อก 15 นาที)');
      sum2();
    }, wait * 1000);
  };
  function sum2() {
    const all = pass('2ok') && pass('2unknown') && pass('2lock');
    setResult('2', all ? 'PASS' : 'WAIT', ['2ok', '2unknown', '2lock'].map((k) => (R[k] ? R[k].note : '…')).join(' · '));
  }

  // ---- item 1: first use by email code ----
  let codeClickedAt = 0;
  $('btnCode').onclick = async () => {
    const r = await call('requestCode', { username: $('u1').value });
    codeClickedAt = Date.now();
    $('codeInfo').textContent = r.message ? r.message + ' · ส่งเมื่อ ' + new Date().toLocaleTimeString('th-TH') : r.code;
    log('ขอรหัสยืนยัน → ' + (r.message || r.code) + (r.sendMs ? ' (ส่ง ' + r.sendMs + ' ms)' : ''));
  };
  $('btnGotMail').onclick = () => {
    if (!codeClickedAt) { log('กดขอรหัสก่อน'); return; }
    const sec = Math.round((Date.now() - codeClickedAt) / 1000);
    sub('1mail', sec <= 300 ? 'PASS' : 'FAIL', 'อีเมลถึงกล่องใน ≤ ' + sec + ' วิ');
    log('อีเมลถึงใน ' + sec + ' วินาที (นับถึงตอนกดปุ่ม)'); sum1();
  };
  let lastCode = '', lastPw = '';
  $('btnSetPw').onclick = async () => {
    lastCode = $('code').value.trim(); lastPw = $('newPw').value;
    const r = await call('setPassword', { username: $('u1').value, code: lastCode, newPassword: lastPw });
    if (!r.ok) { log('ตั้งรหัสผ่านไม่ได้: ' + say(r)); return; }
    log('ตั้งรหัสผ่านแล้ว (' + r.iter + ' รอบ hash ' + r.hashMs + ' ms)');
    $('u2').value = $('u1').value; $('pw').value = lastPw;
    const login = await doLogin($('u1').value, lastPw);
    if (!login.ok) { sub('1set', 'FAIL', 'ตั้งได้แต่ล็อกอินไม่ได้: ' + login.code); sum1(); return; }
    const scan = await call('scanFor', { needle: lastPw });
    sub('1set', scan.ok && scan.hits === 0 ? 'PASS' : 'FAIL', 'ตั้งรหัสเองได้ (hash ' + r.iter + ' รอบ ' + r.hashMs + ' ms) · ค้นรหัสจริงใน Sheet ' + scan.cells + ' ช่อง เจอ ' + scan.hits);
    sum1();
  };
  $('btnCodeReuse').onclick = async () => {
    if (!lastCode) { log('ตั้งรหัสผ่านด้วยรหัสยืนยันก่อน'); return; }
    const r = await call('setPassword', { username: $('u1').value, code: lastCode, newPassword: 'another-pass-123' });
    sub('1reuse', !r.ok ? 'PASS' : 'FAIL', 'ใช้รหัสยืนยันซ้ำ → ' + (r.ok ? 'ใช้ได้!' : say(r)));
    log('ใช้รหัสซ้ำ → ' + (r.code || 'ตั้งได้!')); sum1();
  };
  $('btnCodeWrong').onclick = async () => {
    const real = $('code').value.trim();
    if (!real || real === lastCode) { log('ขั้นตอน: กด "ขอรหัสยืนยัน" ใหม่ → ใส่รหัสจริงจากอีเมลในช่อง → กดปุ่มนี้'); return; }
    const codes = [];
    for (let i = 0; i < 5; i++) codes.push((await call('setPassword', { username: $('u1').value, code: String((Number(real) + 1 + i) % 1000000).padStart(6, '0'), newPassword: 'another-pass-123' })).code);
    const r = await call('setPassword', { username: $('u1').value, code: real, newPassword: 'another-pass-123' });
    sub('1wrong', !r.ok && r.code === 'CODE_TOO_MANY_TRIES' ? 'PASS' : 'FAIL', 'ผิด 5 ครั้งแล้วใส่รหัสจริง → ' + (r.ok ? 'ใช้ได้!' : say(r)));
    log('ผิด 5: ' + codes.join(',') + ' → รหัสจริง ' + (r.code || 'ใช้ได้!')); sum1();
  };
  let expireAt = 0;
  $('btnCodeExpire').onclick = async () => {
    if (!expireAt) {
      const r = await call('requestCode', { username: $('u1').value, ttlSec: 30 });
      expireAt = Date.now() + 33000;
      log('ส่งรหัสอายุ 30 วินาทีแล้ว (' + (r.message || r.code) + ') → ใส่รหัสจากอีเมลในช่อง แล้วกดปุ่มนี้อีกครั้ง ระบบจะรอให้หมดอายุก่อนส่ง');
      return;
    }
    const real = $('code').value.trim();
    const wait = Math.max(0, expireAt - Date.now());
    log('รอ ' + Math.ceil(wait / 1000) + ' วินาทีให้รหัสหมดอายุ…');
    setTimeout(async () => {
      const r = await call('setPassword', { username: $('u1').value, code: real, newPassword: 'another-pass-123' });
      sub('1expire', !r.ok && r.code === 'CODE_EXPIRED' ? 'PASS' : 'FAIL', 'รหัสหมดอายุแล้วใส่ → ' + (r.ok ? 'ใช้ได้!' : say(r)));
      expireAt = 0; log('รหัสหมดอายุ → ' + (r.code || 'ใช้ได้!')); sum1();
    }, wait);
  };
  $('btnBench').onclick = async () => {
    const r = await call('hashBench');
    sub('1bench', r.ok ? 'PASS' : 'FAIL', r.ok ? 'hash 1,000/5,000/20,000 รอบ = ' + r.ms[1000] + '/' + r.ms[5000] + '/' + r.ms[20000] + ' ms' : r.code);
    log('วัด hash: ' + JSON.stringify(r.ms || r.code)); sum1();
  };
  function sum1() {
    const keys = ['1mail', '1set', '1reuse', '1wrong', '1expire', '1bench'];
    setResult('1', keys.every(pass) ? 'PASS' : 'WAIT', keys.map((k) => (R[k] ? R[k].note : '…')).join(' · '));
  }
  function startCountdown() {
    clearInterval(timer);
    if (!S.user || !S.user.exp) return;
    timer = setInterval(() => {
      const left = S.user.exp - Math.floor(Date.now() / 1000);
      $('countdown').textContent = left > 0 ? 'session token เหลือ ' + left + ' วินาที' : 'session token หมดอายุแล้ว (ลองกด "บันทึก")';
      if (left <= 0) clearInterval(timer);
    }, 1000);
  }

  // ---- item 4: draft autosave ----
  function restoreDraft() {
    const k = draftKey();
    if (!k) return;
    const saved = store.get(k, null);
    const pending = store.get('sps.pendingExpiry', null);
    if (saved !== null) $('draft').value = saved;
    if (pending && S.user && pending.email === S.user.email) {
      const same = $('draft').value === pending.text && pending.text.length > 0;
      setResult('4', same && R['4t'] && R['4t'].status === 'PASS' ? 'PASS' : 'FAIL',
        'หมดอายุแล้วถูกปฏิเสธ (' + pending.code + ') · ล็อกอินใหม่ ร่าง ' + pending.text.length + ' ตัวอักษร ' + (same ? 'อยู่ครบ' : 'ไม่ครบ') + ' · token ถูกแก้ = ' + (R['4t'] ? R['4t'].note : 'ยังไม่ได้ทดสอบ'));
      store.set('sps.pendingExpiry', null);
    }
  }
  $('draft').addEventListener('input', () => { const k = draftKey(); if (k) store.set(k, $('draft').value); });
  $('btnDraftSave').onclick = async () => {
    const r = await call('draftSave', { text: $('draft').value });
    if (r.ok) { log('บันทึกได้ (token ยังไม่หมดอายุ)'); return; }
    log('หลังบ้านปฏิเสธ: ' + r.code + ' → ล็อกอินใหม่ได้เลย ข้อความยังอยู่');
    if (r.code === 'SESSION_EXPIRED' && S.user) store.set('sps.pendingExpiry', { email: S.user.email, text: $('draft').value, code: r.code });
    S = { token: null, user: S.user }; ss.set('sps.token', null);
    $('hello').textContent = 'หมดเวลา กรุณาล็อกอินใหม่ (ข้อความที่พิมพ์ยังอยู่)';
  };
  $('btnTamper').onclick = async () => {
    if (!S.token) { log('ต้องล็อกอินก่อน'); return; }
    const parts = S.token.split('.');
    const c = parts[0].slice(-1) === 'A' ? 'B' : 'A';
    const bad = parts[0].slice(0, -1) + c + '.' + parts[1];
    const r = await fetchWith(bad, 'whoami');
    const pass = !r.ok && r.code === 'BAD_SIGNATURE';
    R['4t'] = { status: pass ? 'PASS' : 'FAIL', note: pass ? 'ปฏิเสธ (BAD_SIGNATURE)' : 'ไม่ถูกปฏิเสธ!' };
    store.set('sps.results', R);
    log('token ถูกแก้ → ' + (r.code || 'ผ่าน?!'));
  };
  async function fetchWith(token, action) { const keep = S.token; S.token = token; const r = await call(action); S.token = keep; return r; }
  $('btnWhoami').onclick = async () => { const r = await call('whoami'); log('whoami → ' + (r.ok ? r.name : r.code) + ' (' + r._clientMs + ' ms)'); };
  $('btnLogout').onclick = () => { S = { token: null, user: null }; ss.set('sps.token', null); ss.set('sps.user', null); render(); log('ออกจากระบบแล้ว'); };

  // ---- item 3: anonymous call ----
  $('btnAnon').onclick = async () => {
    const keep = S.token; S.token = null;
    const a = await call('ping');
    const b = await call('whoami');
    S.token = keep;
    const json = a.ok === true && b.code === 'NO_TOKEN';
    const note = 'ping ' + (a.ok ? 'JSON ok' : a.code) + ' ' + a._clientMs + ' ms · ไม่มี token → ' + (b.code || '?') + (b.finalUrl ? ' (ไปที่ ' + b.finalUrl + ')' : '') + ' · หน้าต่างไม่ระบุตัวตน: ' + ($('incog').checked ? 'ใช่' : 'ไม่ได้ติ๊ก');
    R['3pre'] = { status: json && $('incog').checked ? 'PASS' : 'FAIL', note: note };
    store.set('sps.results', R);
    setResult('3', json && $('incog').checked ? 'WAIT' : 'FAIL', note + (json ? ' · ต่อไป: ล็อกอินในหน้าต่างนี้' : ''));
    log('ข้อ 3: ' + note);
  };

  // ---- item 5 ----
  $('btnSheet').onclick = async () => {
    log('ข้อ 5: กำลังเขียน/อ่าน 10 ค่า 3 วิธี…');
    const r = await call('sheet');
    if (!r.ok) { setResult('5', 'FAIL', r.code + ' ' + (r.message || '')); return; }
    const parts = r.report.map((m) => m.method + ' ' + m.exact + '/' + m.of);
    const best = r.report.reduce((a, b) => (b.exact > a.exact ? b : a));
    r.report.forEach((m) => m.misses.forEach((x) => log('  วิธี ' + m.method + ' ค่าที่ ' + x.i + ' ได้ ' + x.gotType + ' "' + x.got + '"' + (x.formula ? ' สูตร ' + x.formula : ''))));
    setResult('5', best.exact === best.of ? 'PASS' : 'FAIL', parts.join(' · ') + ' (A = setValues ลงเซลล์ @ · B = เติม \' หน้าค่าที่ขึ้นต้น = · C = Sheets API RAW) · ' + r._clientMs + ' ms');
  };

  // ---- item 6 ----
  $('btnSeed').onclick = async () => { const r = await call('seedMock'); log('ตารางจำลอง: ' + (r.ok ? r.rows + ' แถว' : r.code)); };
  $('btnLoad').onclick = () => runLoad('sheet');
  $('btnLoadRow').onclick = () => runLoad('row');
  $('btnLoadSpread').onclick = () => runLoad('row', 500);
  async function runLoad(mode, gapMs) {
    const key = mode + (gapMs ? '.spread' : '');
    const runId = 'run' + Date.now();
    log('ข้อ 6 (' + key + '): ยิง 30 คำสั่ง ' + (gapMs ? 'ทยอยทุก ' + gapMs + ' ms' : 'พร้อมกัน') + ' ' + runId + '…');
    const t0 = performance.now();
    const rs = await Promise.all(Array.from({ length: 30 }, (_, i) => new Promise((ok) => setTimeout(ok, (gapMs || 0) * i)).then(() => { const t = performance.now(); return call('load', { runId: runId, reqId: i, mode: mode }).then((r) => { r._clientMs = Math.round(performance.now() - t); return r; }); })));
    const wall = Math.round(performance.now() - t0);
    const ms = rs.map((r) => r._clientMs).sort((a, b) => a - b);
    const med = (ms[14] + ms[15]) / 2;
    const fails = rs.filter((r) => !r.ok);
    const lockMax = Math.max.apply(null, rs.filter((r) => r.ok).map((r) => r.lockWaitMs).concat([0]));
    const inLock = rs.filter((r) => r.ok).map((r) => r.inLockMs).sort((a, b) => a - b);
    const chk = await call('loadCheck', { runId: runId });
    const consistent = chk.ok && chk.auditRows === 30 && chk.distinctReq === 30 && chk.dupReq === 0 && chk.mockRowsTouched === 30;
    const pass = fails.length === 0 && med <= 3000 && ms[29] <= 15000 && consistent;
    const note = 'มัธยฐาน ' + (med / 1000).toFixed(2) + ' วิ · สูงสุด ' + (ms[29] / 1000).toFixed(2) + ' วิ · ต่ำสุด ' + (ms[0] / 1000).toFixed(2) + ' วิ · ล้ม ' + fails.length +
      ' · รวมทั้งชุด ' + (wall / 1000).toFixed(1) + ' วิ · รอล็อกนานสุด ' + (lockMax / 1000).toFixed(2) + ' วิ · ในล็อกมัธยฐาน ' + (inLock.length ? (inLock[Math.floor(inLock.length / 2)] / 1000).toFixed(2) : '-') +
      ' วิ · audit_log ' + chk.auditRows + '/30 ซ้ำ ' + chk.dupReq + ' · แถวจำลองที่ถูกเขียน ' + chk.mockRowsTouched + '/30';
    fails.slice(0, 5).forEach((f) => log('  ล้ม: ' + f.code + ' ' + (f.message || f.snippet || '')));
    log('ข้อ 6 (' + key + '): ' + note);
    R['6.' + key] = { status: pass ? 'PASS' : 'FAIL', note: note }; store.set('sps.results', R);
    const a = R['6.sheet'], b = R['6.row'], c = R['6.row.spread'];
    setResult('6', [a, b].some((x) => x && x.status === 'PASS') ? 'PASS' : 'FAIL',
      'พร้อมกัน·ทั้งตาราง: ' + (a ? a.note : '…') + ' ‖ พร้อมกัน·แถวเดียว: ' + (b ? b.note : '…') + ' ‖ กระจาย 15 วิ·แถวเดียว: ' + (c ? c.note : '…'));
  }

  // ---- item 7 ----
  async function sha256Hex(buf) { const h = await crypto.subtle.digest('SHA-256', buf); return Array.from(new Uint8Array(h)).map((b) => b.toString(16).padStart(2, '0')).join(''); }
  function b64(buf) { return new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(new Blob([buf])); }); }
  $('btnUpload').onclick = async () => {
    let buf, name, mime;
    const f = $('pick').files[0];
    if (f) { buf = await f.arrayBuffer(); name = f.name; mime = f.type || 'application/octet-stream'; }
    else {
      const u = new Uint8Array(9 * 1024 * 1024);
      for (let i = 0; i < u.length; i += 65536) crypto.getRandomValues(u.subarray(i, i + 65536));
      buf = u.buffer; name = 'probe-9MB.bin'; mime = 'application/octet-stream';
    }
    const hex = await sha256Hex(buf);
    log('ข้อ 7: อัป ' + name + ' ' + (buf.byteLength / 1048576).toFixed(2) + ' MB…');
    const r = await call('upload', { name: name, mime: mime, b64: await b64(buf), sha256: hex });
    if (!r.ok) { setResult('7u', 'FAIL', r.code + ' ' + (r.message || r.snippet || '')); log('อัปไม่สำเร็จ: ' + r.code + ' ' + (r.message || r.snippet || '')); return; }
    R['7u'] = { status: r.match ? 'PASS' : 'FAIL', note: (r.bytes / 1048576).toFixed(2) + ' MB sha256 ' + (r.match ? 'ตรง' : 'ไม่ตรง') + ' ' + (r._clientMs / 1000).toFixed(1) + ' วิ' };
    store.set('sps.results', R);
    $('links').innerHTML = '';
    [['ไฟล์ที่อัป', r.url], ['โฟลเดอร์กิจกรรม', r.folders.act], ['โฟลเดอร์ปี (ให้สิทธิ์ที่นี่)', r.folders.year]].forEach(([t, u]) => {
      const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.textContent = t; $('links').appendChild(a); $('links').appendChild(document.createTextNode('  ·  '));
    });
    log('อัปเสร็จ: ' + R['7u'].note);
    sum7();
  };
  $('btnGrant').onclick = async () => { const r = await call('shareGrant', { email: $('viewer').value }); log('ให้สิทธิ์ผู้ดูที่โฟลเดอร์ปี → ' + (r.ok ? 'สำเร็จ ' + r.ms + ' ms (ไม่ส่งอีเมล)' : r.code + ' ' + (r.message || ''))); };
  $('btnRevoke').onclick = async () => { const r = await call('shareRevoke', { email: $('viewer').value }); log('ถอนสิทธิ์ → ' + (r.ok ? 'ถอน ' + r.removed + ' รายการ ' + r.ms + ' ms' : r.code + ' ' + (r.message || ''))); };
  $('btnBulk').onclick = async () => {
    log('ข้อ 7: จับเวลาให้/ถอนสิทธิ์ 50 โฟลเดอร์…');
    const r = await call('shareBulk', { email: $('viewer').value, n: 50 });
    if (!r.ok) { log('ไม่สำเร็จ: ' + r.code + ' ' + (r.message || '')); return; }
    R['7b'] = { status: r.removed === r.n ? 'PASS' : 'FAIL', note: 'ให้ 50 โฟลเดอร์ ' + (r.grantMs / 1000).toFixed(1) + ' วิ (' + r.grantPerFolderMs + ' ms/โฟลเดอร์) · ถอน ' + (r.revokeMs / 1000).toFixed(1) + ' วิ (' + r.revokePerFolderMs + ' ms/โฟลเดอร์)' };
    store.set('sps.results', R);
    log(R['7b'].note); sum7();
  };
  document.querySelectorAll('.m7').forEach((cb) => { cb.checked = !!(R['7m'] && R['7m'][cb.dataset.k]); cb.onchange = () => { R['7m'] = R['7m'] || {}; R['7m'][cb.dataset.k] = cb.checked; store.set('sps.results', R); sum7(); }; });
  function sum7() {
    const m = R['7m'] || {};
    const manual = ['noMail', 'canOpen', 'cannotDelete', 'closedAfterRevoke'].every((k) => m[k]);
    const u = R['7u'], b = R['7b'];
    const all = u && u.status === 'PASS' && b && b.status === 'PASS' && manual;
    setResult('7', all ? 'PASS' : 'WAIT', [(u && u.note) || 'ยังไม่อัป', (b && b.note) || 'ยังไม่จับเวลา 50 โฟลเดอร์', 'ตรวจด้วยตา ' + ['noMail', 'canOpen', 'cannotDelete', 'closedAfterRevoke'].filter((k) => m[k]).length + '/4'].join(' · '));
  }

  // ---- items 8, 9 ----
  $('btnDir').onclick = async () => {
    const r = await call('directory');
    if (!r.ok) { setResult('8', 'FAIL', r.code); return; }
    setResult('8', r.visible ? 'PASS' : 'FAIL', r.visible ? 'เห็น ' + r.count + ' บัญชี (ไม่บันทึกรายชื่อ)' : 'มองไม่เห็น: ' + (r.error || '0 บัญชี') + ' → ใช้รายชื่อ ppksar อย่างเดียว (ไม่ต้อง CHG)');
  };
  $('btnMail').onclick = async () => { const r = await call('mailQuota'); setResult('9', r.ok && r.remaining > 0 ? 'PASS' : 'FAIL', r.ok ? 'เหลือ ' + r.remaining + ' ฉบับ/วัน' : r.code); };

  // ---- teacher confirmations: 1, 11 ----
  document.querySelectorAll('[data-confirm]').forEach((b) => {
    b.onclick = () => {
      const k = b.dataset.confirm;
      R[k] = { status: 'PASS', note: k === '11c' ? 'Chrome' : 'Edge' }; store.set('sps.results', R);
      const c = R['11c'], e = R['11e'];
      setResult('11', c && e ? 'PASS' : 'WAIT', 'ครูยืนยันพิมพ์ตรง: ' + [c ? 'Chrome' : null, e ? 'Edge' : null].filter(Boolean).join(' + ') + ((R['11m'] || {}).note ? ' · ' + R['11m'].note : ''));
    };
  });

  $('btnExport').onclick = async () => {
    const out = {}; ITEMS.forEach(([id]) => { out[id] = R[id] || { status: 'WAIT' }; });
    const text = JSON.stringify(out, null, 1);
    try { await navigator.clipboard.writeText(text); log('คัดลอกผลแล้ว'); } catch (e) { log(text); }
  };
  $('btnReset').onclick = () => { R = {}; store.set('sps.results', R); render(); };

  // item 10 is filled by the build session
  if (CFG.CLASP && CFG.CLASP.done) { R['10'] = { status: 'PASS', note: CFG.CLASP.note }; }

  // busy state on every button: the teacher sees the click landed and when it finished
  document.querySelectorAll('button').forEach((b) => {
    const f = b.onclick;
    if (!f) return;
    b.onclick = async (e) => {
      if (b.disabled) return;
      lastBtn = b;
      const label = b.textContent;
      b.disabled = true; b.classList.add('busy'); b.textContent = '⏳ ' + label;
      log('กด "' + label + '" — กำลังทำงาน…');
      try { await f.call(b, e); } catch (err) { log('ผิดพลาด: ' + (err && err.message || err)); }
      finally { b.disabled = false; b.classList.remove('busy'); b.textContent = label; b.classList.add('done'); setTimeout(() => b.classList.remove('done'), 1500); }
    };
  });
  render();
  restoreDraft();
  startCountdown();
})();
