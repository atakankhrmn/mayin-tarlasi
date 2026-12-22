/* Mayın Tarlası: harita üretimi ve mantıkla çözücü. Arayüzden bağımsızdır. */
(function (root) {
  'use strict';

  // Her hücrenin komşularını bir kez hesapla.
  function neighbours(w, h) {
    const out = new Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const a = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = x + dx, Y = y + dy;
        if (X >= 0 && Y >= 0 && X < w && Y < h) a.push(Y * w + X);
      }
      out[y * w + x] = a;
    }
    return out;
  }

  const rnd = n => Math.floor(Math.random() * n);

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = rnd(i + 1), t = a[i];
      a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // İlk dokunuşun çevresi (3x3) her zaman boştur.
  function randomMines(n, count, nb, start) {
    const banned = new Set([start, ...nb[start]]);
    const free = [];
    for (let i = 0; i < n; i++) if (!banned.has(i)) free.push(i);
    shuffle(free);
    const mines = new Uint8Array(n);
    for (let k = 0; k < count && k < free.length; k++) mines[free[k]] = 1;
    return mines;
  }

  const UNKNOWN = 0, OPEN = 1, MINE = 2;

  /* Haritayı bir insan gibi, yalnızca kesin çıkarımlarla çözer.
     fix=true ise takıldığı yerde mayınları kaydırıp yoluna devam eder.
     Dönen değer: { solved, changes } */
  function solve(mines, count, nb, start, fix) {
    const n = mines.length;
    const st = new Uint8Array(n);
    let opened = 0, found = 0, changes = 0;
    const safeTotal = n - count;
    const queue = [], queued = new Uint8Array(n);

    const enqueue = i => { if (st[i] === OPEN && !queued[i]) { queued[i] = 1; queue.push(i); } };
    const wake = i => { enqueue(i); for (const j of nb[i]) enqueue(j); };
    const open = i => {
      const stack = [i];
      while (stack.length) {
        const c = stack.pop();
        if (st[c] !== UNKNOWN) continue;
        st[c] = OPEN; opened++; wake(c);
        let m = 0;
        for (const j of nb[c]) m += mines[j];
        if (!m) for (const j of nb[c]) if (st[j] === UNKNOWN) stack.push(j);
      }
    };
    const mark = i => { if (st[i] === UNKNOWN) { st[i] = MINE; found++; wake(i); } };
    const info = i => {
      const u = []; let rem = 0;
      for (const j of nb[i]) {
        rem += mines[j];
        if (st[j] === UNKNOWN) u.push(j); else if (st[j] === MINE) rem--;
      }
      return { u, rem };
    };

    open(start);
    for (;;) {
      if (opened === safeTotal) return { solved: true, changes };

      if (queue.length) {
        const i = queue.pop(); queued[i] = 0;
        const A = info(i);
        if (!A.u.length) continue;
        if (A.rem === 0) { A.u.forEach(open); continue; }
        if (A.rem === A.u.length) { A.u.forEach(mark); continue; }
        // İki sayıyı karşılaştır (1-1, 1-2 gibi kalıplar).
        const seen = new Set([i]);
        let hit = false;
        for (const c of A.u) {
          for (const j of nb[c]) {
            if (st[j] !== OPEN || seen.has(j)) continue;
            seen.add(j);
            const B = info(j);
            const onlyA = A.u.filter(x => !B.u.includes(x));
            const onlyB = B.u.filter(x => !A.u.includes(x));
            if (!onlyA.length && !onlyB.length) continue;
            if (A.rem - B.rem === onlyA.length) { onlyA.forEach(mark); onlyB.forEach(open); hit = true; }
            else if (B.rem - A.rem === onlyB.length) { onlyB.forEach(mark); onlyA.forEach(open); hit = true; }
            if (hit) break;
          }
          if (hit) break;
        }
        if (hit) enqueue(i);
        continue;
      }

      // Kalan mayın sayısından çıkarım.
      const unknown = [];
      for (let i = 0; i < n; i++) if (st[i] === UNKNOWN) unknown.push(i);
      if (count - found === 0) { unknown.forEach(open); continue; }

      if (!fix) return { solved: false, changes };

      // Takıldı: sınırdaki bir sayının çevresini tamamen boşalt ya da doldur.
      const edge = [], edgeCells = new Set();
      for (let i = 0; i < n; i++) if (st[i] === OPEN) {
        const A = info(i);
        if (A.u.length) { edge.push(A); A.u.forEach(c => edgeCells.add(c)); }
      }
      if (!edge.length || changes > 400) return { solved: false, changes };
      const S = edge[rnd(edge.length)], inS = new Set(S.u);
      const outside = shuffle(unknown.filter(c => !inS.has(c)));
      outside.sort((a, b) => edgeCells.has(a) - edgeCells.has(b));
      const mined = S.u.filter(c => mines[c]), clear = S.u.filter(c => !mines[c]);
      const take = outside.filter(c => !mines[c]), give = outside.filter(c => mines[c]);
      const touched = [];
      if (take.length >= mined.length && (mined.length <= clear.length || give.length < clear.length)) {
        mined.forEach((c, k) => { mines[c] = 0; mines[take[k]] = 1; touched.push(c, take[k]); });
      } else if (give.length >= clear.length) {
        clear.forEach((c, k) => { mines[c] = 1; mines[give[k]] = 0; touched.push(c, give[k]); });
      } else return { solved: false, changes };
      changes++;
      touched.forEach(wake);
      S.u.forEach(wake);
    }
  }

  /* Tahminsiz harita: çöz-düzelt turlarını, harita baştan sona hiç düzeltme
     istemeyene kadar yinele. Süre dolarsa rastgele harita döner. */
  function generate(w, h, count, start, noGuess, budgetMs) {
    const nb = neighbours(w, h), n = w * h;
    if (!noGuess) return { mines: randomMines(n, count, nb, start), pure: false };
    const end = Date.now() + (budgetMs || 1500);
    while (Date.now() < end) {
      const mines = randomMines(n, count, nb, start);
      for (let round = 0; round < 40 && Date.now() < end; round++) {
        const r = solve(mines, count, nb, start, true);
        if (!r.solved) break;
        if (!r.changes) return { mines, pure: true };
      }
    }
    return { mines: randomMines(n, count, nb, start), pure: false };
  }

  const api = { neighbours, randomMines, solve, generate };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
