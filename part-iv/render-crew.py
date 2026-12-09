#!/usr/bin/env python3
"""Build optional, offline original voice clips from the authorized local Kayock Voice service."""
from pathlib import Path
import base64,json,re,subprocess,sys,urllib.request
root=Path(__file__).resolve().parent
lines=re.findall(r"^  (\w+): \['(\w+)', '([^']+)', \d+, \d+\],", (root/'crew.mjs').read_text(), re.M)
assert len(lines)>=11 and len({x[0] for x in lines})==len(lines)
voices={'Helm':'am_michael','Science':'af_kore','Engineering':'bm_daniel','Computer':'onyx'}
url='http://127.0.0.1:8768/v1'
with urllib.request.urlopen(url+'/voices',timeout=10) as r:
 assert set(voices.values()) <= {v['voice'] for v in json.load(r)['data']}
dest=root/'crew-clips.mjs'
old={}
if dest.exists():
 payload=dest.read_text().split('export const clips = ',1)[1].rstrip().removesuffix(';')
 old=json.loads(payload)
clips={}
for key,speaker,line in lines:
 if key in old and key not in sys.argv[1:]:
  clips[key]=old[key]; continue
 req=urllib.request.Request(url+'/audio/speech', data=json.dumps({'input':line,'voice':voices[speaker],'model':'tts-1','response_format':'wav','speed':1}).encode(), headers={'Content-Type':'application/json'}, method='POST')
 with urllib.request.urlopen(req, timeout=45) as r:
  if v:=r.headers.get('X-Voice-Profile') or r.headers.get('X-Kayock-Voice'): assert v.lower()==voices[speaker],v
  raw=r.read(4000001)
 assert 5000<len(raw)<4000000
 mp3=subprocess.run(['ffmpeg','-nostdin','-hide_banner','-loglevel','error','-i','pipe:0','-c:a','libmp3lame','-ac','1','-ar','24000','-b:a','40k','-f','mp3','pipe:1'],input=raw,check=True,capture_output=True).stdout
 assert len(mp3)>3000
 clips[key]='data:audio/mpeg;base64,'+base64.b64encode(mp3).decode()
tmp=root/'crew-clips.tmp'
tmp.write_text('// Original mission lines rendered locally with stock Kayock Voice profiles.\nexport const clips = '+json.dumps(clips,separators=(',',':'))+';\n')
tmp.replace(root/'crew-clips.mjs')
print('Available',len(clips),'local crew clips,',sum(map(len,clips.values())),'encoded bytes')
