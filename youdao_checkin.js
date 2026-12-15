/*
 * 有道云笔记每日签到（Quantumult X）
 * 使用方法：将 YOUR_COOKIE_HERE 替换为自己账号请求头中的 Cookie；不要分享此文件。
 * 任务建议：每天运行一次，例如 5 8 * * *。
 */
const cookie = 'YOUR_COOKIE_HERE';
const base = 'https://note.youdao.com';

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
  if (!cookie || cookie === 'YOUR_COOKIE_HERE') throw new Error('请先在脚本中填入有道云笔记 Cookie');

  // 刷新签到会话 Cookie
  const session = await request({
    url: `${base}/login/acc/pe/getsess?product=YNOTE`,
    method: 'GET',
    headers: { Cookie: cookie, 'User-Agent': 'Mozilla/5.0' }
  });
  let headers = session.headers || {};
  let setCookie = headers['Set-Cookie'] || headers['set-cookie'];
  let activeCookie = mergeCookies(cookie, setCookie);

  // 同步每日活动状态，再提交签到
  const sync = await post(`${base}/yws/api/daupromotion?method=sync`, activeCookie);
  if (sync.statusCode < 200 || sync.statusCode >= 300) throw new Error(`活动同步失败：HTTP ${sync.statusCode}`);

  const result = await post(`${base}/yws/mapi/user?method=checkin`, activeCookie);
  if (result.statusCode < 200 || result.statusCode >= 300) throw new Error(`签到请求失败：HTTP ${result.statusCode}`);

  let body;
  try { body = JSON.parse(result.body || '{}'); } catch (_) { body = { raw: result.body || '' }; }
  const detail = typeof body === 'object' ? JSON.stringify(body) : String(body);
  if (body.error) throw new Error(`签到返回错误：${detail}`);
  $notify('有道云笔记', '签到请求已完成', detail.slice(0, 500));
})().catch(error => {
  $notify('有道云笔记签到失败', '', String(error));
}).finally(() => $done());
