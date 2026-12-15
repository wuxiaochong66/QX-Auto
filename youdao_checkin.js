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
    if (!hasLoginCookie(value)) {
      $notify('有道云 Cookie', 'Cookie 不完整，未保存', `需包含 YNOTE_SESS（或 YNOTE_PERS）和 YNOTE_LOGIN；当前字段：${cookieFields(value) || '无'}`);
    } else if (value === cookie) {
      // 与已保存的 Cookie 相同，不重复提示。
    } else {
      const saved = $prefs.setValueForKey(value, 'youdao_cookie');
      if (saved) $notify('有道云 Cookie', '已在本机更新 Cookie', `字段：${cookieFields(value)}`);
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

function post(url, currentCookie) {
  return request({
    url,
    method: 'POST',
    headers: {
      Cookie: currentCookie,
      'User-Agent': 'YNote'
    }
  });
}

(async () => {
  if (!cookie) throw new Error('尚未捕获有道云 Cookie。请在 QX 中启用重写，登录/刷新有道云笔记后再运行签到。');
  if (!hasLoginCookie(cookie)) throw new Error(`已保存的 Cookie 缺少 YNOTE_SESS/YNOTE_PERS 或 YNOTE_LOGIN。请重新登录有道云并刷新请求；当前字段：${cookieFields(cookie) || '无'}`);

  // 直接提交签到；请求方式与当前可用的有道云签到脚本保持一致。
  const result = await post(`${base}/yws/mapi/user?method=checkin`, cookie);
  if (result.statusCode === 401) {
    throw new Error(`签到请求失败：HTTP 401。Cookie 可能已过期，或捕获的 Cookie 来自不同会话。请在同一浏览器重新登录后刷新接口请求，再运行任务。Cookie 字段：${cookieFields(cookie) || '无'}；响应：${String(result.body || '').slice(0, 120)}`);
  }
  if (result.statusCode < 200 || result.statusCode >= 300) {
    throw new Error(`签到请求失败：HTTP ${result.statusCode}。响应：${String(result.body || '').slice(0, 120)}`);
  }

  let body;
  try { body = JSON.parse(result.body || '{}'); } catch (_) { body = { raw: result.body || '' }; }
  const detail = typeof body === 'object' ? JSON.stringify(body) : String(body);
  if (body.error) throw new Error(`签到返回错误：${detail}`);
  const toMB = bytes => {
    const n = Number(bytes);
    return Number.isFinite(n) ? `${Number((n / 1048576).toFixed(2))}MB` : '未知';
  };
  if (Number(body.success) === 1) {
    $notify('有道云笔记签到成功', `本次获得 ${toMB(body.space)}`, `累计签到获得 ${toMB(body.total)}`);
  } else if (Number(body.success) === 0) {
    $notify('有道云笔记', '今天已经签到过了', `累计签到获得 ${toMB(body.total)}`);
  } else {
    $notify('有道云笔记', '签到接口已响应', detail.slice(0, 500));
  }
})().catch(error => {
  $notify('有道云笔记签到失败', '', String(error));
}).finally(() => $done());
}
