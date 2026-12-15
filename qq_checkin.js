/*
 * QQ 每日签到（Quantumult X）：QQ 空间签到 + QQ 会员签到
 * 同一份脚本用于重写捕获 Cookie 和每日定时签到，Cookie 保存在本机偏好设置中。
 * 不要将 Cookie 写入脚本文件或提交到仓库。
 *
[rewrite_local]
^https:\/\/(?:mobile\.|h5\.)?qzone\.qq\.com\/ url script-request-header https://raw.githubusercontent.com/wuxiaochong66/QX-Auto/refs/heads/main/qq_checkin.js
^https:\/\/proxy\.vac\.qq\.com\/ url script-request-header https://raw.githubusercontent.com/wuxiaochong66/QX-Auto/refs/heads/main/qq_checkin.js
[mitm]
hostname = *.qzone.qq.com, qzone.qq.com, proxy.vac.qq.com
 */
const COOKIE_KEY = 'qq_cookie';
const savedCookie = $prefs.valueForKey(COOKIE_KEY);
const UA = 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/109.0.5414.86 Mobile Safari/537.36 V1_AND_SQ_8.9.73_4416_YYB_D QQ/8.9.73.11945 NetType/WIFI';

function cookieMap(value) {
  const map = {};
  (value || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) map[part.slice(0, i).trim()] = part.slice(i + 1).trim();
  });
  return map;
}

function cookieFields(value) {
  return Object.keys(cookieMap(value)).join(', ');
}

// 腾讯 g_tk：hash = hash * 33 + charCode，按 32 位截断后取低 31 位
function getGtk(skey) {
  let hash = 5381;
  for (let i = 0; i < skey.length; i++) {
    hash = (hash * 33 + skey.charCodeAt(i)) | 0;
  }
  return hash & 0x7fffffff;
}

function uinFrom(map) {
  const raw = map.uin || map.o_cookie || map.wxuin || '';
  return raw.replace(/^o/, '').replace(/^_/, '');
}

function hasLoginCookie(map) {
  return Boolean(map.skey || map.p_skey);
}

// QX 重写调用时提供 $request；捕获 Cookie 并结束，不执行签到。
if (typeof $request !== 'undefined' && $request && $request.headers) {
  const headers = $request.headers;
  const incoming = headers.Cookie || headers.cookie;
  if (incoming && incoming.trim()) {
    const oldMap = cookieMap(savedCookie);
    const newMap = cookieMap(incoming.trim());
    const merged = Object.assign({}, oldMap, newMap);
    if (!hasLoginCookie(merged)) {
      $notify('QQ Cookie', 'Cookie 不完整，未保存', `需要 skey 或 p_skey；当前字段：${cookieFields(incoming) || '无'}`);
    } else {
      const value = Object.keys(merged).map(key => `${key}=${merged[key]}`).join('; ');
      if (value === savedCookie) {
        // 与已保存的 Cookie 相同，不重复提示。
      } else {
        const saved = $prefs.setValueForKey(value, COOKIE_KEY);
        if (saved) $notify('QQ Cookie', '已在本机更新 Cookie', `字段：${cookieFields(value)}`);
        else $notify('QQ Cookie', '保存失败', '请检查 QX 本地存储。');
      }
    }
  }
  $done({});
} else {

function request(url) {
  return $task.fetch({
    url,
    method: 'GET',
    headers: {
      Cookie: savedCookie,
      Referer: 'https://mobile.qzone.qq.com/',
      'User-Agent': UA
    }
  });
}

function parse(body) {
  try { return JSON.parse(body || '{}'); } catch (_) { return null; }
}

async function signQzone(map) {
  if (!map.p_skey) return '空间：未执行（Cookie 缺少 p_skey）';
  const gtk = getGtk(map.p_skey);
  const uin = uinFrom(map);
  if (!uin) return '空间：未执行（Cookie 缺少 uin）';

  const res = await request(`https://mobile.qzone.qq.com/fcgi-bin/fcg_addsign?g_tk=${gtk}&uin=${uin}&sign_type=1`);
  const data = parse(res.body);
  if (!data) return `空间：HTTP ${res.statusCode}（返回非 JSON）`;
  const code = Number(data.code);
  if (code === 0) return '空间：签到成功';
  if (code === -1001) return '空间：今天已签到';
  return `空间：签到失败 code=${data.code}${data.msg || data.message ? `，${data.msg || data.message}` : ''}`;
}

async function signVip(map) {
  if (!map.skey) return '会员：未执行（Cookie 缺少 skey）';
  const gtk = getGtk(map.skey);
  const uin = uinFrom(map);
  if (!uin) return '会员：未执行（Cookie 缺少 uin）';

  const res = await request(`https://proxy.vac.qq.com/cgi-bin/srfentry.fcgi?g_tk=${gtk}&uin=${uin}&cmd=sign&acttype=2`);
  const data = parse(res.body);
  if (!data) return `会员：HTTP ${res.statusCode}（返回非 JSON）`;
  const code = data.code !== undefined ? Number(data.code) : Number(data.ret);
  if (code === 0) return '会员：签到成功';
  return `会员：返回 code=${data.code !== undefined ? data.code : data.ret}`;
}

(async () => {
  if (!savedCookie) throw new Error('尚未捕获 QQ Cookie。请在 QX 中启用重写，登录 m.qzone.com 或打开 QQ 空间后再运行签到。');
  const map = cookieMap(savedCookie);
  if (!hasLoginCookie(map)) throw new Error(`已保存的 Cookie 缺少 skey/p_skey。请重新登录后捕获；当前字段：${cookieFields(savedCookie) || '无'}`);

  const results = await Promise.all([
    signQzone(map).catch(error => `空间：异常 ${error}`),
    signVip(map).catch(error => `会员：异常 ${error}`)
  ]);
  $notify('QQ 每日签到', '签到结果如下', results.join('\n'));
})().catch(error => {
  $notify('QQ 每日签到失败', '', String(error));
}).finally(() => $done());
}
