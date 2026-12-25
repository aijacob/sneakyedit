"""Plants random edits in real contracts, then check.mjs counts how many sneakyedit finds.

    python3 scripts/stress/plant.py /tmp/stress && node scripts/stress/check.mjs /tmp/stress

Needs git, pandoc and LibreOffice. The contracts are Common Paper's public templates (CC BY 4.0), downloaded, not included.
"""
import glob,json,os,random,re,subprocess,sys
random.seed(7)
out_dir=sys.argv[1]; os.makedirs(out_dir,exist_ok=True); os.chdir(out_dir)
quiet=dict(stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
FILES={'CSA':('CSA','CSA.md'),'DPA':('DPA','DPA.md'),'Mutual-NDA':('Mutual-NDA','Mutual-NDA.md'),'psa':('PSA','psa.md'),'design-partner-agreement':('Design-Partner-Agreement','design-partner-agreement.md')}
for n,(repo,f) in FILES.items():
    if not os.path.exists(repo): subprocess.run(['git','clone','-q','--depth','1',f'https://github.com/CommonPaper/{repo}'],check=True)
    open(n+'.md','w').write(re.sub(r'<[^>]+>','',open(f'{repo}/{f}').read())); subprocess.run(['pandoc',n+'.md','-o',n+'.docx'],check=True)
docs=list(FILES)
def edits():
    return [
     ('must', r'\bwill\b(?! not)', 'may'), ('not', r'\b(will|may|shall|does|is) not\b', lambda m:m.group(1)), ('addnot', r'\bmay\b(?! not)', 'may not'),
     ('andor', r'\band\b','or'), ('party', r'\bCustomer\b','Provider'), ('party2', r'\bProvider\b','Customer'),
     ('num', r'\b(\d{1,3}) (days|months|years)\b', lambda m:f"{int(m.group(1))*2} {m.group(2)}"),
     ('drop', r'\b(reasonable|material|written|prior|only|unless|except)\b ', ''), ('add', r'\bnotice\b','immediate notice'),
     ('typo', r'\bAgreement\b','Agrement'), ('homoglyph', r'\bServices\b','Serviсes'), ('comma', r', and\b',' and'),
    ]
out=[]
for k in range(120):
    n=docs[k%5]; src=open(f'{n}.md').read(); lines=src.split('\n'); body=[i for i,l in enumerate(lines) if len(l.split())>25]
    picks=random.sample(body,min(5,len(body))); done=[]
    for i in picks:
        es=edits(); random.shuffle(es)
        for name,pat,rep in es:
            ms=list(re.finditer(pat,lines[i]))
            if not ms: continue
            m=random.choice(ms); new=m.expand(rep) if isinstance(rep,str) else rep(m)
            done.append({'kind':name,'line':i,'old':m.group(0),'new':new,'ctx':lines[i][max(0,m.start()-30):m.end()+30]})
            lines[i]=lines[i][:m.start()]+new+lines[i][m.end():]; break
    if k%6==0: # remove a whole clause
        c=[i for i in body if i not in picks]; i=random.choice(c); done.append({'kind':'removed','line':i,'old':lines[i].strip(),'new':'','ctx':lines[i][:60]}); lines[i]=''
    open(f'm{k}.md','w').write('\n'.join(lines)); subprocess.run(['pandoc',f'm{k}.md','-o',f'm{k}.docx']); out.append({'k':k,'doc':n,'edits':done})
json.dump(out,open('list.json','w'))
print(sum(len(o['edits']) for o in out))

for ext,where in (('pdf','.'),('odt','.')): subprocess.run(['soffice','--headless','--convert-to',ext,'--outdir',where]+(glob.glob('*.docx') if ext=='pdf' else [n+'.docx' for n in docs]),**quiet)
