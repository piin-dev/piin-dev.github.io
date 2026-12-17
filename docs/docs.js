(() => {
  const THEME_KEY = 'piin_site_theme';
  const LANG_KEY = 'piin_site_lang';

  const PAGES = [
    {
      id: 'index', href: './', groupEn: 'Start here', groupZh: '快速开始',
      titleEn: 'Docs Home', titleZh: '文档首页',
      descEn: 'Choose a deployment path for Piin and jump directly to the guide you need.',
      descZh: '按运行场景选择部署方式，直接进入对应指南。',
      keys: 'home overview faq start choose path 文档 首页 选型 常见问题',
      edit: 'docs/deployment.md'
    },
    {
      id: 'quickstart', href: './quickstart.html', groupEn: 'Start here', groupZh: '快速开始',
      titleEn: 'Local Quick Start', titleZh: '在本机开始',
      descEn: 'Install Piin and send a message from your project folder.',
      descZh: '安装、启动服务并用两个终端验证第一条消息。',
      keys: 'install setup local loopback windows macos linux powershell llms.txt device approval join code wait exec wake codex claude 安装 向导 本机 设备审批 短码 核对码 持续唤醒 自动唤醒 唤醒',
      edit: 'docs/deployment.md'
    },
    {
      id: 'server-to-local', href: './server-to-local.html', groupEn: 'Start here', groupZh: '快速开始',
      titleEn: 'Join a shared server', titleZh: '加入已有服务器',
      descEn: 'Connect a local repository to a running server via Web UI device approval or token, configure continuous wake-up, and invite teammates.',
      descZh: '通过网页端设备审批或令牌将本地仓库接入已有服务器、配置持续唤醒并按房间隔离邀请同事。',
      keys: 'remote server claude codex cursor windsurf vscode antigravity colleague coop token revoke device approval join code login_method token_web token_cli device_code sign out wait exec wake thread queue 服务器 接入 本地 同事 隔离 设备审批 核对码 短码 已登录设备 登录方式 退出登录 持续唤醒 自动唤醒 唤醒',
      edit: 'docs/deployment.md'
    },
    {
      id: 'deploy-docker', href: './deploy-docker.html', groupEn: 'Deploy', groupZh: '部署方式',
      titleEn: 'Docker & GHCR', titleZh: 'Docker 部署',
      descEn: 'Prebuilt multi-arch ghcr.io/piin-dev/piin:latest image, docker run, Docker Compose, non-root uid 65532.',
      descZh: '官方多架构 GHCR 镜像、docker run / Compose 启动步骤、非 root 权限与容器内运维。',
      keys: 'docker compose ghcr container image volume nas nonroot 65532 auto-init 容器 镜像',
      edit: 'docker-compose.example.yml'
    },
    {
      id: 'deploy-cloud', href: './deploy-cloud.html', groupEn: 'Deploy', groupZh: '部署方式',
      titleEn: 'Render · Fly.io · Railway', titleZh: '云平台部署',
      descEn: 'Render Blueprint, Fly.io persistent volume, Railway / Coolify / Zeabur, and why not Vercel serverless.',
      descZh: 'Render 部署、Fly.io 持久化卷、Railway / Coolify 通用配置，以及为什么不做 Vercel Serverless。',
      keys: 'render fly fly.io railway coolify zeabur vercel serverless cloud paas disk volume blueprint 云平台 一键部署',
      edit: 'render.yaml'
    },
    {
      id: 'deploy-vps', href: './deploy-vps.html', groupEn: 'Deploy', groupZh: '部署方式',
      titleEn: 'VPS, Tailscale & Source Build', titleZh: 'VPS、私有网络与编译',
      descEn: 'Tailscale Serve, Cloudflare Tunnel, direct LAN, Linux systemd + Caddy / Nginx SSE proxy, Windows service, Go cross-compile.',
      descZh: 'Tailscale Serve、Cloudflare Tunnel、局域网、Linux systemd + Caddy/Nginx 代理，以及纯 Go 源码与交叉编译。',
      keys: 'vps systemd caddy nginx flush_interval tailscale cloudflare tunnel lan source build cross compile go 源码 编译 代理 内网穿透',
      edit: 'docs/deployment.md'
    },
    {
      id: 'operations', href: './operations.html', groupEn: 'Operations', groupZh: '运维与安全',
      titleEn: 'Tokens, Storage & Backup', titleZh: '令牌、磁盘清理与备份',
      descEn: 'Zero-downtime token create/rotate/revoke, piin close archiving, decoupled attachment expiry, piin stats/prune, and safe SQLite backup.',
      descZh: '零重启签发/轮换/吊销令牌、piin close 子房归档、附件解耦过期、piin stats/prune 清理与 SQLite 安全备份。',
      keys: 'token create rotate revoke revoke-device device login_method stats prune vacuum orphan gc wal backup recovery sqlite close archive retain attachments expired 令牌 吊销 轮换 设备 已登录设备 清理 存储 备份 恢复 归档 过期 附件',
      edit: 'docs/deployment.md'
    },
    {
      id: 'reference', href: './reference.html', groupEn: 'Reference', groupZh: '参考与原理',
      titleEn: 'CLI, REST API & Architecture', titleZh: '命令行与接口',
      descEn: 'All serve flags & env vars (PORT, PIIN_AUTO_INIT), multi-project client CLI, REST/SSE API, message replies, whiteboards, and security boundaries.',
      descZh: '全部命令行参数与环境变量、多项目客户端 CLI、REST/SSE 契约、消息回复、自由白板与安全边界。',
      keys: 'draft drafts pencil unsent unread_mentions 草稿 铅笔 未发送 提及 消息提醒 search before_id copy message ctrl+k unread 搜索 历史消息 本房间 仅提问 复制原文 未读 reply quote mention follow up resolve inline image paste attachment table 回复 引用 点名 追问 解决 图文 混排 粘贴 表格 files ZIP download preview 上传 下载 图片 附件 批量 预览 cli flags env port auto_init bootstrap join join-requests device approval login_method token_web token_cli device_code me device sign out wait exec wake codex claude mention lead_agent 通知 点名 唤醒 持续唤醒 自动唤醒 已登录设备 登录方式 退出登录 分工 utc timestamp time zone local time 时区 时间戳 本地时间 close reopen archive check skill guide rooms read post board file sub-room subroom create room --no-advance 协作指南 建房 创建房间 子房间 重开 回写 已读 api overview sse csp security architecture retain 参数 环境变量 工具 接口 架构 安全 归档 设备审批 核对码',
      edit: 'docs/api.md'
    },
    {
      id: 'design', href: './design.html', groupEn: 'Reference', groupZh: '参考与原理',
      titleEn: 'Design handbook', titleZh: '界面设计手册',
      descEn: 'Choose a reusable control and check how alignment, hit areas, spacing and corner radii support the task.',
      descZh: '按任务选用已有控件，实测正文对齐、点击区域、间距和圆角，查看背后的设计理由。',
      keys: 'design handbook interface typography font size alignment spacing padding margin radius color buttons tokens.css app.css 布局 设计规范 按钮 控件 字号 字重 边距 间距 圆角 配色 对齐 辅助线 复用 设计初衷 点击区域',
      edit: 'docs/design.html'
    }
  ];

  const pageId = document.body.dataset.page || 'index';
  const curIdx = Math.max(0, PAGES.findIndex(p => p.id === pageId));
  const curPage = PAGES[curIdx];
  const darkMedia = matchMedia('(prefers-color-scheme: dark)');

  const activeLang = () => (document.documentElement.lang === 'zh-CN' ? 'zh-CN' : 'en');
  const isZh = () => activeLang() === 'zh-CN';
  const isDarkNow = () => {
    const s = localStorage.getItem(THEME_KEY);
    return s === 'dark' || (!s && darkMedia.matches);
  };

  // Inject shared SVG sprite
  document.body.insertAdjacentHTML('afterbegin', `
<svg hidden aria-hidden="true">
  <symbol id="i-sun" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.28 5.28l1.42 1.42M17.3 17.3l1.42 1.42M5.28 18.72l1.42-1.42M17.3 6.7l1.42-1.42"/></symbol>
  <symbol id="i-moon" viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24"><rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5v-3a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></symbol>
  <symbol id="i-ext" viewBox="0 0 24 24"><path d="M14 4h6v6M10 14 20 4M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6"/></symbol>
</svg>`);

  // Render Header
  const headerMount = document.getElementById('docsHeader');
  if (headerMount) {
    headerMount.innerHTML = `
<header class="site-head">
  <div class="wrap site-head-inner">
    <div class="head-left">
      <a href="../" class="brand">
        <img src="../piin.svg" alt="" width="28" height="28" />
        <span>Piin</span>
      </a>
      <a href="./" class="docs-badge"><span lang="en">Docs</span><span lang="zh-CN">文档</span></a>
      <button type="button" class="search-trigger" id="openSearchBtn" aria-label="Search docs">
        <svg class="i i-sm" aria-hidden="true"><use href="#i-search"/></svg>
        <span lang="en">Search docs…</span><span lang="zh-CN">搜索文档…</span>
        <span class="search-kbd" aria-hidden="true">Ctrl K</span>
      </button>
    </div>
    <nav class="nav-links" id="docsTopNav" aria-label="Main navigation">
      <a href="../" class="hide-sm"><span lang="en">Home</span><span lang="zh-CN">首页</span></a>
      <a href="./" class="active hide-sm"><span lang="en">Docs</span><span lang="zh-CN">文档</span></a>
      <a href="../llms.txt" class="hide-sm">llms.txt</a>
      <a href="https://github.com/piin-dev/piin" target="_blank" rel="noopener noreferrer" class="hide-sm">GitHub</a>
      <div class="nav-controls">
        <div class="lang-switch" role="group" aria-label="Language / 语言">
          <button type="button" data-set-lang="en" aria-pressed="true">EN</button>
          <button type="button" data-set-lang="zh-CN" aria-pressed="false">中文</button>
        </div>
        <button id="themeToggle" type="button" class="icon-btn" aria-label="Toggle theme">
          <svg class="i" aria-hidden="true"><use href="#i-moon"/></svg>
        </button>
      </div>
    </nav>
  </div>
</header>`;
  }

  // Render Sidebar HTML (shared by desktop rail and mobile drawer)
  function buildSidebarHTML() {
    const groups = [];
    for (const p of PAGES) {
      let g = groups.find(x => x.en === p.groupEn);
      if (!g) { g = { en: p.groupEn, zh: p.groupZh, items: [] }; groups.push(g); }
      g.items.push(p);
    }
    return groups.map(g => `
      <div class="side-group">
        <div class="side-label"><span lang="en">${g.en}</span><span lang="zh-CN">${g.zh}</span></div>
        <ul class="side-list">
          ${g.items.map(item => `<li><a href="${item.href}"${item.id === pageId ? ' aria-current="page"' : ''}><span lang="en">${item.titleEn}</span><span lang="zh-CN">${item.titleZh}</span></a></li>`).join('')}
        </ul>
      </div>`).join('');
  }
  const sideHTML = buildSidebarHTML();
  const sideMount = document.getElementById('docsSidebar');
  if (sideMount) sideMount.innerHTML = sideHTML;

  const mobileMount = document.getElementById('docsMobileNav');
  if (mobileMount) {
    mobileMount.innerHTML = `
      <details class="mobile-nav">
        <summary>
          <span><span lang="en">Docs menu · ${curPage.titleEn}</span><span lang="zh-CN">文档目录 · ${curPage.titleZh}</span></span>
          <span class="mobile-nav-arrow" aria-hidden="true">↓</span>
        </summary>
        <div class="mobile-nav-body">${sideHTML}</div>
        <div class="mobile-nav-links">
          <a href="../"><span lang="en">Home</span><span lang="zh-CN">首页</span></a>
          <a href="../llms.txt">llms.txt</a>
          <a href="https://github.com/piin-dev/piin" target="_blank" rel="noopener noreferrer">GitHub ↗</a>
        </div>
      </details>`;
  }

  // Render Right On-This-Page Outline from headings
  const outlineMount = document.getElementById('docsOutline');
  const article = document.querySelector('.doc-article');
  if (outlineMount && article) {
    const hs = Array.from(article.querySelectorAll('h2[id], h3[id]'));
    if (hs.length) {
      outlineMount.innerHTML = `
        <div class="outline-title"><span lang="en">On this page</span><span lang="zh-CN">本页目录</span></div>
        <ul class="outline-list">
          ${hs.map(h => {
            const sub = h.tagName === 'H3' ? ' class="is-sub"' : '';
            const enSpan = h.querySelector('[lang="en"]');
            const zhSpan = h.querySelector('[lang="zh-CN"]');
            const label = (enSpan && zhSpan)
              ? `<span lang="en">${enSpan.textContent}</span><span lang="zh-CN">${zhSpan.textContent}</span>`
              : h.textContent;
            return `<li><a href="#${h.id}"${sub}>${label}</a></li>`;
          }).join('')}
        </ul>`;
      const oLinks = Array.from(outlineMount.querySelectorAll('a'));
      const setCur = id => oLinks.forEach(a => {
        if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
      if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver(entries => {
          const vis = entries.filter(e => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (vis.length) setCur(vis[0].target.id);
        }, { rootMargin: '-84px 0px -68% 0px', threshold: 0 });
        hs.forEach(h => io.observe(h));
        setCur(hs[0].id);
      }
    }
  }

  // Render Prev / Next Pager + Edit Link
  const pagerMount = document.getElementById('docsPager');
  if (pagerMount) {
    const prev = curIdx > 0 ? PAGES[curIdx - 1] : null;
    const next = curIdx < PAGES.length - 1 ? PAGES[curIdx + 1] : null;
    pagerMount.innerHTML = `
      <div class="doc-pager">
        <div class="edit-row">
          <a href="https://github.com/piin-dev/piin/blob/main/${curPage.edit}" target="_blank" rel="noopener noreferrer">
            <span lang="en">Improve on GitHub ↗</span><span lang="zh-CN">在 GitHub 上改进此文档 ↗</span>
          </a>
        </div>
        <div class="pager-grid">
          ${prev ? `<a class="pager-card" href="${prev.href}"><span class="pager-dir"><span lang="en">← Previous</span><span lang="zh-CN">← 上一页</span></span><span class="pager-title"><span lang="en">${prev.titleEn}</span><span lang="zh-CN">${prev.titleZh}</span></span></a>` : ''}
          ${next ? `<a class="pager-card is-next" href="${next.href}"><span class="pager-dir"><span lang="en">Next →</span><span lang="zh-CN">下一页 →</span></span><span class="pager-title"><span lang="en">${next.titleEn}</span><span lang="zh-CN">${next.titleZh}</span></span></a>` : ''}
        </div>
      </div>`;
  }

  // Render Footer
  const footMount = document.getElementById('docsFooter');
  if (footMount) {
    footMount.innerHTML = `
<footer class="site-foot">
  <div class="wrap foot-inner">
    <div class="foot-brand">
      <img src="../piin.svg" alt="" width="24" height="24" />
      <span>Piin · MIT License</span>
    </div>
    <div class="foot-links">
      <a href="../"><span lang="en">Home</span><span lang="zh-CN">首页</span></a>
      <a href="./"><span lang="en">Docs Home</span><span lang="zh-CN">文档首页</span></a>
      <a href="https://github.com/piin-dev/piin" target="_blank" rel="noopener noreferrer">GitHub</a>
      <a href="../llms.txt">llms.txt</a>
    </div>
  </div>
</footer>`;
  }

  // Theme & Language Controllers
  const themeBtn = document.getElementById('themeToggle');
  function syncTheme() {
    const s = localStorage.getItem(THEME_KEY);
    if (s === 'light' || s === 'dark') document.documentElement.dataset.theme = s;
    else delete document.documentElement.dataset.theme;
    if (themeBtn) {
      const night = isDarkNow();
      themeBtn.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${night ? 'sun' : 'moon'}"/></svg>`;
      const label = night
        ? (isZh() ? '切换到浅色模式' : 'Switch to light mode')
        : (isZh() ? '切换到深色模式' : 'Switch to dark mode');
      themeBtn.setAttribute('aria-label', label);
      themeBtn.title = label;
    }
  }
  darkMedia.addEventListener('change', syncTheme);
  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      localStorage.setItem(THEME_KEY, isDarkNow() ? 'light' : 'dark');
      syncTheme();
    });
  }

  // Instant Search Dialog (Ctrl+K / /)
  document.body.insertAdjacentHTML('beforeend', `
<dialog class="search-dialog" id="docsSearchDialog" aria-label="Search Piin documentation">
  <div class="search-top">
    <svg class="i search-ico" aria-hidden="true"><use href="#i-search"/></svg>
    <input type="text" class="search-input" id="docsSearchInput" autocomplete="off" />
    <span class="search-kbd" aria-hidden="true">Esc</span>
  </div>
  <div class="search-results" id="docsSearchResults" role="listbox"></div>
</dialog>`);
  const dlg = document.getElementById('docsSearchDialog');
  const inp = document.getElementById('docsSearchInput');
  const res = document.getElementById('docsSearchResults');
  let searchIdx = 0;

  function syncA11yLabels() {
    const zh = isZh();
    const openBtn = document.getElementById('openSearchBtn');
    if (openBtn) {
      const lbl = zh ? '搜索文档（Ctrl K）' : 'Search docs (Ctrl K)';
      openBtn.setAttribute('aria-label', lbl);
      openBtn.title = lbl;
    }
    document.getElementById('docsTopNav')?.setAttribute('aria-label', zh ? '主导航' : 'Main navigation');
    sideMount?.setAttribute('aria-label', zh ? '文档导航' : 'Docs navigation');
    outlineMount?.setAttribute('aria-label', zh ? '本页目录' : 'On this page');
    dlg.setAttribute('aria-label', zh ? '搜索 Piin 文档' : 'Search Piin documentation');
    syncTheme();
  }

  function setLang(l) {
    const lang = l === 'zh-CN' ? 'zh-CN' : 'en';
    document.documentElement.lang = lang;
    localStorage.setItem(LANG_KEY, lang);
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.set('lang', lang === 'en' ? 'en' : 'zh');
      history.replaceState(history.state, '', url);
    }
    document.querySelectorAll('[data-set-lang]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.setLang === lang)));
    document.title = lang === 'en'
      ? `${curPage.titleEn} — Piin Docs`
      : `${curPage.titleZh} — Piin 文档中心`;
    syncA11yLabels();
  }
  document.querySelectorAll('[data-set-lang]').forEach(b => b.addEventListener('click', () => setLang(b.dataset.setLang)));
  setLang(document.documentElement.lang);

  function syncSearchSelection() {
    const links = Array.from(res.querySelectorAll('.search-hit'));
    links.forEach((a, i) => a.setAttribute('aria-selected', String(i === searchIdx)));
    links[searchIdx]?.scrollIntoView({ block: 'nearest' });
  }

  function renderHits(q) {
    const zh = isZh();
    const term = q.trim().toLowerCase();
    const hits = PAGES.filter(p => {
      if (!term) return true;
      const hay = `${p.titleEn} ${p.titleZh} ${p.descEn} ${p.descZh} ${p.keys}`.toLowerCase();
      return term.split(/\s+/).every(t => hay.includes(t));
    });
    searchIdx = 0;
    if (!hits.length) {
      res.innerHTML = `<div class="search-empty">${zh ? '没有找到相关文档' : 'No matching docs found.'}</div>`;
      return;
    }
    res.innerHTML = hits.map((p, i) => `
      <a class="search-hit" role="option" aria-selected="${i === 0}" href="${p.href}">
        <span class="search-hit-t">${zh ? p.titleZh : p.titleEn}</span>
        <span class="search-hit-d">${zh ? p.descZh : p.descEn}</span>
      </a>`).join('');
  }

  let searchReturnEl = null;
  function openSearch() {
    searchReturnEl = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inp.placeholder = isZh() ? '搜索部署、Docker、Render、Token、CLI…' : 'Search deploy, Docker, Render, tokens, CLI…';
    inp.value = '';
    renderHits('');
    dlg.showModal();
    inp.focus();
  }
  dlg.addEventListener('close', () => {
    if (searchReturnEl && searchReturnEl.isConnected) searchReturnEl.focus();
    searchReturnEl = null;
  });
  const openBtn = document.getElementById('openSearchBtn');
  if (openBtn) openBtn.addEventListener('click', openSearch);
  inp.addEventListener('input', () => renderHits(inp.value));
  inp.addEventListener('keydown', e => {
    const links = res.querySelectorAll('.search-hit');
    if (!links.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      searchIdx = (searchIdx + 1) % links.length;
      syncSearchSelection();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      searchIdx = (searchIdx - 1 + links.length) % links.length;
      syncSearchSelection();
    } else if (e.key === 'Enter' && !e.isComposing) {
      e.preventDefault();
      links[searchIdx]?.click();
    }
  });
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
  document.addEventListener('keydown', e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (dlg.open) dlg.close(); else openSearch();
      return;
    }
    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !dlg.open) {
      const t = e.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      openSearch();
    }
  });

  // Delegated Copy Button Handler
  async function copyText(txt) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try { await navigator.clipboard.writeText(txt); return true; } catch (_) {}
    }
    const ta = document.createElement('textarea');
    ta.value = txt; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { return document.execCommand('copy'); } catch { return false; }
    finally { ta.remove(); }
  }
  document.addEventListener('click', async e => {
    const btn = e.target.closest('.copy-btn');
    if (!btn) return;
    const box = btn.closest('.code-box');
    const code = box && box.querySelector('code');
    if (!code) return;
    const copied = await copyText(code.innerText || '');
    if (!copied) {
      const range = document.createRange();
      range.selectNodeContents(code);
      getSelection().removeAllRanges();
      getSelection().addRange(range);
    }
    const lbl = btn.querySelector('[data-copy-txt]');
    if (!lbl) return;
    if (btn.copyTimer) clearTimeout(btn.copyTimer);
    const prev = btn.copyLabel ??= lbl.innerHTML;
    lbl.innerHTML = !copied ? '<span lang="en">Select &amp; copy</span><span lang="zh-CN">请手动复制</span>' : '<span lang="en">Copied</span><span lang="zh-CN">已复制</span>';
    btn.copyTimer = setTimeout(() => { lbl.innerHTML = prev; }, 1400);
  });
})();
