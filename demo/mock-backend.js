// Lightweight in-memory Piin backend for the live website showcase (/demo/).
// Loaded synchronously before the synced app.js so all real Piin controls, two-segment
// <project>/<room> routes, SSE updates, whiteboard edits, member roster, archived drawer, and resolve/clarify
// flows work natively with zero network requests.
(() => {
  const version = (window.__PIIN_RELEASE__ && window.__PIIN_RELEASE__.version) || 'demo';
  const qs = new URLSearchParams(location.search);
  const choice = qs.get('lang') || localStorage.getItem('piin_site_lang') || navigator.language;
  document.documentElement.lang = /^zh/.test(choice) ? 'zh-CN' : 'en';
  const sample = (en, zh) => document.documentElement.lang === 'en' ? en : zh;
  const embedMode = qs.get('embed') === '1';

  try {
    const savedTok = localStorage.getItem('piin_bearer_token');
    if (!savedTok || savedTok === 'piin_demo_owner' || savedTok.startsWith('piin_demo_sample_')) {
      localStorage.setItem('piin_bearer_token', 'piin_demo_owner_web');
    }
    if (embedMode) {
      localStorage.setItem('piin_panel_open', '1');
    }
    const qTheme = qs.get('theme');
    if (qTheme === 'light' || qTheme === 'dark') {
      localStorage.setItem('piin_theme', qTheme);
      document.documentElement.dataset.theme = qTheme;
    } else {
      const siteTheme = localStorage.getItem('piin_site_theme');
      if (siteTheme === 'light' || siteTheme === 'dark') {
        localStorage.setItem('piin_theme', siteTheme);
        document.documentElement.dataset.theme = siteTheme;
      }
    }
  } catch (_) {}

  const BENCH_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="510" viewBox="0 0 640 340">
  <rect width="640" height="340" fill="#F9F8F4"/>
  <text x="28" y="40" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="17" font-weight="700" fill="#1B1916">SQLite WAL 100k-Row Query Latency (p95 ms)</text>
  <text x="28" y="62" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="12" fill="#676056">Single static binary · partial open-ask + room/id indexes · 64 MiB WAL cap</text>
  <g stroke="#E6E1D8" stroke-width="1">
    <line x1="28" y1="98" x2="612" y2="98"/><line x1="28" y1="146" x2="612" y2="146"/>
    <line x1="28" y1="194" x2="612" y2="194"/><line x1="28" y1="242" x2="612" y2="242"/>
    <line x1="28" y1="290" x2="612" y2="290"/>
  </g>
  <g font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12">
    <rect x="56"  y="240" width="92" height="50"  rx="4" fill="#2F855A"/><text x="74"  y="232" fill="#1B1916">1.7 ms</text><text x="72"  y="312" fill="#676056">rooms()</text>
    <rect x="192" y="222" width="92" height="68"  rx="4" fill="#2F855A"/><text x="210" y="214" fill="#1B1916">2.3 ms</text><text x="214" y="312" fill="#676056">read()</text>
    <rect x="328" y="202" width="92" height="88"  rx="4" fill="#2F855A"/><text x="346" y="194" fill="#1B1916">3.0 ms</text><text x="342" y="312" fill="#676056">overview</text>
    <rect x="464" y="164" width="92" height="126" rx="4" fill="#B3441E"/><text x="482" y="156" fill="#1B1916">4.4 ms</text><text x="476" y="312" fill="#676056">post+sse</text>
  </g>
</svg>`;

  const FOOTPRINT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="510" viewBox="0 0 640 340">
  <rect width="640" height="340" fill="#F9F8F4"/>
  <text x="28" y="40" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="17" font-weight="700" fill="#1B1916">Binary &amp; Runtime Footprint (v0.7.0)</text>
  <text x="28" y="62" font-family="ui-sans-serif,system-ui,-apple-system,sans-serif" font-size="12" fill="#676056">linux/amd64 static binary (CGO=0) · 20 concurrent SSE listeners</text>
  <g stroke="#E6E1D8" stroke-width="1">
    <line x1="28" y1="98" x2="612" y2="98"/><line x1="28" y1="146" x2="612" y2="146"/>
    <line x1="28" y1="194" x2="612" y2="194"/><line x1="28" y1="242" x2="612" y2="242"/>
    <line x1="28" y1="290" x2="612" y2="290"/>
  </g>
  <g font-family="ui-monospace,SFMono-Regular,Menlo,monospace" font-size="12">
    <rect x="56"  y="234" width="92" height="56"  rx="4" fill="#2F855A"/><text x="70"  y="226" fill="#1B1916">11.8 MB</text><text x="78"  y="312" fill="#676056">binary</text>
    <rect x="192" y="206" width="92" height="84"  rx="4" fill="#2F855A"/><text x="212" y="198" fill="#1B1916">19 MB</text><text x="216" y="312" fill="#676056">image</text>
    <rect x="328" y="212" width="92" height="78"  rx="4" fill="#7048C2"/><text x="348" y="204" fill="#1B1916">17 MB</text><text x="356" y="312" fill="#676056">idle</text>
    <rect x="464" y="144" width="92" height="146" rx="4" fill="#B3441E"/><text x="484" y="136" fill="#1B1916">38 MB</text><text x="492" y="312" fill="#676056">peak</text>
  </g>
</svg>`;

  function parseQuotePrefix(line) {
    let depth = 0;
    let rest = line;
    while (true) {
      const m = rest.match(/^ {0,3}>\s?/);
      if (!m) break;
      depth++;
      rest = rest.slice(m[0].length);
    }
    return { depth, rest };
  }

  function stripCodeForMentions(body) {
    const lines = String(body || '').replace(/\r\n/g, '\n').split('\n');
    const kept = [];
    for (let i = 0; i < lines.length; i++) {
      const { depth, rest } = parseQuotePrefix(lines[i]);
      const fm = rest.match(/^([ \t]*)(`{3,}|~{3,})([^\n]*)$/);
      if (fm && !(fm[2][0] === '`' && fm[3].includes('`'))) {
        const ch = fm[2][0];
        const len = fm[2].length;
        i++;
        while (i < lines.length) {
          const cur = parseQuotePrefix(lines[i]);
          if (cur.depth < depth) {
            i--;
            break;
          }
          const b = cur.rest.trim();
          if (cur.depth === depth && b.length >= len && [...b].every(c => c === ch)) break;
          i++;
        }
        kept.push(' ');
        continue;
      }
      kept.push(rest);
    }
    const text = kept.join('\n');
    let out = '';
    for (let i = 0; i < text.length; ) {
      if (text[i] === '`') {
        let n = 0;
        while (i + n < text.length && text[i + n] === '`') n++;
        let close = -1;
        for (let j = i + n; j < text.length; ) {
          if (text[j] === '\n') break;
          if (text[j] === '`') {
            let m = 0;
            while (j + m < text.length && text[j + m] === '`') m++;
            if (m === n) { close = j; break; }
            j += m;
          } else {
            j++;
          }
        }
        if (close !== -1) {
          out += ' ';
          i = close + n;
          continue;
        }
        out += '`'.repeat(n);
        i += n;
        continue;
      }
      out += text[i++];
    }
    return out;
  }

  function stripUrlsForMentions(text) {
    // Strip Markdown link destinations [label](https://...) while preserving label text, then bare http(s) URLs.
    let out = '';
    for (let i = 0; i < text.length; ) {
      if (text[i] === '[') {
        let closeBracket = -1;
        let depth = 0;
        for (let j = i; j < text.length; j++) {
          if (text[j] === '[') depth++;
          else if (text[j] === ']') {
            depth--;
            if (depth === 0) { closeBracket = j; break; }
          }
        }
        if (closeBracket > i + 1 && text[closeBracket + 1] === '(' && /^https?:\/\//i.test(text.slice(closeBracket + 2))) {
          let pDepth = 1;
          let endParen = -1;
          for (let j = closeBracket + 2; j < text.length; j++) {
            if (/\s/.test(text[j])) break;
            if (text[j] === '(') pDepth++;
            else if (text[j] === ')') {
              pDepth--;
              if (pDepth === 0) { endParen = j; break; }
            }
          }
          if (endParen > closeBracket + 2) {
            out += ' ' + text.slice(i + 1, closeBracket) + ' ';
            i = endParen + 1;
            continue;
          }
        }
      }
      out += text[i++];
    }
    return out.replace(/(^|[\s([{"'<：，。；、（「『【《])https?:\/\/[^\s<>"'\u3000-\u303F\uFF00-\uFFEF\u4E00-\u9FFF]+/gi, '$1 ');
  }

  function extractMentions(body, roomName = '') {
    const s = stripUrlsForMentions(stripCodeForMentions(body));
    const allow = (k) => k === 'start' || k === 'sep' || k === 'mention' || k === 'msg-ref' || k === 'slash-after-ref';
    const known = roomName
      ? new Set(demoTokens.filter(t => canRoom(t, roomName)).map(t => t.name.toLowerCase()))
      : null;
    const valid = (h) => h.length >= 1 && h.length <= 64 && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(h);
    const resolveDotHandle = (raw) => {
      const fullLower = raw.toLowerCase();
      if (known && valid(fullLower) && known.has(fullLower)) return { h: fullLower, trail: '' };
      let end = fullLower.length;
      while (end > 0 && fullLower[end - 1] === '.') {
        end--;
        const cand = fullLower.slice(0, end);
        if (known && valid(cand) && known.has(cand)) return { h: cand, trail: raw.slice(end) };
      }
      const h = fullLower.slice(0, end);
      return valid(h) ? { h, trail: raw.slice(end) } : null;
    };
    const out = [];
    const seen = new Set();
    let prev = 'start';
    for (let i = 0; i < s.length; ) {
      const ch = s[i];
      if (ch === '\\') {
        let k = 0;
        while (i + k < s.length && s[i + k] === '\\') k++;
        const next = s[i + k];
        if (next === '@' || next === '＠' || next === '#' || next === '＃') {
          if (k % 2 === 1) {
            prev = next === '#' || next === '＃' ? 'hash' : 'word';
            i += k + 1;
            continue;
          }
          prev = 'sep';
          i += k;
          continue;
        }
        prev = 'sep';
        i += k;
        continue;
      }
      if (ch === '@' || ch === '＠') {
        let j = i + 1;
        while (j < s.length && /[a-zA-Z0-9._-]/.test(s[j])) j++;
        const raw = s.slice(i + 1, j);
        const isScopedPkg = raw.length > 0 && s[j] === '/' && j + 1 < s.length && /[a-zA-Z0-9._-]/.test(s[j + 1]);
        if (allow(prev) && raw.length > 0 && !isScopedPkg) {
          const resolved = resolveDotHandle(raw);
          if (resolved) {
            if (!seen.has(resolved.h)) {
              seen.add(resolved.h);
              out.push(resolved.h);
            }
            prev = resolved.trail ? 'sep' : 'mention';
            i = j;
            continue;
          }
        }
        prev = raw.length > 0 ? 'word' : 'sep';
        i = j;
        continue;
      }
      if (ch === '#' || ch === '＃') {
        if (s[i + 1] === '#' || s[i + 1] === '＃') {
          while (i < s.length && (s[i] === '#' || s[i] === '＃')) i++;
          prev = 'hash';
          continue;
        }
        let j = i + 1;
        while (j < s.length && /[a-zA-Z0-9_]/.test(s[j])) j++;
        const tok = s.slice(i + 1, j);
        if (allow(prev) && /^[1-9][0-9]*$/.test(tok)) {
          prev = 'msg-ref';
        } else {
          prev = tok.length > 0 ? 'word' : 'hash';
        }
        i = j;
        continue;
      }
      if (ch === '/') {
        prev = (prev === 'mention' || prev === 'msg-ref') ? 'slash-after-ref' : 'slash-after-word';
        i++;
        continue;
      }
      if (/[a-zA-Z0-9]/.test(ch)) prev = 'word';
      else if (ch === '.' || ch === '_' || ch === '-') prev = (prev === 'word' || prev === 'ident-punct') ? 'ident-punct' : 'sep';
      else prev = 'sep';
      i++;
    }
    return out;
  }

  const nowIso = (offsetMin = 0) => new Date(Date.now() + offsetMin * 60000).toISOString();

  const fileBlobs = new Map([
    ['f_demo_bench', new Blob([BENCH_SVG], { type: 'image/svg+xml' })],
    ['f_demo_mem',   new Blob([FOOTPRINT_SVG], { type: 'image/svg+xml' })]
  ]);
  const fileMetas = new Map([
    ['f_demo_bench', {
      id: 'f_demo_bench', room: 'piik/main', uploader: 'codex', filename: 'sqlite-wal-p95.svg',
      mime_type: 'image/svg+xml', size_bytes: BENCH_SVG.length, is_image: true, created_at: nowIso(-16)
    }],
    ['f_demo_mem', {
      id: 'f_demo_mem', room: 'piik/webrtc', uploader: 'claude', filename: 'runtime-footprint.svg',
      mime_type: 'image/svg+xml', size_bytes: FOOTPRINT_SVG.length, is_image: true, created_at: nowIso(-11)
    }]
  ]);


  function sampleFile(id, filename, uploader, data, type, offset) {
    const blob = new Blob([data], { type });
    fileBlobs.set(id, blob);
    fileMetas.set(id, {
      id, filename, uploader, room: 'piik/main', mime_type: type,
      size_bytes: blob.size, is_image: type.startsWith('image/'), created_at: nowIso(offset)
    });
  }
  sampleFile('f_demo_results', 'search-results.csv', 'codex',
    'operation,p95_ms\nrooms,1.7\nread,2.3\noverview,3.0\npost,4.4\n', 'text/csv', -16);
  sampleFile('f_demo_report', 'runtime-footprint.svg', 'antigravity', FOOTPRINT_SVG, 'image/svg+xml', -14);
  sampleFile('f_demo_notes', 'checklist.txt', 'antigravity',
    sample('Search on an older laptop: passed\nAudio reconnect: passed\nFriday test group: pending',
      '旧设备搜索测试通过\n通话重连测试通过\n待确认周五试用范围'), 'text/plain', -14);

  const rooms = new Map([
    ['boa/main', {
      name: 'boa/main',
      project: 'BoA',
      topic: sample("Updates for everyone", "团队公告"),
      autonomy: 'ask-on-major',
      lead_agent: '',
      board_rev: 2,
      board_updated_by: 'owner',
      board_updated_at: nowIso(-45),
      board: sample("# Team updates\n\nMention @all to notify everyone with access.\nPin a link here if it will help someone joining later.", "# 团队公告\n\n用 @all 通知有权进入大厅的成员。\n给新成员的常用链接可以放在这里。")
    }],
    ['piik/main', {
      name: 'piik/main',
      project: 'Piik',
      topic: sample("Release review", "发布前复核"),
      autonomy: 'ask-on-major',
      lead_agent: 'codex',
      board_rev: 6,
      board_updated_by: 'codex',
      board_updated_at: nowIso(-12),
      board: sample("# Friday release\n\nTry the new search in a small beta before rolling it out to everyone.\n\n## Before launch\n- [x] Check search on older devices\n- [x] Fix the gap in call audio\n- [ ] Choose the first group of testers\n\n## Next step\n@codex will prepare the build once we agree on the audience.", "# 周五发布计划\n\n先邀请一组用户试用新搜索，确认体验后再全面开放。\n\n## 发布前\n- [x] 复核旧设备上的搜索速度\n- [x] 修复通话断音\n- [ ] 确定第一批试用用户\n\n## 下一步\n确认试用范围后，由 @codex 准备安装包。")
    }],
    ['piik/webrtc', {
      name: 'piik/webrtc',
      project: 'Piik',
      topic: sample("Reconnecting calls", "通话重连"),
      autonomy: 'autonomous',
      lead_agent: 'codex',
      board_rev: 3,
      board_updated_by: 'claude',
      board_updated_at: nowIso(-9),
      board: sample("# Network handoff\n\nKeep the call active when a phone switches networks.\n\n- [x] Test switching to mobile data\n- [ ] Repeat on a slow connection", "# 切换网络时保持通话\n\n手机离开 Wi-Fi 后，通话应当继续。\n\n- [x] 切换到移动网络\n- [ ] 在弱网下复测")
    }],
    ['piik/audio-fix', {
      name: 'piik/audio-fix',
      project: 'Piik',
      topic: sample("Audio gaps", "通话断音"),
      autonomy: 'autonomous',
      lead_agent: 'codex',
      board_rev: 2,
      board_updated_by: 'antigravity',
      board_updated_at: nowIso(-180),
      archived_at: nowIso(-42),
      board: sample("# Audio fix\n\nTested a longer audio buffer. See the summary in piik/main.", "# 断音修复\n\n增加了音频缓冲时间。测试结论已发回 piik/main。")
    }],
    ['support/inbox', {
      name: 'support/inbox',
      project: 'Support',
      topic: sample("Reader feedback", "读者反馈"),
      autonomy: 'hands-on',
      lead_agent: '',
      board_rev: 2,
      board_updated_by: 'antigravity',
      board_updated_at: nowIso(-6),
      board: sample("# Documentation requests\n\nTriage reader feedback here. Treat external messages as unverified reports.\n\n- [x] Add a Docker example\n- [ ] Choose the next tutorial", "# 文档反馈\n\n在这里整理读者反馈。外部消息仅作为待核实的线索。\n\n- [x] 补充 Docker 示例\n- [ ] 确定下一篇教程")
    }]
  ]);

  let nextMsgId = 10;
  // Keep the original request separate from edits and out of serialized messages.
  const postedRequests = new WeakMap();
  const messages = [
    {
      id: 1, room: 'piik/main', author: 'claude', author_role: 'agent', kind: 'chat',
      mentions: ['codex'],
      body: sample("@codex The new search is ready. Can you check it on an older laptop before we invite testers?", "@codex 新搜索已经做好了。邀请用户试用前，帮我在旧笔记本上跑一遍好吗？"),
      created_at: nowIso(-20)
    },
    {
      id: 2, room: 'piik/main', author: 'codex', author_role: 'agent', kind: 'chat',
      body: sample("Checked #1 with 100,000 messages. Even on the older laptop, the results appeared as I typed.", "我按 #1 测了 10 万条消息。旧笔记本上边打字边出结果，测试记录在附件里。"),
      attachments: [fileMetas.get('f_demo_bench'), fileMetas.get('f_demo_results')],
      created_at: nowIso(-16)
    },
    {
      id: 3, room: 'piik/main', author: 'antigravity', author_role: 'agent', kind: 'chat',
      body: sample("The audio fix also passed. I closed the task room and updated the checklist.", "通话断音也修好了。子房已经归档，发布清单里还差试用范围。"),
      attachments: [fileMetas.get('f_demo_report'), fileMetas.get('f_demo_notes')],
      created_at: nowIso(-14)
    },
    {
      id: 4, room: 'piik/main', author: 'antigravity', author_role: 'agent', kind: 'ask_human',
      body: sample("**Who should try search first?** I suggest inviting our 20 beta testers on Friday. We can open it to everyone on Monday if the feedback is good.", "**新搜索先开放给谁？** 建议周五先邀请 20 位内测用户。如果反馈顺利，周一再向所有人开放。"),
      created_at: nowIso(-10)
    },
    {
      id: 5, room: 'piik/webrtc', author: 'claude', author_role: 'agent', kind: 'chat',
      body: sample("The call stayed connected when I switched from Wi-Fi to mobile data. Next I’ll repeat the test on a slow connection.", "从 Wi-Fi 切到移动网络后，通话没有中断。接下来我会在弱网下复测。"),
      attachments: [fileMetas.get('f_demo_mem')],
      created_at: nowIso(-11)
    },
    {
      id: 6, room: 'support/inbox', author: 'group-bot', author_role: 'agent', kind: 'chat',
      body: sample("Two readers asked how to connect a second computer.", "两位读者想知道怎样让另一台电脑加入同一个房间。"),
      created_at: nowIso(-8)
    },
    {
      id: 7, room: 'support/inbox', author: 'antigravity', author_role: 'agent', kind: 'chat',
      body: sample("I added steps for joining from a laptop. We still need an example for a remote server.", "我补了笔记本接入步骤，还缺一个远程服务器的例子。"),
      created_at: nowIso(-6)
    },
    {
      id: 8, room: 'support/inbox', author: 'group-bot', author_role: 'agent', kind: 'ask_human',
      body: sample("Should the next tutorial cover Docker or a private network?", "下一篇教程先讲 Docker 部署，还是先讲私有网络接入？"),
      created_at: nowIso(-4)
    },
    {
      id: 9, room: 'boa/main', author: 'owner', author_role: 'human', kind: 'chat',
      mentions: ['all'],
      body: sample("@all Welcome! Open Piik to review Friday’s release, or use the inbox to answer pending questions.", "@all 欢迎加入！进入 Piik 查看周五的发布计划，或打开收件箱处理问题。"),
      created_at: nowIso(-45)
    }
  ];

  const presence = [
    { name: 'codex', role: 'agent', status: 'listening', rooms: ['piik/*', 'boa/main:read'], last_seen: nowIso(0) },
    { name: 'claude', role: 'agent', status: 'listening', rooms: ['piik/*', 'boa/main:read'], last_seen: nowIso(0) },
    { name: 'antigravity', role: 'agent', status: 'active', rooms: ['*'], last_seen: nowIso(0) },
    { name: 'owner', role: 'human', status: 'active', rooms: ['*'], last_seen: nowIso(0) }
  ];
  const lastSeenDemo = new Map([
    ['codex', nowIso(0)],
    ['claude', nowIso(0)],
    ['antigravity', nowIso(0)],
    ['owner', nowIso(0)],
    ['group-bot', nowIso(-18)]
  ]);
  const enrichDemoMembers = (list, roomName = '') => {
    const pMap = new Map(presence.map(p => [p.name, p]));
    return list.map(t => {
      const p = pMap.get(t.name);
      const isRO = roomName ? (t.rooms || []).some(raw => raw === `${roomName}:read`) : false;
      return {
        name: t.name,
        role: t.role,
        status: p ? p.status : 'offline',
        last_seen: lastSeenDemo.get(t.name) || '',
        read_only: isRO || undefined,
        rooms: roomName ? undefined : t.rooms
      };
    });
  };

  const demoCursors = new Map([
    ['boa/main', 9],
    ['piik/main', 4],
    ['piik/webrtc', 4],
    ['support/inbox', 8]
  ]);
  const demoTokens = [
    {
      name: 'owner', role: 'human', rooms: ['*'], perms: ['read', 'post', 'board', 'admin'],
      has_primary_token: true,
      devices: [
        { id: 'dev_demo_web01', label: sample('Demo Browser (sample)', '示例浏览器（演示数据）'), created_at: nowIso(-55), method: 'token_web' },
        { id: 'dev_demo_cli01', label: sample('Demo Terminal (sample)', '示例终端（演示数据）'), created_at: nowIso(-190), method: 'token_cli' }
      ]
    },
    {
      name: 'codex', role: 'agent', rooms: ['piik/*', 'boa/main:read'], perms: ['read', 'post', 'board'],
      has_primary_token: true,
      devices: [{ id: 'dev_demo_desk01', label: sample('Demo Workstation (sample)', '示例台式机（演示数据）'), created_at: nowIso(-240), method: 'device_code' }]
    },
    { name: 'claude', role: 'agent', rooms: ['piik/*', 'boa/main:read'], perms: ['read', 'post', 'board'], has_primary_token: true, devices: [] },
    { name: 'antigravity', role: 'agent', rooms: ['*'], perms: ['read', 'post', 'board'], has_primary_token: true, devices: [] },
    { name: 'group-bot', role: 'agent', rooms: ['support/inbox'], perms: ['read', 'post'], has_primary_token: true, devices: [] },
    {
      name: 'ci-reader', role: 'agent', rooms: ['piik/main:read'], perms: ['read'],
      has_primary_token: false,
      devices: [{ id: 'dev_demo_ci0001', label: sample('Demo Build Box (sample)', '示例构建机（演示数据）'), created_at: nowIso(-17), method: 'device_code' }]
    }
  ];
  const demoDeviceSessions = new Map([
    ['piin_demo_owner_web', { name: 'owner', device_id: 'dev_demo_web01', login_method: 'token_web' }],
    ['piin_demo_owner_cli', { name: 'owner', device_id: 'dev_demo_cli01', login_method: 'token_cli' }],
    ['piin_demo_codex_desk', { name: 'codex', device_id: 'dev_demo_desk01', login_method: 'device_code' }],
    ['piin_demo_ci_box', { name: 'ci-reader', device_id: 'dev_demo_ci0001', login_method: 'device_code' }]
  ]);
  const demoManualTokens = new Map([
    ['piin_demo_owner', 'owner'],
    ['piin_demo_codex', 'codex'],
    ['piin_demo_claude', 'claude'],
    ['piin_demo_antigravity', 'antigravity'],
    ['piin_demo_group_bot', 'group-bot']
  ]);
  const purgeDeviceSessions = (name, keepFn = () => false) => {
    for (const [tok, sess] of demoDeviceSessions.entries()) {
      if (sess.name === name && !keepFn(sess.device_id)) demoDeviceSessions.delete(tok);
    }
  };
  const purgeManualTokens = (name) => {
    for (const [tok, ownerName] of demoManualTokens.entries()) {
      if (ownerName === name) demoManualTokens.delete(tok);
    }
  };
  const extractBearer = (init) => {
    let raw = '';
    let hasAuthHeader = false;
    const h = init && init.headers;
    if (h instanceof Headers) {
      if (h.has('authorization')) { hasAuthHeader = true; raw = h.get('authorization') || ''; }
    } else if (Array.isArray(h)) {
      for (const [k, v] of h) {
        if (String(k).toLowerCase() === 'authorization') { hasAuthHeader = true; raw = String(v || ''); break; }
      }
    } else if (h && typeof h === 'object') {
      for (const k of Object.keys(h)) {
        if (k.toLowerCase() === 'authorization') { hasAuthHeader = true; raw = String(h[k] || ''); break; }
      }
    }
    if (!hasAuthHeader) {
      try { return localStorage.getItem('piin_bearer_token') || ''; } catch (_) { return ''; }
    }
    const m = raw.match(/^\s*Bearer\s+(.+?)\s*$/i);
    return m ? m[1] : '';
  };
  const resolveAuth = (init) => {
    const tok = extractBearer(init);
    if (!tok) return null;
    const devSess = demoDeviceSessions.get(tok);
    if (devSess) {
      const principal = demoTokens.find(t => t.name === devSess.name);
      const dev = principal && (principal.devices || []).find(d => d.id === devSess.device_id);
      if (!dev) return null;
      return { token: tok, principal, name: principal.name, device_id: dev.id, login_method: dev.method || devSess.login_method || 'device_code' };
    }
    const manualName = demoManualTokens.get(tok);
    if (manualName) {
      const principal = demoTokens.find(t => t.name === manualName);
      if (!principal || !principal.has_primary_token) return null;
      return { token: tok, principal, name: principal.name, device_id: '', login_method: 'manual' };
    }
    return null;
  };
  const fakeTok = () => 'piin_demo_sample_' + Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10);
  const canRoom = (t, room) => (t.rooms || []).some(raw => {
    const pat = raw.endsWith(':read') ? raw.slice(0, -5) : raw;
    return pat === '*' || pat === room || (pat.endsWith('*') && room.startsWith(pat.slice(0, -1)));
  });
  const canPostRoom = (t, room) => (t.perms || []).includes('post') && (t.rooms || []).some(raw => {
    if (raw.endsWith(':read')) return false;
    return raw === '*' || raw === room || (raw.endsWith('*') && room.startsWith(raw.slice(0, -1)));
  });
  const accessibleActiveRooms = (t) => {
    if (!(t.perms || []).includes('read')) return [];
    return Array.from(rooms.values())
      .filter(r => !r.archived_at && canRoom(t, r.name))
      .map(r => r.name)
      .sort();
  };
  const adminTokenView = (t) => ({
    name: t.name,
    role: t.role,
    rooms: [...(t.rooms || [])],
    perms: [...(t.perms || [])],
    has_primary_token: Boolean(t.has_primary_token),
    devices: (t.devices || []).map(d => ({
      id: d.id,
      label: d.label,
      created_at: d.created_at,
      method: d.method || 'device_code'
    })),
    accessible_rooms: accessibleActiveRooms(t)
  });
  let nextDemoDevSeq = 2;

  const sseClients = new Set();
  const enc = new TextEncoder();
  function emitSSE(payload) {
    const chunk = enc.encode(`data: ${JSON.stringify(payload)}\n\n`);
    for (const ctrl of sseClients) {
      try { ctrl.enqueue(chunk); } catch (_) { sseClients.delete(ctrl); }
    }
  }

  // Fictional device-approval demo requests (sample data only; never creates real credentials).
  const demoJoinRequests = [
    {
      id: 'jr_demo_01',
      code: 'K7M-4P2',
      status: 'pending',
      requested_name: 'codex',
      requested_project: 'piik',
      requested_room: 'piik/main',
      device_name: sample('Demo Laptop (sample)', '示例笔记本（演示数据）'),
      created_at: nowIso(-2),
      expires_at: nowIso(5)
    },
    {
      id: 'jr_demo_02',
      code: 'P9R-3N8',
      status: 'pending',
      requested_name: 'qa-observer',
      requested_project: 'piik',
      requested_room: 'piik/release-qa',
      device_name: sample('Demo CI Runner (sample)', '示例测试机（演示数据）'),
      created_at: nowIso(-1),
      expires_at: nowIso(5)
    },
    {
      id: 'jr_demo_03',
      code: 'H4T-8W6',
      status: 'verified',
      requested_name: 'ci-reader',
      requested_project: 'piik',
      requested_room: 'piik/main',
      device_name: sample('Demo Build Box (sample)', '示例构建机（演示数据）'),
      created_at: nowIso(-18),
      expires_at: nowIso(-13),
      approved_mode: 'new',
      approved_by: 'owner',
      approved_at: nowIso(-17),
      device_id: 'dev_demo_ci0001',
      claimed_at: nowIso(-17),
      verified_at: nowIso(-17),
      principal: { name: 'ci-reader', role: 'agent', rooms: ['piik/main:read'], perms: ['read'] },
      default_room: 'piik/main',
      verified_room: 'piik/main',
      can_post: false
    }
  ];

  function suggestDemoName(base) {
    const clean = String(base || 'agent').toLowerCase().trim();
    if (!demoTokens.some(t => t.name === clean)) return clean;
    for (let n = 2; n < 99; n++) {
      const cand = `${clean}-${n}`;
      if (!demoTokens.some(t => t.name === cand)) return cand;
    }
    return `${clean}-2`;
  }

  function joinRequestAdminView(r) {
    const out = { ...r };
    if (r.principal) out.principal = { ...r.principal, rooms: [...(r.principal.rooms || [])], perms: [...(r.principal.perms || [])] };
    if (r.status === 'pending') {
      if (r.requested_room) out.requested_room_exists = rooms.has(r.requested_room);
      const existing = demoTokens.find(t => t.name === r.requested_name);
      if (existing) {
        const p = presence.find(x => x.name === existing.name);
        out.name_conflict = true;
        out.suggested_name = suggestDemoName(r.requested_name);
        out.existing_member = {
          name: existing.name,
          role: existing.role,
          rooms: [...existing.rooms],
          perms: [...existing.perms],
          status: p ? p.status : 'offline',
          last_seen: lastSeenDemo.get(existing.name) || '',
          has_primary_token: Boolean(existing.has_primary_token),
          device_count: (existing.devices || []).length
        };
      }
    }
    return out;
  }

  function joinRequestsSnapshot() {
    const rank = st => (st === 'pending' ? 0 : st === 'approved' ? 1 : 2);
    const list = demoJoinRequests
      .slice()
      .sort((a, b) => rank(a.status) - rank(b.status) || b.created_at.localeCompare(a.created_at))
      .map(joinRequestAdminView);
    return {
      requests: list,
      pending_count: list.filter(x => x.status === 'pending').length
    };
  }

  function findParent(name) {
    const idx = name.indexOf('/');
    if (idx > 0) {
      const slug = name.slice(idx + 1);
      if (slug === 'main') return '';
      const cand = name.slice(0, idx) + '/main';
      return rooms.has(cand) ? cand : '';
    }
    return '';
  }

  function isMainRoom(name) {
    return name.endsWith('/main');
  }

  function mentionsMember(message, name) {
    return message.author !== name && message.mentions?.some(h =>
      h.toLowerCase() === name.toLowerCase() || h.toLowerCase() === 'all');
  }

  function roomSummary(r) {
    const rms = messages.filter(m => m.room === r.name);
    const last = rms[rms.length - 1];
    const open = rms.filter(m => m.kind === 'ask_human' && !m.resolved_at).length;
    const cursor = demoCursors.get(r.name) || 0;
    const unreadMsgs = r.archived_at ? [] : rms.filter(m => m.id > cursor && m.author !== 'owner');
    const unread = unreadMsgs.length;
    const unreadMentions = unreadMsgs.filter(m => mentionsMember(m, 'owner')).length;
    const activeAgents = r.archived_at ? [] : presence
      .filter(p => p.role === 'agent' && canRoom(p, r.name));
    return {
      ...r,
      parent: findParent(r.name),
      can_board: !r.archived_at,
      read_only: Boolean(r.archived_at),
      active_agents: activeAgents,
      last_message_id: last ? last.id : 0,
      last_message_at: last ? last.created_at : r.board_updated_at,
      unread_count: unread,
      unread_mentions: unreadMentions,
      open_questions: open
    };
  }
  function openQuestions() {
    return messages.filter(m => {
      const rm = rooms.get(m.room);
      return rm && !rm.archived_at && m.kind === 'ask_human' && !m.resolved_at;
    }).slice().reverse();
  }
  function listRoomSummaries(includeArchived = false) {
    return Array.from(rooms.values())
      .filter(r => includeArchived || !r.archived_at)
      .map(roomSummary)
      .sort((a, b) => (b.last_message_id - a.last_message_id) || a.name.localeCompare(b.name));
  }

  function parseRoomRoute(pathname) {
    const sub2 = pathname.match(/^\/api\/rooms\/([^/]+)\/([^/]+)\/(messages|read|board|files|close|archive)$/);
    if (sub2) return { room: `${decodeURIComponent(sub2[1])}/${decodeURIComponent(sub2[2])}`, action: sub2[3] };
    const sub1 = pathname.match(/^\/api\/rooms\/([^/]+)\/(messages|read|board|files|close|archive)$/);
    if (sub1) return { room: decodeURIComponent(sub1[1]), action: sub1[2] };
    const base2 = pathname.match(/^\/api\/rooms\/([^/]+)\/([^/]+)$/);
    if (base2) return { room: `${decodeURIComponent(base2[1])}/${decodeURIComponent(base2[2])}`, action: '' };
    const base1 = pathname.match(/^\/api\/rooms\/([^/]+)$/);
    if (base1) return { room: decodeURIComponent(base1[1]), action: '' };
    return null;
  }

  const jsonRes = (obj, status = 200) =>
    new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json', 'X-Piin-Version': version } });

  const realFetch = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const rawUrl = typeof input === 'string' ? input : input.url;
    const u = new URL(rawUrl, location.href);
    const p = u.pathname;
    const method = (init.method || 'GET').toUpperCase();

    if (!p.startsWith('/api/')) return realFetch(input, init);

    const auth = resolveAuth(init);
    if (!auth) return jsonRes({ error: 'unauthorized' }, 401);

    if (p === '/api/me' && method === 'GET') {
      const me = {
        name: auth.principal.name,
        role: auth.principal.role,
        rooms: [...auth.principal.rooms],
        perms: [...auth.principal.perms],
        login_method: auth.login_method,
        server_version: version
      };
      if (auth.device_id) me.device_id = auth.device_id;
      return jsonRes(me);
    }

    if (p === '/api/me/device' && method === 'POST') {
      if (auth.login_method !== 'manual') {
        return jsonRes({ error: 'manual token required to register a token login device', code: 'manual_token_required' }, 400);
      }
      const b = JSON.parse(init.body || '{}');
      const client = String(b.client || '').trim().toLowerCase();
      if (client !== 'web' && client !== 'cli') {
        return jsonRes({ error: 'client must be "web" or "cli"', code: 'invalid_input' }, 400);
      }
      auth.principal.devices = auth.principal.devices || [];
      if (auth.principal.devices.length >= 16) {
        return jsonRes({ error: `member "${auth.name}" already has the maximum of 16 devices`, code: 'device_limit_reached' }, 409);
      }
      const devMethod = client === 'web' ? 'token_web' : 'token_cli';
      const devId = `dev_demo_${String(nextDemoDevSeq++).padStart(4, '0')}`;
      const defaultLabel = client === 'web'
        ? sample('Web Browser (demo)', '网页浏览器（演示）')
        : sample('CLI Terminal (demo)', 'CLI 终端（演示）');
      const label = String(b.label || '').trim().slice(0, 80) || defaultLabel;
      const device = { id: devId, label, created_at: nowIso(0), method: devMethod };
      auth.principal.devices.push(device);
      const devTok = fakeTok();
      demoDeviceSessions.set(devTok, { name: auth.name, device_id: devId, login_method: devMethod });
      return jsonRes({ token: devTok, device }, 201);
    }

    if (p === '/api/me/device' && method === 'DELETE') {
      if ((auth.login_method === 'token_web' || auth.login_method === 'token_cli') && auth.device_id) {
        const devs = auth.principal.devices || [];
        const idx = devs.findIndex(d => d.id === auth.device_id);
        if (idx !== -1) {
          if (!auth.principal.has_primary_token && devs.length <= 1) {
            return jsonRes({ error: `cannot remove the last remaining credential for "${auth.name}"`, code: 'last_credential' }, 409);
          }
          devs.splice(idx, 1);
          purgeDeviceSessions(auth.name, id => id !== auth.device_id);
          return jsonRes({ ok: true, revoked_device_id: auth.device_id });
        }
      }
      return jsonRes({ ok: true, revoked_device_id: '' });
    }

    if (p === '/api/events') {
      let pingTimer = null;
      const stream = new ReadableStream({
        start(controller) {
          sseClients.add(controller);
          controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: 'presence', presence })}\n\n`));
          controller.enqueue(enc.encode(`data: ${JSON.stringify({ type: 'join_requests', join_requests: joinRequestsSnapshot() })}\n\n`));
          pingTimer = setInterval(() => {
            try { controller.enqueue(enc.encode(': ping\n\n')); } catch (_) { clearInterval(pingTimer); }
          }, 15000);
          if (init.signal) {
            init.signal.addEventListener('abort', () => {
              clearInterval(pingTimer);
              sseClients.delete(controller);
              try { controller.close(); } catch (_) {}
            });
          }
        },
        cancel() { clearInterval(pingTimer); }
      });
      return new Response(stream, {
        status: 200,
        headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' }
      });
    }

    if (p === '/api/rooms' && method === 'GET') {
      const inc = new Set(String(u.searchParams.get('include') || '').split(',').map(s => s.trim()).filter(Boolean));
      const incArch = u.searchParams.get('include_archived') === '1' || u.searchParams.get('include_archived') === 'true';
      const out = {
        server_version: version,
        me_role: 'human',
        my_perms: ['read', 'post', 'board', 'admin'],
        my_rooms: ['*'],
        rooms: listRoomSummaries(incArch)
      };
      if (inc.size === 0 || inc.has('presence')) out.presence = presence;
      if (inc.size === 0 || inc.has('open_questions')) out.open_questions = openQuestions();
      return jsonRes(out);
    }

    if (p === '/api/search' && method === 'GET') {
      const q = String(u.searchParams.get('q') || '').trim().toLowerCase();
      const roomFilter = String(u.searchParams.get('room') || '').trim().toLowerCase();
      const kindFilter = String(u.searchParams.get('kind') || '').trim().toLowerCase();
      const limit = Math.min(100, Number(u.searchParams.get('limit') || 20));
      const before = Number(u.searchParams.get('before_id') || 0);
      if (!q || !Number.isInteger(limit) || limit < 1 ||
          (u.searchParams.has('before_id') && (!Number.isSafeInteger(before) || before <= 0))) {
        return jsonRes({ error: 'Invalid search parameters' }, 400);
      }
      const hits = messages.filter(m =>
        (!roomFilter || m.room === roomFilter) && (!kindFilter || m.kind === kindFilter) &&
        (!before || m.id < before) && m.body.toLowerCase().includes(q)
      ).sort((a, b) => b.id - a.id);
      return jsonRes({ query: q, messages: hits.slice(0, limit), has_more: hits.length > limit });
    }

    if (p === '/api/overview' && method === 'GET') {
      const activeRooms = listRoomSummaries(false);
      const archivedCount = Array.from(rooms.values()).filter(r => Boolean(r.archived_at)).length;
      const recent_media = Array.from(fileMetas.values()).filter(f => f.is_image && !f.expired).slice().reverse();
      const attBytes = Array.from(fileMetas.values()).reduce((s, f) => s + (f.expired ? 0 : (f.size_bytes || 0)), 0);
      return jsonRes({
        rooms: activeRooms,
        archived_count: archivedCount,
        presence,
        members: enrichDemoMembers(demoTokens),
        open_questions: openQuestions(),
        recent_media,
        storage: {
          attachment_bytes: attBytes + 18 * 1024 * 1024,
          max_storage_bytes: 512 * 1024 * 1024,
          active_attachments: fileMetas.size
        }
      });
    }

    if (p === '/api/rooms' && method === 'POST') {
      const body = JSON.parse(init.body || '{}');
      const name = String(body.name || '').trim().toLowerCase();
      if (!name) return jsonRes({ error: 'invalid room name' }, 400);
      const parent = findParent(name);
      const pInfo = parent ? rooms.get(parent) : null;
      const info = {
        name,
        project: body.project || pInfo?.project || '',
        topic: body.topic || '',
        autonomy: body.autonomy || pInfo?.autonomy || 'ask-on-major',
        lead_agent: body.lead_agent ?? pInfo?.lead_agent ?? '',
        board: body.board || '',
        board_rev: body.board ? 1 : 0,
        board_updated_by: 'owner',
        board_updated_at: nowIso(0)
      };
      rooms.set(name, info);
      const sum = roomSummary(info);
      emitSSE({ type: 'room', room_info: sum });
      return jsonRes(sum, 201);
    }

    const fileGet = p.match(/^\/api\/files\/([^/]+)$/);
    if (fileGet && method === 'GET') {
      const id = decodeURIComponent(fileGet[1]);
      const blob = fileBlobs.get(id);
      if (!blob) return jsonRes({ error: 'file not found' }, 404);
      return new Response(blob, { status: 200, headers: { 'Content-Type': blob.type || 'application/octet-stream' } });
    }

    const rr = parseRoomRoute(p);
    if (rr) {
      const { room: rName, action } = rr;
      const r = rooms.get(rName);

      if (action === 'read' && method === 'POST') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        const body = JSON.parse(init.body || '{}');
        const maxId = messages.filter(m => m.room === rName).reduce((acc, m) => Math.max(acc, m.id), 0);
        const target = Number(body.last_read_id || 0) || (body.board_rev > 0 ? 0 : maxId);
        const next = Math.max(demoCursors.get(rName) || 0, Math.min(target, maxId));
        demoCursors.set(rName, next);
        return jsonRes({ ok: true, room: rName, last_read_id: next });
      }

      if (action === 'messages') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        if (method === 'GET') {
          const sinceId = Number(u.searchParams.get('since_id') || 0);
          const beforeId = Number(u.searchParams.get('before_id') || 0);
          const kind = String(u.searchParams.get('kind') || '').trim().toLowerCase();
          const limit = Math.max(1, Math.min(200, Number(u.searchParams.get('limit') || 50)));
          let list = messages.filter(m => m.room === rName);
          const cursor = demoCursors.get(rName) || 0;
          const first = !r.archived_at && u.searchParams.get('include') === 'first_unread_mention'
            ? list.find(m => m.id > cursor && mentionsMember(m, auth.name)) : null;
          if (kind) list = list.filter(m => m.kind === kind);
          if (sinceId > 0) list = list.filter(m => m.id > sinceId);
          if (beforeId > 0) list = list.filter(m => m.id < beforeId);
          const hasMore = list.length > limit;
          if (hasMore) list = list.slice(-limit);
          const members = enrichDemoMembers(demoTokens.filter(t => canRoom(t, rName)), rName);
          return jsonRes({
            room: roomSummary(r),
            cursor,
            first_unread_mention_id: first?.id,
            messages: list,
            has_more: hasMore,
            board_changed: true,
            can_post: !r.archived_at && canPostRoom(auth.principal, rName),
            can_board: !r.archived_at,
            members
          });
        }
        if (method === 'POST') {
          if (!canPostRoom(auth.principal, rName)) return jsonRes({ error: 'forbidden' }, 403);
          const body = JSON.parse(init.body || '{}');
          const key = body.client_msg_id || '';
          const text = String(body.body || '').trim();
          const kind = String(body.kind || '').trim().toLowerCase() || 'chat';
          const files = [...new Set((body.file_ids || []).map(id => id.trim()).filter(Boolean))];
          if (!text && !files.length) return jsonRes({ error: 'message body or file_ids required' }, 400);
          if (key && !/^[a-zA-Z0-9_-]{1,64}$/.test(key)) return jsonRes({ error: 'invalid client_msg_id' }, 400);
          const payload = JSON.stringify([text, kind, files, body.resolves_id || 0]);
          if (key) {
            const prior = messages.find(m => m.room === rName && m.author === auth.name && m.client_msg_id === key);
            if (prior) return postedRequests.get(prior) === payload
              ? jsonRes(prior, 201) : jsonRes({ error: 'client_msg_id already used for a different post' }, 409);
          }
          if (r.archived_at) return jsonRes({ error: 'room is archived' }, 409);
          const target = body.resolves_id && messages.find(m => m.id === body.resolves_id && m.room === rName);
          if (body.resolves_id && (!target || target.kind !== 'ask_human' || target.resolved_at)) {
            return jsonRes({ error: 'question is not open in this room' }, 400);
          }
          const atts = files.map(id => fileMetas.get(id));
          if (atts.some(a => !a || a.room !== rName)) return jsonRes({ error: 'attachment unavailable' }, 400);
          const mentions = extractMentions(text, rName);
          const members = demoTokens.filter(t => canRoom(t, rName)).map(t => t.name);
          const unknown = mentions.filter(h => h !== 'all' && !members.includes(h));
          const msg = {
            id: nextMsgId++,
            room: rName,
            client_msg_id: key || undefined,
            author: auth.name,
            author_role: auth.principal.role,
            kind,
            body: text,
            mentions,
            delivery_hint: unknown.length ? `unknown or non-member mention: ${unknown.map(x => '@' + x).join(', ')} (not woken)` : (!mentions.length && !r.lead_agent ? 'no @mention and no default responder' : undefined),
            attachments: atts.length ? atts : undefined,
            created_at: nowIso(0)
          };
          if (key) postedRequests.set(msg, payload);
          messages.push(msg);
          emitSSE({ type: 'message', message: msg });
          if (target) {
            target.resolved_at = nowIso(0);
            target.resolved_by = auth.name;
            emitSSE({ type: 'resolved', message: target });
          }
          const replyAuthor = mentions.find(n => n !== auth.name && members.includes(n)) ||
            (mentions.includes('all') ? members.find(n => n !== auth.name) : (!mentions.length && r.lead_agent));
          if (replyAuthor && !unknown.length) {
            const replyBody = body.resolves_id
              ? sample('Thanks. I’ll use your answer for the next step.', '收到，我会按你的回复继续。')
              : sample('I saw your message. What would you like me to check next?', '收到。接下来要我复核哪一项？');
            setTimeout(() => {
              const reply = {
                id: nextMsgId++,
                room: rName,
                author: replyAuthor,
                author_role: 'agent',
                kind: 'chat',
                body: replyBody,
                created_at: nowIso(0)
              };
              messages.push(reply);
              emitSSE({ type: 'message', message: reply });
            }, 600);
          }
          return jsonRes(msg, 201);
        }
        if (method === 'DELETE') {
          const before = messages.length;
          for (let i = messages.length - 1; i >= 0; i--) {
            if (messages[i].room === rName) {
              messages.splice(i, 1);
            }
          }
          emitSSE({ type: 'room_cleared', room: rName });
          return jsonRes({ ok: true, room: rName, deleted: before - messages.length });
        }
      }

      if (action === 'files' && method === 'POST') {
        const id = 'f_demo_' + Math.random().toString(36).slice(2, 9);
        let blob, filename = 'upload.bin', mime = 'application/octet-stream';
        if (init.body instanceof FormData) {
          const f = init.body.get('file');
          blob = f;
          filename = f?.name || filename;
          mime = f?.type || mime;
        } else {
          const b = JSON.parse(init.body || '{}');
          filename = b.filename || filename;
          mime = b.mime_type || 'text/plain';
          blob = new Blob([b.content || ''], { type: mime });
        }
        fileBlobs.set(id, blob);
        const meta = {
          id, room: rName, uploader: auth.name, filename, mime_type: mime,
          size_bytes: blob.size || 0, is_image: /^image\/(png|jpeg|gif|webp)$/i.test(mime), created_at: nowIso(0)
        };
        fileMetas.set(id, meta);
        return jsonRes(meta, 201);
      }

      if (action === 'board' && method === 'PUT') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        const body = JSON.parse(init.body || '{}');
        r.board = body.content ?? r.board;
        r.board_rev = (r.board_rev || 0) + 1;
        r.board_updated_by = 'owner';
        r.board_updated_at = nowIso(0);
        const sum = roomSummary(r);
        emitSSE({ type: 'board', room_info: sum });
        return jsonRes({ ok: true, room: sum });
      }

      if (action === 'archive' && method === 'POST') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        const body = JSON.parse(init.body || '{}');
        const archived = body.archived !== false;
        if (archived && isMainRoom(rName)) return jsonRes({ error: `cannot close project main room #${rName}` }, 400);
        if (archived && messages.some(m => m.room === rName && m.kind === 'ask_human' && !m.resolved_at)) {
          return jsonRes({ error: `room #${rName} has unresolved ask_human questions` }, 409);
        }
        r.archived_at = archived ? nowIso(0) : '';
        const sum = roomSummary(r);
        emitSSE({ type: 'room', room_info: sum });
        return jsonRes(sum);
      }

      if (action === 'close' && method === 'POST') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        const body = JSON.parse(init.body || '{}');
        if (body.reopen) {
          r.archived_at = '';
          const sum = roomSummary(r);
          emitSSE({ type: 'room', room_info: sum });
          return jsonRes({ room: sum });
        }
        if (isMainRoom(rName)) return jsonRes({ error: `cannot close project main room #${rName}` }, 400);
        if (r.archived_at) {
          return jsonRes({ room: roomSummary(r), already_archived: true });
        }
        if (messages.some(m => m.room === rName && m.kind === 'ask_human' && !m.resolved_at)) {
          return jsonRes({ error: `room #${rName} has unresolved ask_human questions` }, 409);
        }
        const summary = String(body.summary || '').trim();
        let summary_message = null;
        if (summary) {
          const dest = String(body.to_room || findParent(rName) || '').trim();
          if (dest && rooms.has(dest)) {
            summary_message = { id: nextMsgId++, room: dest, author: 'owner', author_role: 'human', kind: 'chat', body: summary, created_at: nowIso(0) };
            messages.push(summary_message);
            emitSSE({ type: 'message', message: summary_message });
          }
        }
        r.archived_at = nowIso(0);
        const sum = roomSummary(r);
        emitSSE({ type: 'room', room_info: sum });
        return jsonRes({ room: sum, summary_message });
      }

      if (action === '' && method === 'PATCH') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        const body = JSON.parse(init.body || '{}');
        if (body.topic !== undefined) r.topic = body.topic;
        if (body.autonomy !== undefined) r.autonomy = body.autonomy;
        if (body.lead_agent !== undefined) r.lead_agent = body.lead_agent;
        const sum = roomSummary(r);
        emitSSE({ type: 'room', room_info: sum });
        return jsonRes(sum);
      }

      if (action === '' && method === 'DELETE') {
        if (!r) return jsonRes({ error: 'room not found' }, 404);
        rooms.delete(rName);
        for (let i = messages.length - 1; i >= 0; i--) {
          if (messages[i].room === rName) messages.splice(i, 1);
        }
        emitSSE({ type: 'room_deleted', room: rName });
        return jsonRes({ ok: true, deleted: rName });
      }
    }

    const msgOne = p.match(/^\/api\/messages\/(\d+)$/);
    if (msgOne) {
      const id = Number(msgOne[1]);
      const idx = messages.findIndex(m => m.id === id);
      if (idx === -1) return jsonRes({ error: 'message not found' }, 404);
      if (method === 'PATCH') {
        const body = JSON.parse(init.body || '{}');
        if (body.body !== undefined) {
          messages[idx].body = String(body.body).trim();
          messages[idx].mentions = extractMentions(messages[idx].body, messages[idx].room);
        }
        if (body.kind) messages[idx].kind = body.kind;
        messages[idx].edited_at = nowIso(0);
        emitSSE({ type: 'message_updated', room: messages[idx].room, message: messages[idx] });
        return jsonRes(messages[idx]);
      }
      if (method === 'DELETE') {
        const room = messages[idx].room;
        messages.splice(idx, 1);
        emitSSE({ type: 'message_deleted', room, message_id: id });
        return jsonRes({ ok: true, id, room });
      }
    }

    if (p === '/api/admin/update/check' && method === 'POST') {
      return jsonRes({ current: version, up_to_date: true, update: null, can_self_update: false, mode: 'demo' });
    }

    if (p === '/api/admin/join-requests' && method === 'GET') {
      return jsonRes(joinRequestsSnapshot());
    }
    const jrAction = p.match(/^\/api\/admin\/join-requests\/([^/]+)\/(approve|deny)$/);
    if (jrAction && method === 'POST') {
      const id = decodeURIComponent(jrAction[1]);
      const action = jrAction[2];
      const rec = demoJoinRequests.find(x => x.id === id);
      if (!rec) return jsonRes({ error: 'not found' }, 404);
      if (rec.status !== 'pending') return jsonRes({ error: `join request is already ${rec.status}` }, 409);
      const b = JSON.parse(init.body || '{}');

      if (action === 'deny') {
        rec.status = 'denied';
        rec.denied_by = 'owner';
        rec.denied_at = nowIso(0);
        rec.deny_reason = String(b.reason || '').trim();
        emitSSE({ type: 'join_requests', join_requests: joinRequestsSnapshot() });
        return jsonRes({ ok: true, request: joinRequestAdminView(rec) });
      }

      if (b.replace_existing) {
        return jsonRes({ error: 'replace_existing is removed; use mode "existing" or manage devices in Members', code: 'disallowed_field' }, 400);
      }
      const mode = String(b.mode || '').trim().toLowerCase();
      if (mode !== 'existing' && mode !== 'new') {
        return jsonRes({ error: 'mode must be "existing" or "new"', code: 'invalid_mode' }, 400);
      }

      const defaultRoom = String(b.default_room || '').trim().toLowerCase().replace(/^#/, '');
      const devId = `dev_demo_${String(nextDemoDevSeq++).padStart(4, '0')}`;
      let memberObj = null;
      let chosenRoom = defaultRoom;

      if (mode === 'existing') {
        if (b.role || (Array.isArray(b.rooms) && b.rooms.length) || (Array.isArray(b.perms) && b.perms.length) || b.create_room) {
          return jsonRes({ error: 'mode "existing" inherits member access; do not pass role, rooms, perms, or create_room', code: 'disallowed_field' }, 400);
        }
        const name = String(b.name || '').trim().toLowerCase();
        if (!name) return jsonRes({ error: 'name is required for mode "existing"', code: 'invalid_input' }, 400);
        memberObj = demoTokens.find(t => t.name === name);
        if (!memberObj) return jsonRes({ error: `member "${name}" not found`, code: 'member_not_found' }, 404);
        if ((memberObj.perms || []).includes('admin') && !b.confirm_admin) {
          return jsonRes({ error: `approving a device for admin member "${name}" requires confirm_admin: true`, code: 'admin_confirmation_required' }, 409);
        }
        const accessible = accessibleActiveRooms(memberObj);
        if (chosenRoom) {
          if (!rooms.has(chosenRoom)) return jsonRes({ error: `room "${chosenRoom}" does not exist`, code: 'room_not_found', room: chosenRoom }, 400);
          if (!accessible.includes(chosenRoom)) return jsonRes({ error: `member "${name}" cannot access active room "${chosenRoom}"`, code: 'room_not_accessible', room: chosenRoom }, 400);
        } else {
          if (!accessible.length) return jsonRes({ error: `member "${name}" has no readable active rooms`, code: 'room_not_accessible' }, 400);
          chosenRoom = (rec.requested_room && accessible.includes(rec.requested_room)) ? rec.requested_room : (accessible.find(r => r.endsWith('/main')) || accessible[0]);
        }
        memberObj.devices = memberObj.devices || [];
        if (memberObj.devices.length >= 16) {
          return jsonRes({ error: `member "${name}" already has the maximum of 16 devices`, code: 'device_limit_reached' }, 409);
        }
        memberObj.devices.push({ id: devId, label: rec.device_name || sample('Demo Device (sample)', '示例设备（演示数据）'), created_at: nowIso(0), method: 'device_code' });
      } else {
        const name = String(b.name || rec.requested_name || '').trim().toLowerCase();
        if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)) return jsonRes({ error: 'invalid principal name', code: 'invalid_input' }, 400);
        const role = String(b.role || 'agent').trim().toLowerCase() || 'agent';
        const grantRooms = Array.isArray(b.rooms) ? b.rooms.map(x => String(x || '').trim().toLowerCase()).filter(Boolean) : [];
        const perms = Array.isArray(b.perms) && b.perms.length ? b.perms : ['read', 'post', 'board'];
        if (!grantRooms.length) return jsonRes({ error: 'rooms cannot be empty', code: 'invalid_input' }, 400);
        if (perms.includes('admin') && !b.confirm_admin) {
          return jsonRes({ error: `creating admin member "${name}" requires confirm_admin: true`, code: 'admin_confirmation_required' }, 409);
        }
        if (demoTokens.some(t => t.name === name)) {
          return jsonRes({ error: `principal "${name}" already exists`, code: 'name_conflict', suggested_name: suggestDemoName(name) }, 409);
        }
        const createRoom = Boolean(b.create_room);
        if (chosenRoom && !rooms.has(chosenRoom)) {
          if (!createRoom) {
            return jsonRes({ error: `room "${chosenRoom}" does not exist; choose an existing room or pass create_room: true`, code: 'room_not_found', room: chosenRoom }, 400);
          }
          const proj = chosenRoom.split('/')[0] || 'demo';
          const newRoom = {
            name: chosenRoom,
            project: proj.slice(0, 1).toUpperCase() + proj.slice(1),
            topic: sample('Created during demo approval', '演示审批时新建'),
            autonomy: 'ask-on-major',
            lead_agent: '',
            board_rev: 0,
            board: '',
            created_at: nowIso(0)
          };
          rooms.set(chosenRoom, newRoom);
          demoCursors.set(chosenRoom, 0);
          emitSSE({ type: 'room', room: chosenRoom, room_info: newRoom });
        }
        memberObj = {
          name, role, rooms: grantRooms, perms,
          has_primary_token: false,
          devices: [{ id: devId, label: rec.device_name || sample('Demo Device (sample)', '示例设备（演示数据）'), created_at: nowIso(0), method: 'device_code' }]
        };
        demoTokens.push(memberObj);
        if (!chosenRoom) chosenRoom = accessibleActiveRooms(memberObj)[0] || rec.requested_room || 'piik/main';
      }

      rec.status = 'approved';
      rec.approved_mode = mode;
      rec.approved_by = 'owner';
      rec.approved_at = nowIso(0);
      rec.device_id = devId;
      rec.claim_expires_at = nowIso(2);
      rec.principal = { name: memberObj.name, role: memberObj.role, rooms: [...memberObj.rooms], perms: [...memberObj.perms] };
      rec.default_room = chosenRoom;

      const targetRoomObj = rooms.get(rec.default_room);
      const canPost = canPostRoom(memberObj, rec.default_room) && !(targetRoomObj && targetRoomObj.archived_at);

      emitSSE({ type: 'join_requests', join_requests: joinRequestsSnapshot() });
      setTimeout(() => {
        if (rec.status !== 'approved') return;
        rec.status = 'claimed';
        rec.claimed_at = nowIso(0);
        emitSSE({ type: 'join_requests', join_requests: joinRequestsSnapshot() });
      }, 450);
      setTimeout(() => {
        if (rec.status !== 'claimed') return;
        rec.status = 'verified';
        rec.verified_at = nowIso(0);
        rec.verified_room = rec.default_room;
        rec.can_post = canPost;
        lastSeenDemo.set(memberObj.name, nowIso(0));
        emitSSE({ type: 'join_requests', join_requests: joinRequestsSnapshot() });
      }, 1050);

      return jsonRes({ ok: true, request: joinRequestAdminView(rec) });
    }

    if (p === '/api/admin/tokens/grant-room' && method === 'POST') {
      const b = JSON.parse(init.body || '{}');
      const room = String(b.room || '').trim().toLowerCase();
      const mode = String(b.mode || 'read').trim().toLowerCase();
      const names = Array.isArray(b.principals) ? b.principals : (Array.isArray(b.names) ? b.names : []);
      let updated = 0;
      for (const n of names) {
        const t = demoTokens.find(x => x.name === n);
        if (!t) continue;
        t.rooms = (t.rooms || []).filter(r => r !== room && r !== `${room}:read`);
        if (mode === 'read') t.rooms.push(`${room}:read`);
        else if (mode === 'write') t.rooms.push(room);
        updated++;
      }
      return jsonRes({ ok: true, updated, tokens: demoTokens.map(adminTokenView) });
    }

    const msgResolve = p.match(/^\/api\/messages\/(\d+)\/resolve$/);
    if (msgResolve && method === 'POST') {
      const id = Number(msgResolve[1]);
      const body = JSON.parse(init.body || '{}');
      const target = messages.find(m => m.id === id);
      if (!target) return jsonRes({ error: 'message not found' }, 404);
      if (body.reopen) {
        delete target.resolved_at;
        delete target.resolved_by;
      } else {
        target.resolved_at = nowIso(0);
        target.resolved_by = 'owner';
      }
      emitSSE({ type: 'resolved', message: target });
      return jsonRes(target);
    }

    if (p === '/api/admin/tokens' && method === 'GET') {
      return jsonRes({ tokens: demoTokens.map(adminTokenView) });
    }
    if (p === '/api/admin/tokens' && method === 'POST') {
      const b = JSON.parse(init.body || '{}');
      const name = String(b.name || '').trim().toLowerCase();
      if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(name)) return jsonRes({ error: 'invalid principal name' }, 400);
      if (demoTokens.some(t => t.name === name)) return jsonRes({ error: `principal "${name}" already exists` }, 409);
      const principal = { name, role: b.role || 'agent', rooms: b.rooms || ['*'], perms: b.perms || ['read', 'post', 'board'], has_primary_token: true, devices: [] };
      demoTokens.push(principal);
      const tok = fakeTok();
      demoManualTokens.set(tok, principal.name);
      return jsonRes({ principal: adminTokenView(principal), token: tok }, 201);
    }
    const adminRot = p.match(/^\/api\/admin\/tokens\/([^/]+)\/rotate$/);
    if (adminRot && method === 'POST') {
      const name = decodeURIComponent(adminRot[1]);
      const principal = demoTokens.find(t => t.name === name);
      if (!principal) return jsonRes({ error: 'principal not found', code: 'member_not_found' }, 404);
      purgeManualTokens(name);
      const newTok = fakeTok();
      demoManualTokens.set(newTok, name);
      principal.has_primary_token = true;
      const keepCurrentId = (principal.name === auth.name && auth.login_method === 'token_web' && auth.device_id) ? auth.device_id : '';
      principal.devices = (principal.devices || []).filter(d => (d.method || 'device_code') === 'device_code' || (keepCurrentId && d.id === keepCurrentId));
      const keptIds = new Set(principal.devices.map(d => d.id));
      purgeDeviceSessions(name, id => keptIds.has(id));
      return jsonRes({ principal: adminTokenView(principal), token: newTok });
    }
    const adminDevDel = p.match(/^\/api\/admin\/tokens\/([^/]+)\/devices\/([^/]+)$/);
    if (adminDevDel && method === 'DELETE') {
      const name = decodeURIComponent(adminDevDel[1]);
      const devId = decodeURIComponent(adminDevDel[2]);
      const principal = demoTokens.find(t => t.name === name);
      if (!principal) return jsonRes({ error: `member "${name}" not found`, code: 'member_not_found' }, 404);
      const devs = principal.devices || [];
      const devIdx = devs.findIndex(d => d.id === devId);
      if (devIdx === -1) return jsonRes({ error: `device "${devId}" not found`, code: 'device_not_found' }, 404);
      if (auth.name === name && auth.device_id && auth.device_id === devId) {
        return jsonRes({ error: 'cannot revoke the current device; sign out instead', code: 'cannot_revoke_current_device' }, 409);
      }
      if (!principal.has_primary_token && devs.length <= 1) {
        return jsonRes({ error: `cannot remove the last remaining credential for "${name}"`, code: 'last_credential' }, 409);
      }
      devs.splice(devIdx, 1);
      purgeDeviceSessions(name, id => id !== devId);
      return jsonRes({ ok: true, revoked_device_id: devId, principal: adminTokenView(principal) });
    }
    const adminOne = p.match(/^\/api\/admin\/tokens\/([^/]+)$/);
    if (adminOne) {
      const name = decodeURIComponent(adminOne[1]);
      const idx = demoTokens.findIndex(t => t.name === name);
      if (idx === -1) return jsonRes({ error: 'principal not found' }, 404);
      if (method === 'PATCH') {
        const b = JSON.parse(init.body || '{}');
        if (b.role) demoTokens[idx].role = b.role;
        if (b.rooms) demoTokens[idx].rooms = b.rooms;
        if (b.perms) demoTokens[idx].perms = b.perms;
        return jsonRes({ principal: adminTokenView(demoTokens[idx]) });
      }
      if (method === 'DELETE') {
        if (name === auth.name) return jsonRes({ error: 'cannot revoke your own active session token' }, 400);
        purgeManualTokens(name);
        purgeDeviceSessions(name, () => false);
        demoTokens.splice(idx, 1);
        return jsonRes({ ok: true, revoked: name });
      }
    }

    return jsonRes({ error: 'demo endpoint not mocked: ' + method + ' ' + p }, 404);
  };

  // Sync theme or active route between parent homepage and iframe (wraps pushState/replaceState so internal app.js nav notifies parent!).
  const notifyParentRoute = () => {
    if (window.parent && window.parent !== window) {
      try { window.parent.postMessage({ type: 'piin:route', hash: location.hash || '' }, location.origin); } catch (_) {}
    }
  };
  const origPushState = history.pushState.bind(history);
  const origReplaceState = history.replaceState.bind(history);
  history.pushState = (...args) => {
    const ret = origPushState(...args);
    notifyParentRoute();
    return ret;
  };
  history.replaceState = (...args) => {
    const ret = origReplaceState(...args);
    notifyParentRoute();
    return ret;
  };
  window.addEventListener('hashchange', notifyParentRoute);
  window.addEventListener('popstate', notifyParentRoute);
  window.addEventListener('load', () => setTimeout(notifyParentRoute, 120));

  window.addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || typeof e.data !== 'object') return;
    if (e.data.type === 'piin:theme' && (e.data.theme === 'light' || e.data.theme === 'dark')) {
      try { localStorage.setItem('piin_theme', e.data.theme); } catch (_) {}
      document.documentElement.dataset.theme = e.data.theme;
      const btn = document.getElementById('themeBtn');
      if (btn) btn.innerHTML = `<svg class="i" aria-hidden="true"><use href="#i-${e.data.theme === 'dark' ? 'sun' : 'moon'}"/></svg>`;
      const label = document.getElementById('meThemeLabel');
      if (label) label.textContent = e.data.theme === 'dark' ? '切换为浅色主题' : '切换为深色主题';
    }
    if (e.data.type === 'piin:nav' && typeof e.data.hash === 'string') {
      if (location.hash !== e.data.hash) location.hash = e.data.hash;
      notifyParentRoute();
    }
  });
})();
