/*
 * 有道云笔记每日签到（Quantumult X）
 * 同一份脚本用于重写捕获 Cookie 和每日定时签到，Cookie 保存在本机偏好设置中。
 * 不要将 Cookie 写入脚本文件或提交到仓库。
 *
[rewrite_local]
^https:\/\/note\.youdao\.com\/yws\/ url script-request-header https://raw.githubusercontent.com/wuxiaochong66/QX-Auto/refs/heads/main/youdao_checkin.js
[mitm]
hostname = note.youdao.com
 */
const cookie = $prefs.valueForKey('youdao_cookie');
const base = 'https://note.youdao.com';

function hasLoginCookie(value) {
  const text = value || '';
  return /(?:^|;\s*)YNOTE_LOGIN=/.test(text) &&
    /(?:^|;\s*)YNOTE_(?:PERS|SESS)=/.test(text);
}

function cookieMap(value) {
  const map = {};
  (value || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) map[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  });
  return map;
}

function mergeCookieStrings(current, incoming) {
  const map = Object.assign(cookieMap(current), cookieMap(incoming));
  return Object.keys(map).map(key => `${key}=${map[key]}`).join('; ');
}

function cookieFields(value) {
  return (value || '').split(';').map(part => {
    const i = part.indexOf('=');
    return i > 0 ? part.slice(0, i).trim() : '';
  }).filter(Boolean).join(', ');
}

// QX 重写调用时提供 $request；捕获 Cookie 并结束，不执行签到。
if (typeof $request !== 'undefined' && $request && $request.headers) {
  const requestHeaders = $request.headers;
  const capturedCookie = requestHeaders.Cookie || requestHeaders.cookie;
  if (capturedCookie && capturedCookie.trim()) {
    const value = capturedCookie.trim();
    const merged = mergeCookieStrings(cookie, value);
    if (!hasLoginCookie(merged)) {
      $notify('有道云 Cookie', 'Cookie 不完整，未保存', `需包含 YNOTE_SESS（或 YNOTE_PERS）和 YNOTE_LOGIN；当前字段：${cookieFields(merged) || '无'}`);
    } else if (merged === cookie) {
      // 与已保存的 Cookie 相同，不重复提示。
    } else {
      const saved = $prefs.setValueForKey(merged, 'youdao_cookie');
      if (saved) $notify('有道云 Cookie', '已在本机更新 Cookie', `字段：${cookieFields(merged)}`);
      else $notify('有道云 Cookie', '保存失败', '请检查 QX 本地存储。');
    }
  }
  $done({});
} else {

function request(options) {
  return new Promise((resolve, reject) => {
    $task.fetch(options).then(resolve, reject);
  });
}

function mergeCookies(original, setCookie) {
  if (!setCookie) return original;
  const lines = Array.isArray(setCookie) ? setCookie : [setCookie];
  const jar = {};
  original.split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) jar[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  });
  lines.forEach(line => {
    String(line).split(/,(?=[^;,]+=)/).forEach(item => {
      const pair = item.split(';')[0];
      const i = pair.indexOf('=');
      if (i > 0) jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
    });
  });
  return Object.keys(jar).map(k => `${k}=${jar[k]}`).join('; ');
}

function post(url, currentCookie) {
  return request({
    url,
    method: 'POST',
    headers: {
      Cookie: currentCookie,
      'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148',
      Referer: 'https://note.youdao.com/'
    }
  });
}

(async () => {
  if (!cookie) throw new Error('尚未捕获有道云 Cookie。请在 QX 中启用重写，登录/刷新有道云笔记后再运行签到。');
  if (!hasLoginCookie(cookie)) throw new Error(`已保存的 Cookie 缺少 YNOTE_SESS/YNOTE_PERS 或 YNOTE_LOGIN。请重新登录有道云并刷新请求；当前字段：${cookieFields(cookie) || '无'}`);

  // 刷新签到会话 Cookie
  const session = await request({
    url: 'http://note.youdao.com/login/acc/pe/getsess?product=YNOTE',
    method: 'GET',
    headers: { Cookie: cookie, 'User-Agent': 'Mozilla/5.0' }
  });
  let headers = session.headers || {};
  let setCookie = headers['Set-Cookie'] || headers['set-cookie'];
  let activeCookie = mergeCookies(cookie, setCookie);

  // 同步每日活动状态，再提交签到
  const sync = await post(`${base}/yws/api/daupromotion?method=sync`, activeCookie);
  if (sync.statusCode === 401) throw new Error(`活动同步失败：HTTP 401。Cookie 可能已过期或不完整，请重新登录有道云并刷新页面捕获新的 Cookie。Cookie 字段：${cookieFields(activeCookie) || '无'}`);
  if (sync.statusCode < 200 || sync.statusCode >= 300) throw new Error(`活动同步失败：HTTP ${sync.statusCode}`);

  const result = await post(`${base}/yws/mapi/user?method=checkin`, activeCookie);
  if (result.statusCode === 401) throw new Error(`签到请求失败：HTTP 401。Cookie 可能已过期或不完整，请重新登录有道云并刷新页面捕获新的 Cookie。Cookie 字段：${cookieFields(activeCookie) || '无'}`);
  if (result.statusCode < 200 || result.statusCode >= 300) throw new Error(`签到请求失败：HTTP ${result.statusCode}`);

  let body;
  try { body = JSON.parse(result.body || '{}'); } catch (_) { body = { raw: result.body || '' }; }
  const detail = typeof body === 'object' ? JSON.stringify(body) : String(body);
  if (body.error) throw new Error(`签到返回错误：${detail}`);
  $notify('有道云笔记', '签到请求已完成', detail.slice(0, 500));
})().catch(error => {
  $notify('有道云笔记签到失败', '', String(error));
}).finally(() => $done());
}
