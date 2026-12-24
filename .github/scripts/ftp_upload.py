"""把網頁檔上傳到 FTP 主機。只用加密連線，不刪除主機上的任何檔案。"""
import os, subprocess, sys

host = os.environ.get('FTP_HOST', 'cp7.url.com.tw')
port = os.environ.get('FTP_PORT', '21')
base = f'ftp://{host}:{port}/'
q = lambda s: '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'
login = 'user = ' + q(os.environ['FTP_USERNAME'] + ':' + os.environ['FTP_PASSWORD']) + '\n'
if any(c in login[:-1] for c in '\r\n'):
    sys.exit('The account or password holds a line break. Save the secret again.')
common = 'ssl-reqd\nsilent\nshow-error\nconnect-timeout = 30\nretry = 3\n' + login


def curl(config):
    # 帳號密碼走標準輸入，不會出現在指令或檔案裡
    return subprocess.run(['curl', '-q', '--config', '-'], input=config.encode()).returncode


# 登入後的資料夾要已經放著這個網站，才會上傳
if curl(common + 'output = "/dev/null"\nurl = ' + q(base + 'member-42.html') + '\n'):
    sys.exit('Could not log in, or the login folder does not hold this site. Nothing was uploaded.')

files = []
for root, dirs, names in os.walk('.'):
    dirs[:] = [d for d in dirs if not d.startswith('.')]
    files += [os.path.relpath(os.path.join(root, n), '.') for n in names
              if not n.startswith('.') and n != 'README.md']
# 圖片和樣式先傳，網頁最後傳
files.sort(key=lambda f: (f.endswith('.html'), '/' not in f, f))
code = curl(common + 'fail-early\nftp-create-dirs\n'
            + ''.join(f'upload-file = {q(f)}\nurl = {q(base + f)}\n' for f in files))
if code:
    sys.exit(f'Upload stopped (curl {code}). Run the workflow again.')
print(len(files), 'files uploaded')
