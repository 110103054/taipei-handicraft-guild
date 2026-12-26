"""網站的安全檢查、上傳和每日比對。

python3 .github/scripts/site.py check    上傳前檢查網頁，有可疑內容就停止
python3 .github/scripts/site.py upload   上傳到 FTP 主機（只用加密連線，不刪除檔案）
python3 .github/scripts/site.py verify   比對主機和這裡的檔案，並找出多出來的檔案
python3 .github/scripts/site.py pages    比對正式網址（GitHub Pages）和這裡的檔案
python3 .github/scripts/site.py links    檢查外部連結有沒有失效或被轉走
"""
import concurrent.futures as cf, html, os, re, subprocess, sys, tempfile, time
from html.parser import HTMLParser
from urllib.parse import urlsplit

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
HOSTS = {l.split('#')[0].strip() for l in open(HERE + '/allowed_hosts.txt', encoding='utf8')} - {''}
HTACCESS = HERE + '/host.htaccess'
OWN = re.search(r'rel="canonical" href="([^"]+)"', open(ROOT + '/index.html', encoding='utf8').read())[1]  # 正式網址
SITE = os.environ.get('SITE_URL') or 'https://www.starry-co.com/taga.org.starry-co.com/taga.org/'  # FTP 主機上的那一份
KINDS = {'html', 'css', 'js', 'xml', 'jpg', 'jpeg', 'png', 'webp', 'svg', 'pdf', 'docx'}
SCRIPTY = re.compile(r'\.(ph(p\d?|tml|ar|t|ps)|cgi|pl|py|sh|aspx?|jsp|exe|js|html?)$', re.I)
problems = []


def bad(msg):
    problems.append(msg)
    print('::error::' + msg.replace('\n', ' ')[:300])


def files():
    out = []
    for root, dirs, names in os.walk(ROOT):
        dirs[:] = [d for d in dirs if not d.startswith('.')]
        out += [os.path.relpath(os.path.join(root, n), ROOT) for n in names
                if not n.startswith('.') and n not in ('README.md', 'CNAME')]
    # 圖片和樣式先傳，網頁最後傳
    return sorted(out, key=lambda f: (f.endswith('.html'), '/' not in f, f))


# ---- 上傳前檢查 ----
class Page(HTMLParser):
    ban = {'iframe', 'object', 'embed', 'base', 'frame', 'applet', 'form', 'portal'}

    def __init__(self, name):
        super().__init__(); self.name = name; self.links = []; self.csp = False; self.scripts = 0

    def handle_starttag(self, tag, attrs):
        a = {k: v or '' for k, v in attrs}; say = lambda m: bad(f'{self.name}: {m}')
        if tag in self.ban: say(f'<{tag}> is not allowed')
        for k, v in a.items():
            if k.startswith('on'): say(f'inline handler {k}')
            if k in ('href', 'src', 'srcset', 'action', 'formaction', 'xlink:href', 'data', 'poster', 'ping'): self.url(tag, k, v, a, say)
        if tag == 'script' and a.get('type') != 'application/json':
            self.scripts += 1
            if not re.fullmatch(r'site\.js(\?v=[0-9a-f]+)?', a.get('src', '')): say('unknown script')
        if tag == 'meta':
            h = a.get('http-equiv', '').lower()
            if h == 'content-security-policy': self.csp = "script-src 'self';" in a.get('content', '')
            elif h: say(f'meta {h} is not allowed')

    def url(self, tag, k, v, a, say):
        u = urlsplit(re.sub(r'[\x00-\x20]', '', v))
        if not u.scheme and not u.netloc: return
        if u.scheme == 'tel' and tag == 'a': return
        if u.scheme not in ('https', 'http') or not u.hostname: return say(f'link not allowed: {v[:80]}')
        own = v.startswith(OWN)
        if u.username or (not own and u.hostname not in HOSTS and f'http://{u.hostname}' not in HOSTS):
            return say(f'host not on the list: {u.hostname}')
        if u.scheme == 'http' and f'http://{u.hostname}' not in HOSTS: say(f'not https: {v[:80]}')
        if tag == 'a':
            if not {'noopener', 'noreferrer'} <= set(a.get('rel', '').split()): say(f'rel missing: {v[:80]}')
            self.links.append(v)
        elif not (tag == 'link' and (own or u.hostname == 'fonts.googleapis.com')): say(f'outside file: {v[:80]}')


def check():
    links = set()
    for f in files():
        if f.rsplit('.', 1)[-1].lower() not in KINDS: bad(f'unexpected file: {f}')
        if f.endswith(('.svg', '.css', '.js', '.xml')):
            t = open(f'{ROOT}/{f}', encoding='utf8').read()
            if f.endswith('.svg') and re.search(r'<script|\son\w+=|javascript:', t, re.I): bad(f'script inside {f}')
            if f.endswith('.css') and re.search(r'@import|url\(\s*["\']?(https?:|//|data:)', t, re.I): bad(f'outside file in {f}')
        if f.endswith('.js') and f != 'site.js': bad(f'unexpected script: {f}')
        if f.endswith('.html'):
            p = Page(f); p.feed(open(f'{ROOT}/{f}', encoding='utf8').read())
            if not p.csp or p.scripts != 1: bad(f'{f}: security setting or script is missing')
            links |= set(p.links)
    print(len(files()), 'files checked,', len(links), 'outside links')
    return links


# ---- FTP ----
base = f"ftp://{os.environ.get('FTP_HOST', 'cp7.url.com.tw')}:{os.environ.get('FTP_PORT', '21')}/"
q = lambda s: '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'


def ftp(config):
    login = os.environ['FTP_USERNAME'] + ':' + os.environ['FTP_PASSWORD']
    if '\n' in login or '\r' in login: sys.exit('The account or password holds a line break. Save the secret again.')
    # 帳號密碼走標準輸入，不會出現在指令或檔案裡
    c = 'ssl-reqd\nsilent\nshow-error\nconnect-timeout = 30\nretry = 3\nuser = ' + q(login) + '\n' + config
    r = subprocess.run(['curl', '-q', '--config', '-'], input=c.encode(), stdout=subprocess.PIPE, cwd=ROOT)
    return r.returncode, r.stdout


def put(pairs):
    code, _ = ftp('fail-early\nftp-create-dirs\n' + ''.join(f'upload-file = {q(a)}\nurl = {q(base + b)}\n' for a, b in pairs))
    if code: sys.exit(f'Upload stopped (curl {code}). Run the workflow again.')


def listing(d=''):
    code, out = ftp(f'request = "LIST -a"\nurl = {q(base + d)}\n')
    if code: sys.exit(f'Could not read the folder list (curl {code}).')
    for l in out.decode('utf8', 'replace').splitlines():
        m = re.match(r'([dl-])\S+\s+\d+\s+\S+\s+\S+\s+\d+\s+\w+\s+\d+\s+[\d:]+\s(.+)$', l)
        if m and m[2] not in ('.', '..'): yield m[1], d + m[2]


def live(path='index.html'):
    """像訪客一樣打開網頁，不跟著轉址。"""
    r = subprocess.run(['curl', '-q', '-sS', '--retry', '3', '--max-time', '40', '-w', '%{stderr}%{http_code}',
                        f'{SITE}{path}?v={int(time.time())}'], capture_output=True)
    return r.stderr.decode().strip()[-3:], r.stdout


def upload():
    # 登入後的資料夾要已經放著這個網站，才會上傳
    if ftp('output = "/dev/null"\nurl = ' + q(base + 'member-42.html') + '\n')[0]:
        sys.exit('Could not log in, or the login folder does not hold this site. Nothing was uploaded.')
    old = b''
    if any(p == '.htaccess' for _, p in listing()):
        code, old = ftp(f'url = {q(base + ".htaccess")}\n')
        if code: sys.exit('Could not read the present .htaccess.')
    fs = files(); put([(f, f) for f in fs]); print(len(fs), 'files uploaded')
    if old == open(HTACCESS, 'rb').read(): return
    put([(HTACCESS, '.htaccess')]); time.sleep(3)
    if not os.environ.get('SKIP_LIVE') and live()[0] != '200':
        with tempfile.NamedTemporaryFile() as t:
            t.write(old); t.flush(); put([(t.name, '.htaccess')])
        bad(f'The host did not accept the security settings. The earlier .htaccess was put back (site now answers {live()[0]}).')
    else: print('security settings uploaded')


def same_all():
    fs = files()

    def same(f):
        for i in range(3):  # 網路偶爾會斷，不同時再抓兩次
            time.sleep(i * 4); code, body = live(f)
            if code == '200' and body == open(f'{ROOT}/{f}', 'rb').read(): return ''
        return code

    with cf.ThreadPoolExecutor(6) as ex:
        for f, code in zip(fs, ex.map(same, fs)):
            if code: bad(f'Different on the live site ({code}): {f}')
    return fs


def pages():
    global SITE
    SITE = OWN; host = urlsplit(OWN).hostname
    r = subprocess.run(['getent', 'ahosts', host], capture_output=True, text=True).stdout
    print(host, '->', sorted({l.split()[0] for l in r.splitlines()}) or 'no DNS record')
    subprocess.run(['curl', '-q', '-sSI', '--max-time', '20', 'http://' + host + '/'])
    fs = same_all()
    if not problems: print(len(fs), 'files match on', OWN)


def verify():
    fs = same_all(); changed = bool(problems)
    if ftp(f'url = {q(base + ".htaccess")}\n')[1] != open(HTACCESS, 'rb').read(): bad('.htaccess is different'); changed = True
    want = set(fs) | {'README.md', '.htaccess', '.ftpquota', 'error_log'} | {os.path.dirname(f) for f in fs}
    todo = ['']
    while todo:
        for kind, p in listing(todo.pop()):
            if kind == 'l': bad(f'Unknown link on the host: {p}')
            elif kind == 'd':
                if p not in want and p not in ('.well-known', 'cgi-bin') and not p.startswith('.well-known/'): bad(f'Unknown folder on the host: {p}')
                if p.count('/') < 5: todo.append(p + '/')
            elif p not in want and not (p.startswith('.well-known/') and not SCRIPTY.search(p)): bad(f'Unknown file on the host: {p}')
    if not problems: print(len(fs), 'live files match, nothing extra on the host')
    return changed


def links():
    def look(u):
        r = subprocess.run(['curl', '-q', '-sSL', '--max-time', '30', '--retry', '1', '-o', '/dev/null', '-A',
                            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/140.0 Safari/537.36',
                            '-w', '%{http_code} %{url_effective}', u], capture_output=True, text=True)
        return u, r.returncode, r.stdout, r.stderr.strip()
    us = {html.unescape(u) for u in check()}
    us |= {'https' + u[4:] for u in us if u.startswith('http:')}
    name = lambda h: re.sub(r'^www\.', '', h or '')
    with cf.ThreadPoolExecutor(8) as ex:
        for u, rc, out, err in ex.map(look, sorted(us)):
            code, _, end = out.partition(' '); a, b = urlsplit(u).hostname, urlsplit(end).hostname
            note = ''
            if rc: note = err[:120]
            elif name(a) != name(b) and b not in HOSTS: note = 'goes to another site'
            elif code in ('404', '410') or code[:1] == '5': note = 'page not found or broken'
            print('CHECK' if note else 'ok   ', code, u[:110], '->', b, note)
            if note: print(f'::warning::Link to check: {u[:110]} ({code} {b} {note})')


if __name__ == '__main__':
    what = sys.argv[1]
    if what == 'guard':  # 每日比對：被改過就還原，並讓這次執行顯示失敗，提醒有人動過
        if verify(): upload(); print('The changed files were put back.')
    else: {'check': check, 'upload': upload, 'verify': verify, 'pages': pages, 'links': links}[what]()
    sys.exit(bool(problems))
