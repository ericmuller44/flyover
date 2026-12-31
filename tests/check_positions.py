import json,csv,math,statistics as S
from sgp4 import omm; from sgp4.api import Satrec
from skyfield.api import load,EarthSatellite,wgs84
d=json.load(open('shots/app.json'));ts=load.timescale(builtin=True);t=ts.utc(2026,12,30,23,50);o=wgs84.latlon(28.5383,-81.3792,0)
R={int(r['NORAD_CAT_ID']):r for r in csv.DictReader(open(__import__('os').environ.get('FLYOVER_DATA','/home/claude/data/')+'catalog.csv'))}
E=[];A=[];D=[]
for i,az,el,dist,lit,alt in d['sats']:
  s=EarthSatellite.from_omm(ts,R[i]);q=(s-o).at(t);e,a,r=q.altaz()
  x=math.radians; c=math.sin(x(el))*math.sin(x(e.degrees))+math.cos(x(el))*math.cos(x(e.degrees))*math.cos(x(az-a.degrees));E.append(math.degrees(math.acos(min(1,c))));D.append(abs(r.km-dist));A.append(abs(wgs84.height_of(s.at(t)).km-alt))
print('sats checked',len(E),'max pointing err deg %.4f'%max(E),'max range km %.3f'%max(D),'max alt km %.2f'%max(A))
