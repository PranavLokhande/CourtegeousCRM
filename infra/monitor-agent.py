#!/usr/bin/env python3
"""Linux telemetry agent. Run without root; it never executes remote commands."""
import json, os, time, urllib.request, urllib.error
API_URL=os.environ["COS_API_URL"].rstrip("/")
SERVER_ID=os.environ["COS_SERVER_ID"]
TOKEN=os.environ["COS_AGENT_TOKEN"]
INTERVAL=max(30,int(os.environ.get("COS_INTERVAL","60")))
CHECKS=json.loads(os.environ.get("COS_CHECKS","[]"))
def cpu():
    with open("/proc/stat") as f: return [int(x) for x in f.readline().split()[1:9]]
def collect():
    a=cpu();time.sleep(1);b=cpu();total=sum(b)-sum(a);idle=(b[3]+b[4])-(a[3]+a[4])
    pct=100*(1-idle/max(1,total))
    with open("/proc/meminfo") as f: mem={line.split(":")[0]:int(line.split()[1]) for line in f if ":" in line}
    disk=os.statvfs("/");used=100*(1-disk.f_bavail/max(1,disk.f_blocks))
    checks=[]
    for x in CHECKS:
        start=time.monotonic();up=False
        try:
            with urllib.request.urlopen(x["url"],timeout=8) as r: up=200<=r.status<400
        except (OSError,urllib.error.URLError): pass
        checks.append({"name":str(x["name"])[:100],"up":up,"latency_ms":min(60000,int((time.monotonic()-start)*1000))})
    return {"server_id":SERVER_ID,"cpu":round(max(0,min(100,pct)),2),"memory":round(100*(1-mem["MemAvailable"]/mem["MemTotal"]),2),"disk":round(max(0,min(100,used)),2),"load":os.getloadavg()[0],"checks":checks}
while True:
    try:
        req=urllib.request.Request(API_URL+"/api/agent/metrics",data=json.dumps(collect()).encode(),headers={"Authorization":"Bearer "+TOKEN,"Content-Type":"application/json"},method="POST")
        with urllib.request.urlopen(req,timeout=15) as res: print("Telemetry accepted:",res.status,flush=True)
    except Exception as e: print("Telemetry failed:",type(e).__name__,flush=True)
    time.sleep(INTERVAL)
