import json,os,shutil
from PIL import Image,ImageDraw,ImageFont
import pathlib;H=pathlib.Path(__file__).resolve().parent;os.chdir(H);t=open('template.html',encoding='utf-8').read()
import sys;V=sys.argv[1] if len(sys.argv)>1 else '2026.12.03-1'
FB={"apiKey":"AIzaSyAM_HfmcI0FZ_2ztncXYnkQ2aIxoynjUfw","authDomain":"torikera3-afec3.firebaseapp.com","projectId":"torikera3-afec3","storageBucket":"torikera3-afec3.firebasestorage.app","messagingSenderId":"504219934521","appId":"1:504219934521:web:9671cb643eb5a1ca7152e8"}
OWNER_FP='d078e6a0ba836b29' # 持ち主のアドレスの指紋（アドレスそのものは公開の置き場所に書かない。作り方は template.html の mailFp）
APPCHECK='' # App Check のサイトキー（torikera3/src/core.js の APPCHECK_KEY と同じもの）
FONT='/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc'
apps={
'tokumol-choubo':dict(LOGO='<img class="logo" src="logo.png" alt="徳島モルックの会">',TITLE='徳モル 出納帳',SHORT='徳モル帳簿',SUB='徳島モルックの会',COLORNOTE='藍とアーミーグリーン（会のチームカラー）',THEMECOLOR='#1f3d66',
 BG='#f4f6f0,#121612',PAPER='#fbfcf8,#1b211b',RULE='#c9d4bf,#344033',MAIN='#1f3d66,#9fbde3',SUBC='#556030,#b9c48a',
 MEMOPH='例）体験会のモルック道具代',OPENLABEL='はじめの残高（帳簿をつけ始めた時点で、それぞれの置き場所にあったお金）',OPENHINT='メモ帳の記録を入れる前の残高があれば、ここに入れます。',
 icon=('帳','#1f3d66','#556030','徳モル'),
 cfg=dict(book='tokumol',fund='金庫（現金）',places=['金庫（現金）','銀行口座'],fundAlias=['会のお金'],people=['マルック','会長'],opening=True,bigLabel='会のお金の残高（精算をすべて済ませた後）',
  inCats=['大会・イベント','グッズ・制作物','協賛・寄付','普及・体験会','大会との受け渡し','その他'],outCats=['大会・イベント','グッズ・制作物','協賛・寄付','普及・体験会','大会との受け渡し','その他'],
  link=dict(book='torikera',cat='大会との受け渡し',otherCat='会との受け渡し',otherShort='大会',otherFund='大会の封筒'))),
'taikai-seisan':dict(LOGO='',TITLE='大会精算',SHORT='大会精算',SUB='徳島モルックの会 主催大会',COLORNOTE='深い森の緑と黄土色（会の大会の旗の色）',THEMECOLOR='#2c4a37',
 BG='#f5f4ef,#141511',PAPER='#fcfbf7,#1d1f19',RULE='#d6d1bd,#3a3a2e',MAIN='#2c4a37,#9ccbad',SUBC='#8a5f12,#e0b45c',
 MEMOPH='例）優勝賞品のモルックセット',OPENLABEL='',OPENHINT='',
 icon=('算','#2c4a37','#8a5f12','大会精算'),
 cfg=dict(book='torikera',multi=True,fund='大会の封筒',kinkos={'徳モルの金庫':'金庫（現金）','徳モルの口座':'銀行口座'},fundAlias=['大会のお金'],people=['マルック','会長'],opening=False,bigLabel='大会そのものの収支',ownResult=True,
  inCats=['参加費','協賛金','物販','会との受け渡し','その他'],outCats=['会場費','賞品・記念品','備品・道具','印刷・制作','当日の運営','交通費','会との受け渡し','その他'],
  link=dict(book='tokumol',cat='会との受け渡し',otherCat='大会との受け渡し',otherShort='徳モル',otherFund='金庫（現金）'))),
}
def icon(ch,c1,c2,label,size,path):
  S=512;im=Image.new('RGB',(S,S),'#fbfcf8');d=ImageDraw.Draw(im)
  d.rectangle([0,0,S,118],fill=c1)
  f1=ImageFont.truetype(FONT,64,index=0);w=d.textlength(label,font=f1);d.text(((S-w)/2,22),label,font=f1,fill='#ffffff')
  f2=ImageFont.truetype(FONT,250,index=0);w=d.textlength(ch,font=f2);d.text(((S-w)/2,135),ch,font=f2,fill=c1)
  d.rectangle([96,440,416,450],fill=c2);d.rectangle([96,464,416,474],fill=c2)
  im.resize((size,size),Image.LANCZOS).save(path)
for k,a in apps.items():
  os.makedirs('../'+k,exist_ok=True)
  s=t.replace('__VERSION__',V).replace('__CFG__',json.dumps(a['cfg'],ensure_ascii=False).replace('<','\\u003c')).replace('__FBCONFIG__',json.dumps(FB)).replace('__OWNER_FP__',OWNER_FP).replace('__APPCHECK__',APPCHECK)
  for key,val in a.items():
    if key not in('cfg','icon'): s=s.replace('__'+key+'__',val)
  bad=[l for l in s.split('\n') if '__' in l and '__proto__' not in l]
  assert not bad,bad[:3]
  open(f'../{k}/index.html','w',encoding='utf-8').write(s)
  json.dump({"version":V},open(f'../{k}/version.json','w'))
  files=['./','manifest.json','icon-180.png','icon-192.png']+(['logo.png'] if a['LOGO'] else [])
  open(f'../{k}/sw.js','w',encoding='utf-8').write(open('sw.js',encoding='utf-8').read().replace('__V__',V).replace('__K__',k).replace('__FILES__',json.dumps(files)))
  json.dump({"name":a['TITLE'],"short_name":a['SHORT'],"start_url":"./","display":"standalone","background_color":a['BG'].split(',')[0],"theme_color":a['THEMECOLOR'],
    "icons":[{"src":"icon-192.png","sizes":"192x192","type":"image/png"},{"src":"icon-512.png","sizes":"512x512","type":"image/png"}]},open(f'../{k}/manifest.json','w',encoding='utf-8'),ensure_ascii=False)
  for sz in(180,192,512): icon(*a['icon'],sz,f'../{k}/icon-{sz}.png')
  if a['LOGO']: shutil.copy('logo-tokumol.png',f'../{k}/logo.png')
print('ok')

# 旧トリケラスリー精算のURLは大会精算へ（ホーム画面に追加した古いアプリも、版の確認でここに来て移る）
os.makedirs('../torikera-seisan',exist_ok=True)
open('../torikera-seisan/index.html','w',encoding='utf-8').write('''<!DOCTYPE html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>大会精算へ移りました</title>
<meta http-equiv="refresh" content="0;url=../taikai-seisan/?t=torikera"><script>location.replace('../taikai-seisan/?t=torikera'+location.hash)</script></head>
<body style="font-family:sans-serif;padding:24px;line-height:1.7">トリケラスリー精算は「大会精算」に移りました。<a href="../taikai-seisan/?t=torikera">大会精算を開く</a>。ホーム画面のアイコンも、大会精算を開いて追加し直してください。</body></html>''')
json.dump({"version":"9999.99.99"},open('../torikera-seisan/version.json','w'))
for f in ('manifest.json','icon-180.png','icon-192.png','icon-512.png'):
  try: os.remove('../torikera-seisan/'+f)
  except FileNotFoundError: pass
