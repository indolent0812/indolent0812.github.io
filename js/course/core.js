/* 講義課程頁：公式渲染、目錄、互動圖懶載入、例題計算器 */
import { makeFig } from './fig.js';

const NAV_OFFSET = 110;

export function boot({ figs = {}, calcs = {} } = {}) {
  const lesson = document.querySelector('.lesson');
  if (!lesson) return;
  renderMath(lesson);
  buildToc(lesson);
  initFigs(figs);
  initCalcs(calcs, figs);
}

/* ---------- KaTeX ---------- */
const MATH_OPTS = {
  delimiters: [
    { left: '\\[', right: '\\]', display: true },
    { left: '\\(', right: '\\)', display: false },
  ],
  throwOnError: false,
  strict: 'ignore',
};
export function renderMath(node) {
  if (window.renderMathInElement) window.renderMathInElement(node, MATH_OPTS);
}

/* ---------- 桌機：收起／展開側邊目錄（記住選擇） ---------- */
const TOC_KEY = 'hh-toc-collapsed';
function initTocCollapse(toc) {
  const course = toc.closest('.course');
  const title = toc.querySelector('.toc-title');
  if (!course || !title) return;

  const head = document.createElement('div');
  head.className = 'toc-head';
  title.before(head);
  head.appendChild(title);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'toc-collapse';
  btn.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">' +
    '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/>' +
    '<path d="M9 4.5v15" stroke="currentColor" stroke-width="1.6"/>' +
    '<path class="chev" d="M15.5 9.5 13 12l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>' +
    '</svg>';
  head.appendChild(btn);

  function set(collapsed, save) {
    course.classList.toggle('toc-collapsed', collapsed);
    btn.setAttribute('aria-expanded', String(!collapsed));
    btn.setAttribute('aria-label', collapsed ? '展開目錄' : '收起目錄');
    btn.title = collapsed ? '展開目錄' : '收起目錄';
    if (save) { try { localStorage.setItem(TOC_KEY, collapsed ? '1' : '0'); } catch (e) {} }
  }
  let saved = null;
  try { saved = localStorage.getItem(TOC_KEY); } catch (e) {}
  set(saved === '1', false);
  btn.addEventListener('click', () => set(!course.classList.contains('toc-collapsed'), true));
}

/* ---------- 目錄（由 h2/h3 自動產生）＋ scrollspy ---------- */
function buildToc(lesson) {
  const toc = document.querySelector('.toc');
  if (!toc) return;
  const list = toc.querySelector('ol');
  const heads = Array.from(lesson.querySelectorAll('h2[id], h3[id]'));
  const links = [];
  let curSub = null;
  for (const h of heads) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = '#' + h.id;
    const no = h.dataset.no || '';
    const label = h.dataset.toc || h.textContent.replace(no, '').trim();
    a.innerHTML = (no ? `<span class="toc-no">${no}</span>` : '') + label;
    li.appendChild(a);
    if (h.tagName === 'H2') {
      list.appendChild(li);
      curSub = null;
      li._parentLi = li;
    } else {
      const parent = list.lastElementChild;
      if (parent) {
        if (!curSub) { curSub = document.createElement('ol'); curSub.className = 'toc-sub'; parent.appendChild(curSub); }
        li.className = 'toc-sub';
        curSub.appendChild(li);
      } else list.appendChild(li);
    }
    links.push({ h, a, label: (no ? no + ' ' : '') + label });
  }

  initTocCollapse(toc);

  const toggle = toc.querySelector('.toc-toggle');
  const cur = toggle && toggle.querySelector('.cur');
  if (toggle) {
    toggle.addEventListener('click', () => {
      const open = toc.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(open));
    });
    list.addEventListener('click', e => {
      if (e.target.closest('a')) { toc.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); }
    });
  }

  let active = null, ticking = false;
  function spy() {
    ticking = false;
    let pick = links[0];
    for (const l of links) {
      if (l.h.getBoundingClientRect().top < NAV_OFFSET + 40) pick = l;
      else break;
    }
    if (pick === active) return;
    if (active) active.a.classList.remove('active');
    active = pick;
    if (!active) return;
    active.a.classList.add('active');
    if (cur) cur.textContent = active.label;
    // 讓目前項目留在目錄可見範圍（只捲目錄自己，不動頁面）
    if (toc.scrollHeight > toc.clientHeight + 4 && getComputedStyle(toc).position === 'sticky' && toc.clientHeight < innerHeight) {
      const top = active.a.offsetTop - toc.clientHeight / 2;
      toc.scrollTo({ top, behavior: 'auto' });
    }
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(spy); } }, { passive: true });
  addEventListener('resize', spy);
  spy();
}

/* ---------- 互動圖：進入畫面附近才建立 ---------- */
function initFigs(figs) {
  const nodes = document.querySelectorAll('.fig[data-fig]');
  const io = new IntersectionObserver(entries => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      io.unobserve(e.target);
      ensureFig(e.target, figs);
    }
  }, { rootMargin: '600px 0px' });
  nodes.forEach(n => io.observe(n));
}

export function ensureFig(node, figs) {
  if (node._fig) return node._fig;
  const make = figs[node.dataset.fig];
  if (!make) { console.warn('沒有這張圖：', node.dataset.fig); return null; }
  try {
    return makeFig(node, make(node));
  } catch (err) {
    console.error('互動圖建立失敗：', node.dataset.fig, err);
    return null;
  }
}

/* ---------- 例題計算器 ----------
   <div class="calc" data-calc="ex41" data-target="fig-ex41">
     <div class="calc-in"><label>…<input name="nt" value="1.52"></label></div>
     <output class="calc-out"></output>
   </div>
   calcs.ex41(values) → { html, state }；state 會套到 data-target 的互動圖 */
function initCalcs(calcs, figs) {
  document.querySelectorAll('.calc[data-calc]').forEach(box => {
    const fn = calcs[box.dataset.calc];
    if (!fn) { console.warn('沒有這個計算器：', box.dataset.calc); return; }
    const out = box.querySelector('.calc-out');
    const inputs = Array.from(box.querySelectorAll('input, select'));
    const run = () => {
      const v = {};
      for (const i of inputs) v[i.name] = i.tagName === 'SELECT' || i.type === 'text' ? i.value : parseFloat(i.value);
      let res;
      try { res = fn(v); } catch (err) { res = { html: '<span class="warn">輸入有誤</span>' }; console.error(err); }
      if (typeof res === 'string') res = { html: res };
      out.innerHTML = res.html || '';
      renderMath(out);
      const tid = box.dataset.target;
      if (tid && res.state) {
        const node = document.getElementById(tid);
        if (node) {
          if (!node._fig) node.dataset.state = JSON.stringify(res.state);
          const f = ensureFig(node, figs);
          if (f) f.set(res.state);
        }
      }
    };
    inputs.forEach(i => i.addEventListener('input', run));
    run();
  });
}
