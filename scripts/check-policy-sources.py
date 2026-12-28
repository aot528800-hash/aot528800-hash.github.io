"""Read-only HTTP checks of approved public official URLs.
Usage: python scripts/check-policy-sources.py [--baseline path] > report.json
Never writes policy data. Fingerprint changes are review flags, not legal conclusions.
"""
import argparse,hashlib,json,re,urllib.request,urllib.parse,urllib.error,concurrent.futures
from datetime import datetime,timezone
from pathlib import Path
from html.parser import HTMLParser
ROOT=Path(__file__).resolve().parent.parent
class Text(HTMLParser):
    def __init__(self):super().__init__();self.parts=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        if tag in ('script','style','noscript'):self.skip+=1
    def handle_endtag(self,tag):
        if tag in ('script','style','noscript') and self.skip:self.skip-=1
    def handle_data(self,data):
        if not self.skip:self.parts.append(data)
def official_url(url):
    u=urllib.parse.urlsplit(url)
    return u.scheme=='https' and not u.username and not u.password and (u.hostname or '') in {'jw.cq.gov.cn','www.moe.gov.cn','czj.cq.gov.cn','www.mof.gov.cn','www.cq.gov.cn','jkw.mof.gov.cn','nmg.mof.gov.cn'}
class SafeRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        if not official_url(newurl):raise ValueError('Unexpected redirect host')
        return super().redirect_request(req,fp,code,msg,headers,newurl)
def inspect(s):
    result={'id':s['id'],'url':s['url'],'document':s['document'],'policyIds':s['policies'],'scope':s['reviewedScope']}
    try:
        if not official_url(s['url']):raise ValueError('URL not on official allowlist')
        client=urllib.request.build_opener(SafeRedirect())
        with client.open(urllib.request.Request(s['url'],headers={'User-Agent':'CQPUE-public-source-review/1.0','Cache-Control':'no-cache'}),timeout=18) as r:
            body=r.read(4*1024*1024+1)
            if len(body)>4*1024*1024:raise ValueError('Response exceeds bound')
            encoding=r.headers.get_content_charset() or 'utf-8'
            parser=Text();parser.feed(body.decode(encoding,errors='replace'))
            normalized=re.sub(r'\s+','', ''.join(parser.parts))
            result.update(status='fetched',httpStatus=r.status,finalUrl=r.geturl(),contentType=r.headers.get('Content-Type'),sha256=hashlib.sha256(body).hexdigest(),textSha256=hashlib.sha256(normalized.encode()).hexdigest(),textLength=len(normalized))
            if len(normalized)<150:result['status']='review_required_short_response'
    except urllib.error.HTTPError as e:result.update(status='http_error_review_required',httpStatus=e.code,error='HTTP '+str(e.code)+'；不可据此判定政策失效或撤下')
    except (TimeoutError,urllib.error.URLError) as e:result.update(status='network_unreachable_review_required',error=type(e).__name__+': '+str(e)[:180])
    except Exception as e:result.update(status='unexpected_response_review_required',error=type(e).__name__+': '+str(e)[:180])
    return result
def main():
    a=argparse.ArgumentParser();a.add_argument('--baseline',type=Path);args=a.parse_args()
    registry=json.loads((ROOT/'docs/policy-review/official-sources.json').read_text())
    previous={}
    if args.baseline:previous={s['id']:s for s in json.loads(args.baseline.read_text())['sources']}
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as ex:results=list(ex.map(inspect,registry['sources']))
    for r in results:
        old=previous.get(r['id'])
        if r['status']!='fetched':r['difference']='manual_review_fetch_failed'
        elif not old or old.get('status')!='fetched':r['difference']='new_snapshot_review_required'
        elif old.get('textSha256')!=r.get('textSha256') or old.get('finalUrl')!=r.get('finalUrl'):r['difference']='content_or_location_changed_review_required'
        elif old.get('sha256')!=r.get('sha256'):r['difference']='markup_changed_review_required'
        else:r['difference']='fingerprints_unchanged_not_legal_validity'
    print(json.dumps({'checkedAt':datetime.now(timezone.utc).isoformat(),'noPolicyChanges':True,'sources':results,'pendingSchoolSources':registry['pendingSchoolSources'],'notice':'只提供访问、哈希与位置差异线索；不表示政策仍有效或内容已核准。人工确认前不改正式数据。'},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
