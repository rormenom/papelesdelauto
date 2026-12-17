import json,sys,os
import pathlib; P=str(pathlib.Path(__file__).parent)+"/"
cfg=json.load(open(P+"firebase.json")) if os.path.exists(P+"firebase.json") else {"apiKey":""}
part=lambda n: open(P+n).read()
N=part("nube.js").replace("%%FIREBASE%%",json.dumps(cfg,indent=2))
t=part("plantilla.html").replace("%%A%%",part("partA.js")).replace("%%B%%",part("partB.js")).replace("%%C%%",part("partC.js")).replace("%%NUBE%%",N).replace("%%APP%%",part("app.js"))
open(sys.argv[1] if len(sys.argv)>1 else P+"index.html","w").write(t)
