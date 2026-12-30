# The independent reference behind src/lib/__tests__/crescent-reference.json: sunset, moonset and Odeh's
# quantities from Skyfield and JPL DE440s, sharing no code or ephemeris with the app.
#   uv run --with skyfield python scripts/crescent-reference.py <dir for the ephemeris> <out.json>
# The fixture is a sample of its rows. The whole run (37 new moons, 12 cities, 5 evenings each) was
# compared on 2026-12-30: see crescent.test.ts for what it found.
import json,math,sys
from datetime import datetime,timedelta,timezone
import numpy as np
from skyfield.api import load,wgs84
from skyfield import almanac
load.directory=sys.argv[1]
ts=load.timescale(); e=load('de440s.bsp'); earth,sun,moon=e['earth'],e['sun'],e['moon']
P={'Mecca':(21.42,39.83),'Stockholm':(59.333,18.05),'Jakarta':(-6.167,106.8),'Lagos':(6.45,3.4),'Tromso':(69.65,18.96),
'Cape Town':(-33.93,18.42),'London':(51.508,-0.125),'New York':(40.714,-74.006),'Los Angeles':(34.05,-118.24),'Auckland':(-36.87,174.77),'Karachi':(24.87,67.05),'Punta Arenas':(-53.15,-70.92)}
t0=ts.utc(2026,6,10); t1=ts.utc(2029,5,20)
T,ph=almanac.find_discrete(t0,t1,almanac.moon_phases(e))
news=[t for t,p in zip(T,ph) if p==0]
out=[]
for n in news:
  for name,(la,lo) in P.items():
    g=wgs84.latlon(la,lo); obs=earth+g
    nd=n.utc_datetime()
    noon0=datetime(nd.year,nd.month,nd.day,12,tzinfo=timezone.utc)-timedelta(hours=lo/15)
    for k in (-1,0,1,2,3):
      noon=noon0+timedelta(days=k)
      a=ts.from_datetime(noon);b=ts.from_datetime(noon+timedelta(days=1))
      st,ok=almanac.find_settings(obs,sun,a,b)
      st=[x for x,y in zip(st,ok) if y]
      r=dict(place=name,lat=la,lon=lo,noon=noon.isoformat(),newMoon=nd.isoformat())
      if not st: r['sunset']=None; out.append(r); continue
      s=st[0]; r['sunset']=s.utc_datetime().isoformat()
      # To the end of the night: a moon still up at sunrise has no moonset to wait for.
      c=ts.from_datetime(s.utc_datetime()+timedelta(days=1))
      sr,o3=almanac.find_risings(obs,sun,s,c); sr=[x for x,y in zip(sr,o3) if y]
      if sr: c=sr[0]
      ms,o1=almanac.find_settings(obs,moon,s,c); mr,o2=almanac.find_risings(obs,moon,s,c)
      ms=[x for x,y in zip(ms,o1) if y]; mr=[x for x,y in zip(mr,o2) if y]
      up = (ms and (not mr or ms[0].tt<mr[0].tt)) if (ms or mr) else (obs.at(s).observe(moon).apparent().altaz()[0].degrees>0)
      m=ms[0] if up and ms else None
      u=m if m is not None else c if up else None
      r['moonset']=m.utc_datetime().isoformat() if m is not None else None
      tb=ts.from_datetime(s.utc_datetime()+(u.utc_datetime()-s.utc_datetime())*4/9) if u is not None else s
      S=obs.at(tb).observe(sun).apparent(); M=obs.at(tb).observe(moon).apparent()
      sa,sz,_=S.altaz(); ma,mz,d=M.altaz()
      E=S.separation_from(M).radians; sd=math.degrees(math.asin(1737.4/d.km))*60; W=sd*(1-math.cos(E))
      av=ma.degrees-sa.degrees; w=min(W,0.9); V=av-(-0.1018*w**3+0.7319*w**2-6.3226*w+7.1651)
      r.update(best=tb.utc_datetime().isoformat(),moonAlt=ma.degrees,moonAz=mz.degrees,sunAlt=sa.degrees,sunAz=sz.degrees,arcv=av,width=W,v=V)
      out.append(r)
json.dump(out,open(sys.argv[2],'w')); print(len(news),len(out))
