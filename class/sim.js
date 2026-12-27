// flight model, metres and seconds. l and r are toggle positions, 0 up to 1 down
const ss=(a,b,x)=>{x=Math.max(0,Math.min(1,(x-a)/(b-a)));return x*x*(3-2*x)},cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const KT=.514444;
class Fly{constructor(o){Object.assign(this,{x:0,z:0,h:300,hd:0,v:11.5,s:3.9,w:0,l:0,r:0,cl:0,cr:0,st:0,bk:0,land:0,wind:[0,0],bank:0,pit:0},o)}
 step(dt){if(this.land)return;const k=1-Math.exp(-dt/.13);this.l+=(this.cl-this.l)*k;this.r+=(this.cr-this.r)*k;const b=(this.l+this.r)/2,d=this.r-this.l,lo=Math.min(this.l,this.r);
  this.bk=lo>.9?this.bk+dt:Math.max(0,this.bk-dt*3);this.st+=((this.bk>2.2&&this.h>1?1:0)-this.st)*(1-Math.exp(-dt/.5));
  const vt=11.5*(1-.62*b)*(1-.75*this.st);this.v+=(vt-this.v)*(1-Math.exp(-dt/1.7));
  const wt=d*(.55+1.1*lo)*(1-this.st);this.w+=(wt-this.w)*(1-Math.exp(-dt/.45));
  const sk=Math.max(.12,3.9-1.1*ss(0,.55,b)+.7*ss(.6,1,b)-(this.v-vt)*.62+5.5*d*d*(1-.5*lo)+6*this.st);this.s+=(sk-this.s)*(1-Math.exp(-dt/.32));
  this.hd=wrap(this.hd+this.w*dt);const g=this.h<150?.75+.25*cl(this.h/60):1;this.vx=Math.sin(this.hd)*this.v+this.wind[0]*g;this.vz=-Math.cos(this.hd)*this.v+this.wind[1]*g;this.x+=this.vx*dt;this.z+=this.vz*dt;this.h-=this.s*dt;
  this.bank=Math.atan(this.v*this.w/9.8)*1.15;this.pit+=(cl((vt-this.v)*.05,-.3,.3)-this.pit)*(1-Math.exp(-dt/.4));
  if(this.h<=0){this.h=0;this.land=1;this.hit={vs:this.s,gs:Math.hypot(this.vx,this.vz),bank:Math.abs(this.bank),hd:this.hd,x:this.x,z:this.z}}}
 // steer a ground track (radians) holding some brake
 steer(track,br=0,lim=.45){const wx=this.wind[0],wz=this.wind[1],px=Math.cos(track),pz=Math.sin(track),cw=wx*px+wz*pz,crab=Math.asin(cl(-cw/Math.max(this.v,3),-.95,.95)),e=wrap(track+crab-this.hd),d=cl(e*1.1-this.w*.7,-lim,lim);this.cl=cl(br+Math.max(0,-d));this.cr=cl(br+Math.max(0,d))}}
