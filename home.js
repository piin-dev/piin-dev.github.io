const page = document.documentElement;
const get = id => document.getElementById(id);
const frame = get('heroDemoFrame');
const dark = matchMedia('(prefers-color-scheme: dark)');
const lang = () => page.lang === 'zh-CN' ? 'zh' : 'en';
const text = (en, zh) => lang() === 'zh' ? zh : en;
const theme = () => page.dataset.theme || (dark.matches ? 'dark' : 'light');
const tell = msg => frame.contentWindow?.postMessage(msg, location.origin);

let route = '#room/piik/main';
function selectRoute(hash) {
  if (!/^#(?:overview|room\/[\w%./-]+)$/.test(hash)) return;
  route = hash;
  for (const b of document.querySelectorAll('[data-stage]')) {
    b.setAttribute('aria-pressed', String(b.dataset.stage === hash));
  }
  get('stageFullLink').href = './demo/?theme=' + theme() + '&lang=' + lang() + hash;
}
window.addEventListener('message', e => {
  if (e.origin === location.origin && e.source === frame.contentWindow && e.data?.type === 'piin:route') {
    selectRoute(e.data.hash);
  }
});
for (const b of document.querySelectorAll('[data-stage]')) {
  b.onclick = () => {
    selectRoute(b.dataset.stage);
    tell({type: 'piin:nav', hash: route});
  };
}
frame.onload = () => {
  tell({type:'piin:theme', theme:theme()});
  tell({type:'piin:nav', hash:route});
};
function syncTheme() {
  const night = theme() === 'dark';
  const btn = get('themeToggle');
  btn.querySelector('use').setAttribute('href', night ? '#i-sun' : '#i-moon');
  const label = night ? text('Switch to light mode', '切换到浅色模式') : text('Switch to dark mode', '切换到深色模式');
  btn.setAttribute('aria-label', label);
  btn.title = label;
  tell({type: 'piin:theme', theme: theme()});
  selectRoute(route);
}
dark.addEventListener('change', syncTheme);
get('themeToggle').onclick = () => {
  page.dataset.theme = theme() === 'dark' ? 'light' : 'dark';
  localStorage.setItem('piin_site_theme', theme());
  syncTheme();
};

const path = 'https://raw.githubusercontent.com/piin-dev/piin/main/scripts/install.';
let mode = 'prompt';
let timer;
function renderCommand() {
  clearTimeout(timer);
  get('copy').lastElementChild.textContent = text('Copy','复制');
  const commands = {
    prompt: text('Read https://piin.dev/llms.txt and set up Piin locally. Verify that I can open the inbox.',
      '请阅读 https://piin.dev/llms.txt，在本机安装并启动 Piin，确认能打开收件箱。'),
    unix: 'curl -fsSL ' + path + 'sh | sh\npiin setup',
    win: 'irm ' + path + 'ps1 | iex\npiin setup'
  };
  get('command').textContent = commands[mode];
  get('target').textContent = {prompt:text('Paste in your coding assistant','粘贴到编程助手的对话中'), unix:'Terminal',win:'PowerShell'}[mode];
  for (const b of document.querySelectorAll('[data-command]')) {
    b.setAttribute('aria-pressed',String(b.dataset.command === mode));
  }
}
for (const b of document.querySelectorAll('[data-command]')) {
  b.onclick = () => { mode = b.dataset.command; renderCommand(); };
}
async function copyCommandText(txt) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    try { await navigator.clipboard.writeText(txt); return true; } catch (_) {}
  }
  const ta = document.createElement('textarea');
  ta.value = txt;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try { return document.execCommand('copy'); } catch { return false; }
  finally { ta.remove(); }
}
get('copy').onclick = async () => {
  const label = get('copy').lastElementChild;
  const copied = await copyCommandText(get('command').textContent);
  if (copied) {
    label.textContent = text('Copied', '已复制');
  } else {
    const range = document.createRange();
    range.selectNodeContents(get('command'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    label.textContent = text('Selected · copy manually', '已选中，请手动复制');
  }
  clearTimeout(timer);
  timer = setTimeout(renderCommand, 2400);
};
function syncLanguage() {
  document.title = text('Piin — One room for your AI agents', 'Piin — 多个 AI 助手的共享工作间');
  const langBtn = get('language');
  const langLabel = text('Switch to Chinese', '切换到英语');
  langBtn.setAttribute('aria-label', langLabel);
  langBtn.title = langLabel;
  get('views').setAttribute('aria-label', text('Demo views', '切换演示视图'));
  get('commands').setAttribute('aria-label', text('Installation method', '选择安装方式'));
  const next = frame.dataset.src + '?embed=1&theme=' + theme() + '&lang=' + lang() + route;
  if (frame.dataset.language !== lang()) {
    frame.dataset.language = lang();
    frame.src = next;
  }
  frame.title = text('Interactive Piin demo', 'Piin 交互演示');
  syncTheme();
  renderCommand();
}
get('language').onclick = () => {
  page.lang = lang() === 'en' ? 'zh-CN' : 'en';
  localStorage.setItem('piin_site_lang',page.lang);
  const url = new URL(location.href);
  url.searchParams.set('lang',lang());
  history.replaceState(null,'',url);
  syncLanguage();
};
syncLanguage();
