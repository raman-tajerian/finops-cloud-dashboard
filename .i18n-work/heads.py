import re,json,glob,os
W="/dev-server/.i18n-work/"; d=json.load(open(W+"dict.json")); rev={v:k for k,v in d.items() if isinstance(v,str)}
os.chdir("/dev-server/src/routes")
for f in sorted(glob.glob("*.tsx")):
    if f in ("__root.tsx","teams.$teamId.tsx","teams.tsx"): continue
    s=open(f).read(); i=s.find("head:"); 
    if i<0: continue
    j=s.find("component:",i)
    block=s[i:j]
    q=r'''["']'''
    title=re.search(r'title: '+q+r'(.*?) · Fern'+q,block).group(1)
    desc=re.search(r'name: '+q+'description'+q+r', content: ["\'](.*?)["\'] \}',block).group(1)
    card=re.search(r'twitter:card'+q+r', content: '+q+r'(\w+)',block).group(1)
    tk=rev.get(title)
    if not tk: tk="head."+f[:-4].replace("-","").replace(".index","")+".title"; d[tk]=title
    name=re.sub(r'[^a-z]','',("overview" if f=="index.tsx" else f[:-4].replace(".index","")).lower())
    dk="head."+name+".description"; d[dk]=desc
    s=s[:i]+f'head: ({{ match }}) => pageHead(match.search, "{tk}", "{dk}", "{card}"),\n  '+s[j:]
    s='import { pageHead } from "@/lib/i18n/head";\n'+s
    open(f,"w").write(s); print(f,tk,dk)
d["head.team.title"]="{team} team"; d["head.team.description"]="Fern — {team} team costs, resources and budget showback."
d["head.root.description"]="Multi-cloud cost and sustainability dashboard"
json.dump(d,open(W+"dict.json","w"),indent=1,ensure_ascii=False)
