// 練習サイト共通の道具（通信は一切しない。状態はこの端末のブラウザの中だけに保存）
window.P = (() => {
  const K = (k) => 'practice:' + k;
  const get = (k, d) => { try { const v = localStorage.getItem(K(k)); return v == null ? d : JSON.parse(v); } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(K(k), JSON.stringify(v)); } catch (e) {} };
  const del = (k) => { try { localStorage.removeItem(K(k)); } catch (e) {} };
  const sget = (k) => { try { return sessionStorage.getItem(K(k)); } catch (e) { return null; } };
  const sset = (k, v) => { try { sessionStorage.setItem(K(k), String(v)); } catch (e) {} };
  const sdel = (k) => { try { sessionStorage.removeItem(K(k)); } catch (e) {} };

  const DEFAULT = { realWait: true, delaySec: 20, sorryRate: 30, busyRate: 20, needLogin: true, sold29: false, sold28: false, hideSold: false, blankStock: true, stockMode: 'C', slowRes: false, twoShows: false, soldShow1: true, seats4: true, renameSeats: false, soldSeats: [],
    question: false, longConfirm: true, itemAuth: false, noETicket: false,
    sorryWait: true, sorryKeepCart: false, startAt: 0,
    // 11/15版：開き直してもまたアクセス集中になる確率／サイトの「前のページに戻る」が古い画面に戻る／追加情報入力（同意のチェック）
    reopenSorryRate: 0, sorryNoCookie: false, addInfo: false,
    // 11/21版：公演の形。'basic'＝今までの練習公演（11/28・11/29）、'milk'＝M!LK 73512 と同じ（11/21 18:00・11/22 12:30／17:30、ファミリー席・着席指定席・立見、最大1枚）
    layout: 'basic', milkSold: '1',
    // 12/11版：先着予約確認の「必須 同意事項」のチェック欄（12/7 SDD と同じ）／公演ページの代わりに練習用の在庫パネルで申し込む（受付開始＋0.1秒）
    consent: true, panel: false,
    // 12/12版（午後）：追加情報入力の数（3＝11/21 M!LK型、6＝12/12 本番と同じ）
    addInfoN: 3 };
  const cfg = () => Object.assign({}, DEFAULT, get('cfg', {}));
  // 練習公演の Lコード（案内版の希望の設定と対応。99999＝今までの練習公演、99998＝M!LK型）
  const lcode = () => (cfg().layout === 'milk' || cfg().layout === 'real1212' ? '99998' : '99999');
  // 12/11版：パネルの練習のときは、アクセス集中・ご案内・選びなおすから戻る先もパネル
  const orderUrl = () => (cfg().panel ? 'panel.html' : 'order.html') + '?gLcode=' + lcode();
  const chance = (pct) => Math.random() * 100 < Number(pct || 0);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rand = (a, b) => a + Math.random() * (b - a);

  // 時間の記録（完了画面で一覧にする）
  const mark = (name) => {
    const m = get('marks', []);
    m.push({ name, t: Date.now() });
    set('marks', m);
  };
  const flowStart = () => {
    if (!get('flowStart', 0)) { set('flowStart', Date.now()); mark('発売中の公演ページを開いた'); }
  };

  // 本物と同じく、アクセス集中の画面は「直前の公演ページのURL」をクッキーに覚えて戻れるようにする
  const toSorry = () => {
    const url = location.origin + location.pathname.replace(/[^/]*$/, '') + orderUrl();
    // 設定「古い画面に戻る」がオンのときはクッキーを残さない（本物でもクッキーがないことがあり、そのときはブラウザの「戻る」と同じ動きになる）
    if (cfg().sorryNoCookie) document.cookie = 'ScheduleUrl=;path=/;max-age=0';
    else document.cookie = 'ScheduleUrl=' + encodeURIComponent(url) + ';path=/;max-age=600';
    mark('アクセス集中の画面');
    location.href = 'sorry.html';
  };

  // 12/18版：返事を待つ時間（本物の記録：12/12・12/13・12/18・11/28）。設定 realWait: false で待たない
  //   申し込みへ進む→次の画面 0.4〜4.6秒／ログイン→引取 1.4秒／次へ→確認 0.2〜1.0秒／確認→クレジット 0.3〜0.7秒／お申込を確定する→（本人認証）→完了 約20〜26秒
  const waitMs = (kind) => {
    if (cfg().realWait === false) return 0;
    if (kind === 'apply') { const r = Math.random(); return r < 0.15 ? rand(400, 1000) : r < 0.55 ? rand(1000, 2000) : r < 0.85 ? rand(2000, 3500) : rand(3500, 5000); }
    return { login: rand(1000, 1800), next: rand(200, 1000), credit: rand(300, 700), fix: rand(800, 1200) }[kind] || 0;
  };
  let navBusy = false;
  const navWait = (kind, url) => { if (navBusy) return; navBusy = true; setTimeout(() => { location.href = url; }, waitMs(kind)); };
  window.addEventListener('pageshow', (e) => { if (e.persisted) navBusy = false; });

  // 申し込みへ進む（公演ページと、カートからの両方で使う）
  const submit = () => {
    const c = cfg();
    mark('「申し込みへ進む」');
    // 本物（11/7 MONKEY MAJIK）は「申し込みへ進む」から4〜10秒ほど待たされてからアクセス集中の画面になった
    if (chance(c.sorryRate)) { if (c.sorryWait) setTimeout(toSorry, rand(4000, 10000)); else toSorry(); return; }
    const cart = get('cart', null);
    if (cart && cart.sold) { mark(`在庫なし（${cart.disp}）→ ご案内ページ`); navWait('apply', 'notice.html'); return; }
    if (c.needLogin && !sget('loggedIn')) { navWait('apply', 'login.html'); return; }
    afterLogin('apply');
  };
  // ログインのあと：アイテム認証（設定がオンなら）→ 引取／支払
  const afterLogin = (kind) => {
    const c = cfg();
    navWait(kind || 'login', c.itemAuth ? 'itemauth.html' : 'payment.html');
  };

  // 12/12版（午後）：練習用パネルの保存（pStock＝保存した回、pWish＝希望、pRej＝✖ など）も消す
  const reset = () => { ['cart', 'marks', 'flowStart', 'payment', 'fromSorry', 'take', 'stale', 'panelCur', 'panelWish',
    'pStock', 'pWish', 'pRej', 'pLastSeat', 'pLastOut', 'pLastSend', 'pLastNav', 'pFrom', 'pNoticeDone', 'pSentOnce'].forEach(del); sdel('loggedIn'); sdel('authDone'); };

  const openModal = (id) => document.getElementById(id)?.setAttribute('aria-hidden', 'false');
  const closeModal = (id) => document.getElementById(id)?.setAttribute('aria-hidden', 'true');

  // 個人情報を残さないため、ページを離れるとき・「戻る」で表示し直したときに入力欄を空にする
  const wipe = () => document.querySelectorAll('input[type=text], input[type=email], input[type=password], input[inputmode=numeric]').forEach((i) => { i.value = ''; });
  window.addEventListener('pagehide', wipe);
  window.addEventListener('pageshow', (e) => { if (e.persisted) wipe(); });

  return { get, set, del, sget, sset, sdel, cfg, lcode, orderUrl, chance, sleep, rand, mark, flowStart, toSorry, submit, afterLogin, navWait, waitMs, reset, openModal, closeModal };
})();
