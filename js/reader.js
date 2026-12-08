/* H.H. — 講義線上閱讀（PDF.js）
 * 網址：notes/read.html?f=<講義代號>[#page=N]
 * 功能：目錄側欄、記住讀到哪、夜間模式、書內搜尋、縮放（含手機雙指）
 */
import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';

// pdf_viewer.mjs 會從 globalThis.pdfjsLib 取用核心函式庫，所以要先設好再載入
globalThis.pdfjsLib = pdfjsLib;
const { EventBus, PDFLinkService, PDFFindController, PDFViewer, FindState, LinkTarget } =
  await import('../vendor/pdfjs/pdf_viewer.mjs');

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

// 只在 PDF 沒內嵌字型、或含特殊影像格式時才會用到，平常不會下載
const CDN = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjsLib.version}/`;

/* ---------------- 講義清單（只開放這些檔案） ---------------- */
const DOCS = {
  '01-calculus':                   { file: 'physics/01-calculus.pdf',                   no: '01',   zh: '微積分' },
  '02-general-physics':            { file: 'physics/02-general-physics.pdf',            no: '02',   zh: '普通物理' },
  '04-mathematical-physics':       { file: 'physics/04-mathematical-physics.pdf',       no: '04',   zh: '物理數學' },
  '05-classical-mechanics':        { file: 'physics/05-classical-mechanics.pdf',        no: '05',   zh: '理論力學' },
  '06-electromagnetism':           { file: 'physics/06-electromagnetism.pdf',           no: '06',   zh: '電磁學' },
  '07-modern-physics':             { file: 'physics/07-modern-physics.pdf',             no: '07',   zh: '近代物理' },
  '08-circuit-theory':             { file: 'physics/08-circuit-theory.pdf',             no: '08',   zh: '電路學' },
  '09-electronics':                { file: 'physics/09-electronics.pdf',                no: '09',   zh: '電子學' },
  '10-quantum-mechanics':          { file: 'physics/10-quantum-mechanics.pdf',          no: '10',   zh: '量子力學' },
  '11-thermal-statistical-physics':{ file: 'physics/11-thermal-statistical-physics.pdf',no: '11',   zh: '熱統計物理' },
  '12-modern-optics':              { file: 'physics/12-modern-optics.pdf',              no: '12',   zh: '近代光學' },
  '13-solid-state-physics':        { file: 'physics/13-solid-state-physics.pdf',        no: '13',   zh: '固態物理' },
  'optics2-ch1':                   { file: 'optics-2/ch1-history.pdf',                  no: 'CH·1', zh: '近代光學（二）光學簡史' },
  'optics2-ch2':                   { file: 'optics-2/ch2-waves.pdf',                    no: 'CH·2', zh: '近代光學（二）波動' },
  'optics2-ch3':                   { file: 'optics-2/ch3-em-photons.pdf',               no: 'CH·3', zh: '近代光學（二）電磁理論、光子與光' },
  'optics2-ch4':                   { file: 'optics-2/ch4-propagation.pdf',              no: 'CH·4', zh: '近代光學（二）光的傳播' },
  'optics2-ch5':                   { file: 'optics-2/ch5-geometrical-optics.pdf',       no: 'CH·5', zh: '近代光學（二）幾何光學' },
  'optics2-hw':                    { file: 'optics-2/hw-ch2-5.pdf',                     no: 'HW',   zh: '近代光學（二）作業解答' },
  'qm1':                           { file: 'quantum-lin/qm1.pdf',                       no: 'QM·1', zh: '新量子力學（一）' },
  'qm2':                           { file: 'quantum-lin/qm2.pdf',                       no: 'QM·2', zh: '新量子力學（二）' },
  'qm4':                           { file: 'quantum-lin/qm4.pdf',                       no: 'QM·4', zh: '新量子力學（四）' },
  'intro-qp':                      { file: 'quantum-intro/intro-quantum-physics.pdf',   no: 'QI·1', zh: '量子力學導論' },
  'intro-semi':                    { file: 'quantum-intro/intro-semiconductor-physics.pdf', no: 'QI·2', zh: '半導體物理中的量子力學' },
  'qproj-sol':                     { file: 'quantum-intro/project-solutions.pdf',       no: 'PROJ', zh: '隱藏場與兩個 qubits：解答' },
};

const $ = (id) => document.getElementById(id);
const root = document.documentElement;
const container = $('viewerContainer');
const isDesktop = matchMedia('(min-width: 901px)');

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* 無痕模式等 */ } },
};

/* ---------------- 要開哪一份 ---------------- */
const key = new URLSearchParams(location.search).get('f');
const doc = Object.hasOwn(DOCS, key || '') ? DOCS[key] : null;

function fail(msg) {
  $('loading').classList.add('is-error');
  $('loading').innerHTML = '';
  const p = document.createElement('span');
  p.className = 'rl-text';
  p.textContent = msg;
  const a = document.createElement('a');
  a.className = 'btn btn-primary';
  a.href = 'index.html';
  a.textContent = '← 回筆記';
  $('loading').append(p, a);
  $('docTitle').textContent = '無法開啟';
  $('tocList').innerHTML = '';
}

if (!doc) {
  fail('找不到這份講義，可能是網址打錯了。');
} else {
  start(doc);
}

/* ================================================================ */
async function start(doc) {
  document.title = `${doc.no} ${doc.zh} · 張韓的天地`;
  $('docNo').textContent = doc.no;
  $('docTitle').textContent = doc.zh;
  $('docTitle').parentElement.title = `${doc.no} ${doc.zh}`;
  const dl = $('downloadBtn');
  dl.href = doc.file;
  dl.setAttribute('download', doc.file.split('/').pop());

  const tocItems = [];   // 目錄書籤，依文件順序：{ li, dest, page }
  let currentLi = null;

  /* ---------- 建立閱讀器 ---------- */
  const eventBus = new EventBus();
  const linkService = new PDFLinkService({
    eventBus,
    externalLinkTarget: LinkTarget.BLANK,
    externalLinkRel: 'noopener noreferrer',
  });
  const findController = new PDFFindController({ eventBus, linkService });
  const viewer = new PDFViewer({
    container,
    eventBus,
    linkService,
    findController,
    imageResourcesPath: '../vendor/pdfjs/images/',
  });
  linkService.setViewer(viewer);

  /* ---------- 載入 PDF ---------- */
  const task = pdfjsLib.getDocument({
    url: doc.file,
    cMapUrl: CDN + 'cmaps/',
    cMapPacked: true,
    standardFontDataUrl: CDN + 'standard_fonts/',
    wasmUrl: CDN + 'wasm/',
    iccUrl: CDN + 'iccs/',
    isEvalSupported: false,
    enableXfa: false,
    // 只下載正在看的頁面（分段下載），不在背景把整份 PDF 抓完，省手機流量
    disableStream: true,
    disableAutoFetch: true,
  });
  task.onProgress = ({ loaded, total }) => {
    if (total) $('loadingBar').style.width = Math.min(100, (loaded / total) * 100) + '%';
  };

  let pdf;
  try {
    pdf = await task.promise;
  } catch (err) {
    console.error(err);
    fail('講義載入失敗，請重新整理再試一次，或直接下載 PDF。');
    return;
  }

  viewer.setDocument(pdf);
  linkService.setDocument(pdf, null);

  const posKey = 'hh-read:' + key;
  const saved = (() => { try { return JSON.parse(store.get(posKey)) || {}; } catch { return {}; } })();
  const hashPage = Number((location.hash.match(/page=(\d+)/) || [])[1]) || 0;

  eventBus.on('pagesinit', () => {
    $('pageCount').textContent = pdf.numPages;
    viewer.currentScaleValue = saved.scale || 'auto';

    const target = hashPage || saved.page || 1;
    if (target > 1 && target <= pdf.numPages) {
      viewer.currentPageNumber = target;
      if (!hashPage) showToast(`已跳到上次讀到的第 ${target} 頁`, '從頭開始', () => { viewer.currentPageNumber = 1; });
    }
  });

  eventBus.on('pagerendered', () => $('loading').classList.add('is-done'), { once: true });

  /* ---------- 頁數 ---------- */
  const pageInput = $('pageInput');
  let saveTimer = 0;
  function savePos() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      store.set(posKey, JSON.stringify({ page: viewer.currentPageNumber, scale: viewer.currentScaleValue }));
    }, 400);
  }
  eventBus.on('pagechanging', ({ pageNumber }) => {
    if (document.activeElement !== pageInput) pageInput.value = pageNumber;
    markCurrentToc(pageNumber);
    savePos();
  });
  function goToInput() {
    const n = parseInt(pageInput.value, 10);
    if (n >= 1 && n <= pdf.numPages) viewer.currentPageNumber = n;
    pageInput.value = viewer.currentPageNumber;
  }
  pageInput.addEventListener('change', goToInput);
  pageInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { goToInput(); pageInput.blur(); } });
  pageInput.addEventListener('focus', () => pageInput.select());

  /* ---------- 縮放 ---------- */
  const PRESETS = ['auto', 'page-width', 'page-fit', 'page-actual'];
  eventBus.on('scalechanging', ({ scale }) => {
    $('zoomFit').textContent = Math.round(scale * 100) + '%';
    savePos();
  });
  $('zoomIn').addEventListener('click', () => viewer.increaseScale());
  $('zoomOut').addEventListener('click', () => viewer.decreaseScale());
  $('zoomFit').addEventListener('click', () => { viewer.currentScaleValue = 'auto'; });

  // Ctrl + 滾輪：只縮放講義，不縮放整個網頁
  container.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    viewer.updateScale({ steps: e.deltaY < 0 ? 1 : -1, origin: [e.clientX, e.clientY], drawingDelay: 300 });
  }, { passive: false });

  // 手機雙指縮放
  if (pdfjsLib.TouchManager) {
    let startScale = 1, acc = 1;
    new pdfjsLib.TouchManager({
      container,
      isPinchingDisabled: () => false,
      onPinchStart: () => { startScale = viewer.currentScale; acc = 1; },
      onPinching: (origin, prevDistance, distance) => {
        acc *= distance / prevDistance;
        const factor = (startScale * acc) / viewer.currentScale;
        if (Math.abs(factor - 1) > 0.01) viewer.updateScale({ scaleFactor: factor, origin, drawingDelay: 400 });
      },
      onPinchEnd: () => {},
      signal: new AbortController().signal,
    });
  }

  // 版面寬度改變（開關目錄、轉手機方向）時，自動大小要重新計算
  let lastWidth = container.clientWidth;
  new ResizeObserver(() => {
    if (container.clientWidth === lastWidth) return;
    lastWidth = container.clientWidth;
    if (PRESETS.includes(viewer.currentScaleValue)) viewer.currentScaleValue = viewer.currentScaleValue;
  }).observe(container);

  /* ---------- 目錄 ---------- */
  buildToc(await pdf.getOutline());

  async function buildToc(outline) {
    const list = $('tocList');
    list.innerHTML = '';
    if (!outline || !outline.length) {
      list.innerHTML = '<p class="toc-empty">這份講義沒有目錄書籤。</p>';
      return;
    }
    list.append(renderLevel(outline, 0));
    // 算出每個書籤在第幾頁，用來標出「目前讀到的章節」
    await Promise.all(tocItems.map(async (t) => {
      try {
        let dest = t.dest;
        if (typeof dest === 'string') dest = await pdf.getDestination(dest);
        if (Array.isArray(dest)) {
          const ref = dest[0];
          t.page = (typeof ref === 'object' && ref !== null) ? (await pdf.getPageIndex(ref)) + 1 : ref + 1;
        }
      } catch { /* 書籤壞掉就略過 */ }
    }));
    markCurrentToc(viewer.currentPageNumber);
  }

  function renderLevel(items, depth) {
    const ul = document.createElement('ul');
    ul.className = 'toc-level';
    for (const item of items) {
      const li = document.createElement('li');
      li.className = 'toc-item';
      const row = document.createElement('div');
      row.className = 'toc-row';
      row.style.setProperty('--depth', depth);

      const hasKids = item.items && item.items.length;
      if (hasKids) {
        const tg = document.createElement('button');
        tg.className = 'toc-twisty';
        tg.setAttribute('aria-label', '展開');
        tg.setAttribute('aria-expanded', 'false');
        tg.addEventListener('click', () => {
          const open = li.classList.toggle('expanded');
          tg.setAttribute('aria-expanded', String(open));
          tg.setAttribute('aria-label', open ? '收合' : '展開');
        });
        row.append(tg);
      } else {
        const sp = document.createElement('span');
        sp.className = 'toc-twisty-space';
        row.append(sp);
      }

      const a = document.createElement('a');
      a.href = '#';
      a.textContent = item.title;
      a.title = item.title;
      a.addEventListener('click', (e) => {
        e.preventDefault();
        if (item.dest) linkService.goToDestination(item.dest);
        else if (item.url) window.open(item.url, '_blank', 'noopener');
        if (!isDesktop.matches) setToc(false);
        container.focus({ preventScroll: true });
      });
      row.append(a);
      li.append(row);
      tocItems.push({ li, dest: item.dest, page: 0 });
      if (hasKids) li.append(renderLevel(item.items, depth + 1));
      ul.append(li);
    }
    return ul;
  }

  function markCurrentToc(page) {
    let best = null;
    for (const t of tocItems) {
      if (t.page && t.page <= page) best = t;
      else if (t.page > page) break;
    }
    const li = best ? best.li : null;
    if (li === currentLi) return;
    document.querySelectorAll('.toc-item.on-path, .toc-item.current').forEach((n) => n.classList.remove('on-path', 'current'));
    currentLi = li;
    if (!li) return;
    li.classList.add('current');
    for (let p = li.parentElement.closest('.toc-item'); p; p = p.parentElement.closest('.toc-item')) p.classList.add('on-path');
    // 目錄有開著時，讓目前章節保持在看得到的位置
    if (document.body.classList.contains('toc-open')) {
      const vis = visibleRow(li);
      if (vis) vis.scrollIntoView({ block: 'nearest' });
    }
  }
  // 找出畫面上看得到的那一列（被收合時就用最近的上層）
  function visibleRow(li) {
    let row = li.querySelector(':scope > .toc-row');
    for (let p = li.parentElement.closest('.toc-item'); p; p = p.parentElement.closest('.toc-item')) {
      if (!p.classList.contains('expanded')) row = p.querySelector(':scope > .toc-row');
    }
    return row;
  }

  /* ---------- 搜尋 ---------- */
  const searchBar = $('searchBar');
  const searchInput = $('searchInput');
  const searchCount = $('searchCount');
  let searchTimer = 0;

  function find(type, findPrevious = false) {
    eventBus.dispatch('find', {
      source: null,
      type,
      query: searchInput.value,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious,
      matchDiacritics: false,
    });
  }
  function setSearch(open) {
    searchBar.hidden = !open;
    $('searchToggle').setAttribute('aria-expanded', String(open));
    if (open) {
      searchInput.focus();
      searchInput.select();
      if (searchInput.value) find('');
    } else {
      eventBus.dispatch('findbarclose', { source: null });
      searchCount.textContent = '';
      container.focus({ preventScroll: true });
    }
  }
  $('searchToggle').addEventListener('click', () => setSearch(searchBar.hidden));
  $('searchClose').addEventListener('click', () => setSearch(false));
  $('searchNext').addEventListener('click', () => find('again', false));
  $('searchPrev').addEventListener('click', () => find('again', true));
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    if (!searchInput.value) { searchCount.textContent = ''; eventBus.dispatch('findbarclose', { source: null }); return; }
    searchCount.textContent = '搜尋中…';
    searchTimer = setTimeout(() => find(''), 250);
  });
  searchInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); find('again', e.shiftKey); }
    if (e.key === 'Escape') { e.preventDefault(); setSearch(false); }
  });
  function showCount({ current, total }) {
    if (!searchInput.value) return;
    searchCount.textContent = total ? `${current || 0} / ${total}` : '';
  }
  eventBus.on('updatefindmatchescount', ({ matchesCount }) => showCount(matchesCount));
  eventBus.on('updatefindcontrolstate', ({ state, matchesCount }) => {
    if (state === FindState.NOT_FOUND) searchCount.textContent = '找不到';
    else if (state !== FindState.PENDING) showCount(matchesCount);
  });

  /* ---------- 鍵盤 ---------- */
  document.addEventListener('keydown', (e) => {
    const typing = e.target.closest && e.target.closest('input, textarea');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      setSearch(true);
    } else if (e.key === 'Escape' && !typing) {
      if (!searchBar.hidden) setSearch(false);
      else if (!isDesktop.matches && document.body.classList.contains('toc-open')) setToc(false);
    } else if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
      if (e.key === 'ArrowRight') { viewer.nextPage(); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { viewer.previousPage(); e.preventDefault(); }
    }
  });
}

/* ---------------- 目錄開關（桌機側欄、手機抽屜） ---------------- */
function setToc(open, remember) {
  document.body.classList.toggle('toc-open', open);
  $('tocToggle').setAttribute('aria-expanded', String(open));
  $('tocScrim').hidden = !(open && !isDesktop.matches);
  if (remember && isDesktop.matches) store.set('hh-reader-toc', open ? '1' : '0');
}
setToc(isDesktop.matches && store.get('hh-reader-toc') !== '0');
$('tocToggle').addEventListener('click', () => setToc(!document.body.classList.contains('toc-open'), true));
$('tocScrim').addEventListener('click', () => setToc(false));
isDesktop.addEventListener('change', (e) => setToc(e.matches && store.get('hh-reader-toc') !== '0'));

/* ---------------- 夜間模式 ---------------- */
const nightBtn = $('nightToggle');
function syncNight() { nightBtn.setAttribute('aria-pressed', String(root.classList.contains('reader-night'))); }
syncNight();
nightBtn.addEventListener('click', () => {
  const on = root.classList.toggle('reader-night');
  store.set('hh-reader-night', on ? '1' : '0');
  syncNight();
});

/* ---------------- 提示訊息 ---------------- */
let toastTimer = 0;
function showToast(text, actionLabel, action) {
  const t = $('toast');
  $('toastText').textContent = text;
  const btn = $('toastAction');
  btn.textContent = actionLabel;
  btn.onclick = () => { action(); t.hidden = true; };
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, 7000);
}
