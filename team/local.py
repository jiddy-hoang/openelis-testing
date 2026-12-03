"""Published OpenELIS 3.3.0 baseline; Python standard library + Docker Compose."""
import argparse
import datetime
import http.cookiejar
import json
import pathlib
import secrets
import shutil
import ssl
import subprocess
import time
import urllib.request
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parent
RUNTIME = ROOT / 'runtime'
LOCAL = RUNTIME / '.local'
ENV = LOCAL / 'runtime.env'
BASE = 'https://localhost:18443'

def prepare():
    LOCAL.mkdir(exist_ok=True)
    if not (LOCAL / 'configs').exists():
        shutil.copytree(RUNTIME / 'configs', LOCAL / 'configs')
    if not ENV.exists():
        values = {
            'OE_DB_PASSWORD': secrets.token_hex(20),
            'ADMIN_PASSWORD': secrets.token_hex(20),
            'SSL_KEYSTORE_PASSWORD': secrets.token_hex(16),
            'SSL_TRUSTSTORE_PASSWORD': secrets.token_hex(16),
            'OE_ENCRYPTION_PASSWORD': secrets.token_hex(24),
            'SSL_KEYSTORE_PATH': '/etc/openelis-global/keystore',
            'SSL_TRUSTSTORE_PATH': '/etc/openelis-global/truststore',
        }
        ENV.write_text(''.join(f'{k}={v}\n' for k,v in values.items()), encoding='utf-8')

def compose(*args, capture=False, check=True):
    return subprocess.run(['docker','compose','--env-file',str(ENV),'-f',str(RUNTIME/'compose.json'),*args],
                          cwd=RUNTIME, text=True, capture_output=capture, check=check)

def check_ready(timeout):
    tls = LOCAL / 'tls'
    tls.mkdir(exist_ok=True)
    cid = compose('ps','-a','-q','certs',capture=True).stdout.strip()
    if not cid:
        raise SystemExit('No certificates container; run: python team/local.py up')
    subprocess.run(['docker','cp',f'{cid}:/etc/ssl/certs/apache-selfsigned.crt',str(tls/'localhost.crt')],check=True,capture_output=True)
    context = ssl.create_default_context(cafile=str(tls/'localhost.crt'))
    # Validate the private local certificate and hostname, never disable TLS validation.
    jar = http.cookiejar.CookieJar()
    client = urllib.request.build_opener(urllib.request.ProxyHandler({}),urllib.request.HTTPSHandler(context=context),urllib.request.HTTPCookieProcessor(jar))
    deadline=time.monotonic()+timeout
    last='not ready'
    while time.monotonic()<deadline:
        try:
            with client.open(BASE+'/',timeout=15) as response:
                html=response.read().decode('utf-8')
                assert response.status==200 and '<html' in html.lower(), 'Frontend HTML missing'
            with client.open(BASE+'/api/OpenELIS-Global/session',timeout=15) as response:
                session=json.load(response)
                assert isinstance(session.get('authenticated'),bool), 'Backend session endpoint not ready'
            login_data=urllib.parse.urlencode({'loginName':'admin','password':'adminADMIN!'}).encode()
            request=urllib.request.Request(BASE+'/api/OpenELIS-Global/ValidateLogin?apiCall=true',data=login_data,
                                           headers={'Content-Type':'application/x-www-form-urlencoded'})
            with client.open(request,timeout=20) as response:
                assert response.status==200, 'Login failed'
                response.read()
            with client.open(BASE+'/api/OpenELIS-Global/session',timeout=15) as response:
                session=json.load(response)
                assert session.get('authenticated') is True, 'Admin session not authenticated'
            result={'verified_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),
                    'release':'3.3.0','base_url':BASE,'tls_verified':True,
                    'frontend_status':200,'backend_session_status':200,'admin_login_verified':True,
                    'scope':'Published images only. Startup/login verified; no source build or full workflow test implied.'}
            (LOCAL/'verification.json').write_text(json.dumps(result,indent=2),encoding='utf-8')
            print(json.dumps(result,indent=2))
            return
        except Exception as error:
            last=str(error)
            print('Waiting for application:', last[:160],flush=True)
            time.sleep(10)
    raise SystemExit('Readiness failed: '+last)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['up','check','status','logs','down','config'])
    parser.add_argument('--timeout',type=int,default=900)
    args=parser.parse_args()
    prepare()
    if args.action=='up':
        compose('config','--quiet')
        compose('pull')
        compose('up','-d','--no-build')
        print('Started. Run python team/local.py check to wait for readiness.')
    elif args.action=='check':
        check_ready(args.timeout)
    elif args.action=='status':
        compose('ps','-a')
    elif args.action=='logs':
        compose('logs','--tail','100')
    elif args.action=='down':
        compose('down')
    else:
        compose('config','--quiet')
        print('Compose configuration valid; local secrets are not printed.')

if __name__=='__main__':
    main()
