// 練習用の在庫パネルの共通部品（12/12版）。panel.html（公演ページ＋パネル）・sorry.html・notice.html で使う。
// 本物の在庫パネル（l-tike-inv-panel v1.2.12）と同じ動き：
//   ・在庫は公演ページで回のタブを押すと保存される（保存した回だけパネルに出る）
//   ・座種を押した順に ①②③（もう一度押すと外れる）
//   ・予約枚数終了になった座種は希望から外れ、残りが繰り上がる（✖ と時刻は残る）
//   ・受付開始と同時に押せる。前の送信から2秒あける。押したら「送信中」の幕
//   ・アクセス集中／予約枚数終了の画面では幕 →「◀ 公演ページを開き直す／へ戻る」→ 戻ったらパネルが自動で開き、今の①の回までスクロール
// 通信は一切しない。状態はこの端末のブラウザの中（localStorage の practice:〜）だけ。
window.PS = (() => {
  const VER = '1.2.12';
  const GO_DELAY = 0;       // 受付開始と同時（本物 v1.2.15 と同じ。本物は時計の誤差の分だけ少し遅い）
  const GAP_MS = 2000;      // 前の送信からあける時間
  const BUSY_WAIT_MS = 5000;
  const KEEP_OPEN_MS = 2000;
  const NUM = '①②③';
  const cfg = () => P.cfg();
  const layout = () => cfg().layout;

  // ---- 公演・席種（order.html・前の panel.html と同じ中身） ----
  const shows = () => {
    const c = cfg();
    if (layout() === 'real1212') return [
      { ymd: '20991212', disp: '2099/12/12(土)', open: '16:00', start: '17:00', key: 'R12' },
      { ymd: '20991213', disp: '2099/12/13(日)', open: '11:30', start: '12:30', key: 'R13A' },
      { ymd: '20991213', disp: '2099/12/13(日)', open: '16:30', start: '17:30', key: 'R13B' },
    ];
    if (layout() === 'milk') return [
      { ymd: '20991121', disp: '2099/11/21(土)', open: '17:00', start: '18:00', key: 'M21' },
      { ymd: '20991122', disp: '2099/11/22(日)', open: '11:30', start: '12:30', key: 'M22A' },
      { ymd: '20991122', disp: '2099/11/22(日)', open: '16:30', start: '17:30', key: 'M22B' },
    ];
    return [
      { ymd: '20991128', disp: '2099/11/28(土)', open: '17:00', start: '18:00', key: 'P28', sold: c.sold28 },
      ...(c.twoShows ? [{ ymd: '20991129', disp: '2099/11/29(日)', open: '11:30', start: '12:30', key: 'P29A', sold: !!c.soldShow1 }] : []),
      { ymd: '20991129', disp: '2099/11/29(日)', open: '16:00', start: '17:00', key: 'P29', sold: c.sold29 },
    ];
  };
  const seats = () => {
    if (layout() === 'real1212') return [{ cd: '001', name: '指定席', price: '11,500' }, { cd: '003', name: '着席指定席', price: '11,500' }, { cd: '004', name: '注釈付指定席', price: '11,500' }];
    if (layout() === 'milk') return [{ cd: '001', name: '指定席', price: '11,500' }, { cd: '002', name: '着席指定席', price: '11,500' }, { cd: '003', name: '注釈付指定席', price: '11,500' }, { cd: '004', name: '立見', price: '11,000' }];
    return cfg().seats4 ? [{ cd: '001', name: '指定席', price: '11,500' }, { cd: '004', name: '注釈付指定席', price: '11,500' }, { cd: '005', name: '立ち位置指定', price: '11,000' }, { cd: '006', name: '注釈付立ち位置指定', price: '11,000' }]
      : [{ cd: '001', name: '全席指定', price: '8,800' }];
  };
  const title = () => (layout() === 'real1212' ? 'サンプルアイドル ARENA TOUR 2099（練習・12/12 10:00 本番型）' : layout() === 'milk' ? 'サンプルアイドル ARENA TOUR（練習・M!LK型）' : '練習公演「サンプルバンド」');
  const venue = () => (layout() === 'real1212' ? 'れんしゅう国際展示場(愛知県)' : 'れんしゅうホール(東京都)');
  const lcode = () => P.lcode(); // 99998（M!LK型・12/12本番型）／99999（今までの練習公演）。案内版の希望の設定と同じ
  const findShow = (key) => shows().find((d) => d.key === key);
  const findSeat = (cd) => seats().find((s) => s.cd === cd);
  const idOf = (key, cd) => key + '|' + cd;
  const labelOf = (id, short) => { const [k, cd] = id.split('|'); const d = findShow(k), s = findSeat(cd); return d && s ? (short ? d.disp.slice(5) : d.disp) + ' ' + d.start + ' ' + s.name : id; };

  // ---- 売り切れの時刻（受付開始から何秒で予約枚数終了になるか） ----
  // 12/12 10:00 本番（妻のログ）：17:30注釈付 +3.9 → 17:30着席 +102 → 17:30指定 +207 → 12:30指定 +229 → 12:30着席 +250 → 12:30注釈付 +271。
  // 練習では短く（約1/3）。12/12 17:00 の回は最後まで残る（本番でも残っていた可能性がある）
  const SOLD_AT = { 'R13B|004': 2, 'R13B|003': 35, 'R13B|001': 70, 'R13A|001': 76, 'R13A|003': 83, 'R13A|004': 90, 'R12|004': 150 };
  const startAt = () => Number(cfg().startAt) || 0;
  const isSoldNow = (id) => {
    const c = cfg(), [k, cd] = id.split('|'), d = findShow(k);
    if (!d) return true;
    if (d.sold || (Array.isArray(c.soldSeats) && c.soldSeats.includes(id))) return true;
    if (layout() === 'milk') { const keys = { none: [], '1': ['M22B'], '12': ['M22B', 'M22A'], '123': ['M22B', 'M22A', 'M21'] }[c.milkSold || '1'] || []; if (findSeat(cd)?.name === '立見' && keys.includes(k)) return true; }
    if (layout() === 'real1212' && c.realSold !== false && SOLD_AT[id] != null && Date.now() > startAt() + SOLD_AT[id] * 1000) return true;
    return false;
  };

  // ---- 保存（practice:〜） ----
  const stock = () => P.get('pStock', {});              // 回 → 保存した時刻
  const saveStock = (key) => { const s = stock(); s[key] = Date.now(); P.set('pStock', s); };
  const rej = () => P.get('pRej', {});                  // 座種(id) → 予約枚数終了の時刻
  const markRej = (id) => { const r = rej(); r[id] = Date.now(); P.set('pRej', r); };
  const wishes = () => { const w = P.get('pWish', []); return Array.isArray(w) ? w.filter((x) => x && x.id && findShow(x.id.split('|')[0]) && findSeat(x.id.split('|')[1])) : []; };
  const setWishes = (w) => P.set('pWish', w.slice(0, 3));
  // 本物 v1.2.12 と同じ：希望に入れたあとに✖になった座種は外す（自分で押し直した✖は外さない）
  const dropRej = () => {
    const r = rej(), w = wishes();
    const out = w.filter((x) => r[x.id] && r[x.id] > (x.at || 0));
    if (!out.length) return [];
    setWishes(w.filter((x) => !out.includes(x)));
    P.set('pLastOut', { key: out[out.length - 1].id.split('|')[0], t: Date.now() });
    P.mark('予約枚数終了の座種を希望から外した：' + out.map((x) => labelOf(x.id, true)).join('、'));
    return out;
  };
  // 今送る希望：✖でない最初の希望（全部✖なら①を⚠付きで）
  const pick = () => {
    const st = stock();
    const w = wishes().filter((x) => st[x.id.split('|')[0]]); if (!w.length) return null; // 在庫を保存していない回の希望は送らない（本物と同じ）
    const r = rej();
    const i = w.findIndex((x) => !r[x.id]);
    return i >= 0 ? { ...w[i], no: i + 1, allRej: false, n: w.length } : { ...w[0], no: 1, allRej: true, n: w.length };
  };
  const hms = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return d.getHours() + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds()); };

  // ---- 送信（P.submit を使う。カートに入れて、売り切れなら「ご案内」） ----
  const send = (w, info) => {
    const [k, cd] = w.id.split('|'), d = findShow(k), s = findSeat(cd);
    const c = cfg();
    const firstSold = layout() === 'real1212' && !!c.realSoldFirst && !P.get('pSentOnce', false);
    P.set('pSentOnce', true);
    P.set('pLastSend', Date.now());
    P.set('pLastSeat', w.id);
    P.set('cart', { disp: d.disp, start: d.start, count: '1', ymd: d.ymd, key: k, seatCd: cd, seatName: s.name, price: s.price, sold: firstSold || isSoldNow(w.id) });
    P.mark('パネルの「申し込みへ進む」：' + (w.n > 1 ? '希望' + NUM[w.no - 1] + ' ' : '') + labelOf(w.id) + (info ? '／' + info : ''));
    setTimeout(() => P.submit(), 30);
  };

  // ---- 幕（本物の #ltp-shield と同じ見た目） ----
  let shield = null, shAct = null, shTimer = null;
  const css = () => {
    if (document.getElementById('ps-css')) return;
    const st = document.createElement('style'); st.id = 'ps-css';
    st.textContent = `
#ltp-shield{position:fixed;inset:0;z-index:2147483647;display:none;flex-direction:column;align-items:center;justify-content:center;gap:10px;background:rgba(20,30,60,.93);color:#fff;font:16px/1.5 -apple-system,sans-serif;text-align:center;padding:24px;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;touch-action:none}
#ltp-shield.busy{background:rgba(120,70,0,.95)}#ltp-shield.notice{background:rgba(90,20,20,.95)}
#ltp-shield .x{position:absolute;top:10px;right:10px;font-size:12px;padding:5px 9px;border:1px solid rgba(255,255,255,.6);border-radius:14px;opacity:.85}
#ltp-shield .t{font-size:22px;font-weight:bold;color:#fff}#ltp-shield .big{font-size:56px;font-weight:900;line-height:1.1;color:#fff;margin:0}#ltp-shield .s{font-size:15px;opacity:.95;max-width:520px}
#ltp-shield .act button{margin-top:14px;padding:22px 26px;min-width:78vw;border:0;border-radius:18px;background:#19a34a;color:#fff;font:bold 21px -apple-system,sans-serif;box-shadow:0 0 0 4px rgba(255,255,255,.5)}
#ltp-shield .pr{position:absolute;bottom:12px;left:0;right:0;font-size:11px;opacity:.7}`;
    document.head.appendChild(st);
  };
  const shieldShow = (cls, t, big, s, act) => {
    css();
    if (!shield) {
      shield = document.createElement('div'); shield.id = 'ltp-shield';
      shield.innerHTML = '<div class="x">幕を外す ✕</div><div class="t"></div><div class="big"></div><div class="s"></div><div class="act"></div><div class="pr">練習用の幕（本物の在庫パネルと同じ形）</div>';
      document.body.appendChild(shield);
      shield.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        if (e.target.closest('.x')) { shieldOff(); clearInterval(shTimer); P.mark('幕を自分で外した'); return; }
        if (shAct && e.target.closest('.act button')) { const f = shAct; shAct = null; f.run(); return; }
        try { shield.animate && shield.animate([{ opacity: 0.55 }, { opacity: 1 }], 160); } catch (err) { /* noop */ }
      });
    }
    shield.className = cls; shAct = act || null;
    shield.querySelector('.t').textContent = t; shield.querySelector('.big').textContent = big || ''; shield.querySelector('.s').textContent = s || '';
    const a = act ? '<button type="button">' + act.label + '</button>' : '';
    if (shield.querySelector('.act').innerHTML !== a) shield.querySelector('.act').innerHTML = a;
    shield.style.display = 'flex';
  };
  const shieldOff = () => { if (shield) shield.style.display = 'none'; };
  const sending = (label) => {
    const t0 = Date.now(); clearInterval(shTimer);
    const draw = () => { const sec = (Date.now() - t0) / 1000; shieldShow('', '⏳ 送信中', Math.floor(sec) + '秒', '「' + label + '」は送りました。押さずに待つ' + (sec > 10 ? '（混雑しています。返事を待っています）' : '')); };
    draw(); shTimer = setInterval(draw, 250);
  };

  // アクセス集中の画面（sorry.html）：「あと◯秒」→「◀ 公演ページを開き直す（1回だけ）」
  const busyPage = (reopen) => {
    if (!cfg().panel) return;
    const from = Math.max(Number(P.get('pLastSend', 0)) || 0, Number(P.get('pLastNav', 0)) || 0) || Date.now();
    const ready = from + BUSY_WAIT_MS;
    clearInterval(shTimer);
    const draw = () => {
      if (Date.now() < ready) { shieldShow('busy', 'エラーではありません（アクセス集中＝順番待ち）', 'あと ' + Math.ceil((ready - Date.now()) / 1000) + '秒', '押さずに待つ。連打・Safari の↻は逆効果（押すたびに最初からやり直し）。時間になったら大きなボタンが出ます'); return; }
      clearInterval(shTimer);
      shieldShow('busy', 'エラーではありません（アクセス集中＝順番待ち）', '👇 1回だけ', '下のボタンを1回だけ押す → 公演ページが開いたら、パネルの「申し込みへ進む」',
        { label: '◀ 公演ページを開き直す（1回だけ）', run: () => { P.set('pFrom', { k: 'busy', t: Date.now() }); P.set('pLastNav', Date.now()); P.mark('幕の「公演ページを開き直す」'); shieldShow('', '⏳ 読み込み中', '', '押さずに待つ'); reopen(); } });
    };
    draw(); shTimer = setInterval(draw, 250);
  };
  // 予約枚数終了（notice.html）：取れなかった座種に✖ → 希望から外す → 「◀ 公演ページへ戻る」
  const noticePage = (backUrl) => {
    if (!cfg().panel) return;
    const last = P.get('pLastSeat', null);
    const tag = last + '@' + P.get('pLastSend', 0); // 1回の送信につき1回だけ✖を付ける（「戻る」で表示し直しても付け直さない）
    if (last && P.get('pNoticeDone', null) !== tag) { markRej(last); P.set('pNoticeDone', tag); dropRej(); }
    const f = pick();
    const s = last ? findSeat(last.split('|')[1]) : null;
    const next = f && !f.allRej ? labelOf(f.id) : '';
    shieldShow('notice', '✖ 取れませんでした（その回のその席種だけ）', s ? '「' + s.name + '」' : '✖',
      next ? '取れなかった座種は希望から外しました。次の希望：' + (f.n > 1 ? NUM[f.no - 1] + ' ' : '') + next + '。戻ったらパネルのボタンを1回押すだけ'
        : '取れなかった座種は希望から外しました。次の希望はありません。戻ったらパネルで✖の付いていない座種を選ぶ（その回まで自動でスクロールします）',
      { label: next ? '◀ 公演ページへ戻る（次の希望へ）' : '◀ 公演ページへ戻る（座種を選び直す）', run: () => { P.set('pFrom', { k: 'notice', t: Date.now() }); P.set('pLastNav', Date.now()); P.mark('幕の「公演ページへ戻る」'); shieldShow('', '⏳ 読み込み中', '', '押さずに待つ'); location.href = backUrl; } });
  };

  return { VER, GO_DELAY, GAP_MS, KEEP_OPEN_MS, NUM, shows, seats, title, venue, lcode, findShow, findSeat, idOf, labelOf, isSoldNow, startAt,
    stock, saveStock, rej, markRej, wishes, setWishes, dropRej, pick, hms, send, shieldShow, shieldOff, sending, busyPage, noticePage, css };
})();
