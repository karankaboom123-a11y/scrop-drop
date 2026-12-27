// each scene: start(W,U) returns {step(dt,t)}. U gives the caption, readings, option values
const EAST=[1,0],deg=r=>Math.round((r*180/Math.PI+360)%360),kt=v=>Math.round(v/KT),P3=(f,y=0)=>V(f.x,f.h+1.5+y,f.z),RED=0xff5145,GRN=0x4fc97e,ORG=0xf0c27a,BLU=0x6fb2e6;
// camera behind the jumper: your left is the left of the screen
const behind=(W,f,dt,snap,di=18,el=.24,up=1.8,off=0)=>W.cam(P3(f,up),f.hd+Math.PI+off,el,di,dt,snap);
// heading that makes the ground path `tr` in this wind
const aim=(f,tr)=>{const c=f.wind[0]*Math.cos(tr)+f.wind[1]*Math.sin(tr),crab=Math.asin(cl(-c/Math.max(f.v,3),-.95,.95));return{crab,hd:wrap(tr+crab)}};

// HOW A LESSON WORKS
// Lessons 1 to 8 are short steps, and the pupil flies every one. A step is
//   {n: name, y: what to do, t: what the demonstration shows, dn: how far the down key pulls, slow: 1 lets the keys come up slowly}
// start(W,U) runs again for every step, for "Try again" and for "Show me".
//   U.step   which step runs             U.man    1: the pupil flies, 0: the demonstration runs ("Show me")
//   U.tries  how often it was flown      U.set    puts the toggles somewhere at the start
//   U.say    the one short order         U.done   (ok, text) ends the turn. The flight goes on, so the pupil can keep playing
// Where the jumper looks: f.look = -1 left or 1 right, a moment before a turn. f.eye = [x, height, z] of what they keep in sight.
// The hands follow the toggles by themselves.
// The jumper is always seen from behind, so left and right match the hands.
// To add a step: add a line to `steps`, then what happens in it under `me` (pupil) and under `!me` (demonstration).
const stalled=f=>f.st>.4,uneven=f=>Math.abs(f.l-f.r)>.2;
const SC=[
// 1 brakes
{hand:1,steps:[
  {n:'Let both up: full speed',slow:1,y:'You start slowly, with both toggles pulled down. Let both come up and watch the speed rise.',t:'The two toggles are your brakes and your steering. With both up, the canopy flies at full speed.'},
  {n:'Half brakes: slower',dn:.5,y:'Pull both toggles down together to the middle. Hold them there for 3 seconds.',t:'Both down to the middle. You fly slower and come down more slowly. This is half brakes.'},
  {n:'Deep brakes: careful',dn:.84,y:'Pull both down slowly, past the middle, almost to the bottom. Hold for 3 seconds. Do not go all the way.',t:'Very slow, close to the stall, where the wing stops flying. The canopy answers poorly here.'},
  {n:'Let up slowly',slow:1,y:'Both toggles are down. Keep your thumbs on them and let both up slowly. Take about 3 seconds.',t:'If you let both up suddenly, the canopy dives before it settles. Let up slowly and it stays calm.'}],
start(W,U){
  const J=W.jumper(1),k=U.step,me=U.man,b0=me?[.6,0,0,.7][k]:0,f=new Fly({h:420,z:200,l:b0,r:b0,cl:b0,cr:b0,v:11.5*(1-.62*b0),s:3.9-1.1*ss(0,.55,b0)+.7*ss(.6,1,b0)});
  W.setWind([0,0]);W.shz=9;W.setSun(Math.PI-.7);if(b0)U.set(b0,b0);
  let q=0,ok=0,end=0,snap=1,t0=null,deep=0;
  const show=t=>{const b=k===0?0:k===1?.5*ss(1.5,2.6,t)*(1-ss(10,11.5,t)):k===2?.86*ss(1.5,3.5,t)*(1-ss(9,11.5,t)):t<6?.7*ss(.5,1.6,t)*(1-ss(3,3.2,t)):.7*ss(6,7,t)*(1-ss(8,11,t));f.cl=f.cr=b;
    U.say(k===0?'Both up: fast, ready for a flare':k===1?(b>.3?'Both halfway: slower and calmer':'Toggles up'):k===2?(b>.6?'Deep brakes: close to the stall':'Toggles up'):t<3?'Brakes on':t<6?'Let go suddenly: the canopy dives':t<8?'Brakes on again':'Let up slowly: it stays calm',k===3&&t>3&&t<6?'mid':'')};
  const turn=dt=>{const b=(f.l+f.r)/2,win=(t,d)=>{end=1;U.say(t,'ok');U.done(1,d)};
    if(k===0){U.say(b>.3?'Let both toggles up':uneven(f)?'Let the other one up too':'Toggles up. Feel the speed come');if(b<.1&&f.v>10.9)win('Full speed',`Toggles up is full speed, about ${kt(f.v)} knots here. Every good landing starts like this.`)}
    else if(k===1||k===2){const lo=k===1?.33:.72,hi=k===1?.72:.92,hit=b>lo&&b<hi&&!uneven(f);ok=hit?ok+dt:Math.max(0,ok-dt);
      if(stalled(f)&&!deep){deep=1;if(k===2){end=1;U.say('Stalled. Let both up smoothly','bad');U.done(0,'You held both at the very bottom and the wing stopped flying. Let both up smoothly. Next time, stop a little higher.');return}}
      U.say(stalled(f)?'Stalled. Let both up smoothly':hit?`Good. Hold it: ${Math.min(3,Math.ceil(ok))} of 3`:uneven(f)?'Pull both the same':b>=hi?'Too deep. Up a little':k===1?'Pull both to the middle':'Both deeper, slowly',hit?'ok':'');if(!stalled(f))deep=0;
      if(ok>3)win(k===1?'Half brakes':'Deep brakes',k===1?'You fly slower and sink more slowly. Half brakes gives you time and flat turns.':'This is slow and soft, and close to the stall. Use it only with height to spare.')}
    else{if(t0===null&&b<.6)t0=q;U.say(t0===null?'Let both up, slowly':'Slowly. Keep your hands on them');if(b<.1){const T=q-t0,s=T.toFixed(1);if(T>1.4)win('Smooth',`You took ${s} seconds and the canopy stayed calm. Always let up like this, above all near the ground.`);else{end=1;U.say('It dived','bad');U.done(0,`You let go in ${s} seconds and the canopy dived. Keep holding the toggles and take about 3 seconds.`)}}}};
  return{get f(){return f},step(dt){q+=dt;if(!me)show(q%12);else if(!end)turn(dt);
    f.step(dt);if(f.h<200){f.h=420;snap=1}if(f.z<-420){f.z=300;snap=1}J.set(f);behind(W,f,dt,snap,16,.2,2.1,.35);snap=0;
    U.read([['Forward',kt(f.v)+' kt'],['Descent',f.s.toFixed(1)+' m/s'],['Toggles',Math.round((f.l+f.r)*50)+' %']])}}}},
// 2 turns
{hand:1,steps:[
  {n:'One hand turns you',dn:.5,y:'Pull the right toggle and turn right. Let it up. Then pull the left toggle until you face forward again.',t:'Right toggle down: you turn right. Left toggle down: you turn left. You always turn toward the lower hand.'},
  {n:'A hard turn dives',dn:.5,y:'You are high, so it is safe to feel this once. Start with both up. Pull the right toggle all the way down and watch the height.',t:'Toggles up, then one pulled all the way down. The canopy banks steeply and drops. Never do this low.'},
  {n:'Flat turn to the right',dn:.5,y:'Pull both toggles halfway. Then pull the right one deeper until you face the green arrow. Lose less than 17 m.',t:'Both toggles halfway down. Then pull one a little deeper. The canopy stays flat and keeps its height.'},
  {n:'Flat turn to the left',dn:.5,y:'The same to the left, with less help. Both halfway first, then the left one deeper. Lose less than 17 m.',t:'The same turn, to the left: both halfway, then the left one a little deeper.'}],
start(W,U){
  const J=W.jumper(1),me=U.man,k=U.step,sg=k===3?-1:1,flat=k>1,side=sg>0?'right':'left';W.setWind([0,0]);W.shz=9;W.setSun(Math.PI-.7);W.arrow('g',GRN).g.scale.set(2,1,2);
  let f,q,h0,h1,end,snap,ph=0,mx=0;const go=()=>{f=new Fly({h:300,z:60});q=0;h0=h1=null;end=0;snap=1;ph=0;mx=0};go();
  const pull=(hi,lo)=>{if(sg>0){f.cr=hi;f.cl=lo}else{f.cl=hi;f.cr=lo}};
  const show=a=>{
    if(k===0){const t=q%13;f.cr=t>1.5&&t<5?.6:0;f.cl=t>7.5&&t<11?.6:0;U.say(f.cr?'Right hand down: turning right':f.cl?'Left hand down: turning left':'Both up: straight ahead');if(f.h<160)go();return}
    const half=flat?.5:0;pull(q<3?half:end?half:flat?.85:1,half);if(q>3&&h0===null)h0=f.h;if(h0!==null&&!end&&a>1.4){end=q;h1=f.h}
    U.say(q<3?(flat?'Both toggles halfway down':'Toggles up, full speed'):!end?(flat?`${sg>0?'Right':'Left'} hand a little deeper`:'Right toggle all the way down'):`Turned 90 degrees. Lost ${Math.round(h0-h1)} m`,end?(flat?'ok':'mid'):'');if(end&&q-end>4.5)go()};
  const turn=a=>{const d=(f.r-f.l)*sg;
    if(k===0){if(!ph){U.say(d<-.15?'That is the left one':f.r>.3?'Turning right. Keep it down':'Pull the right toggle down');if(a>.8)ph=1}
      else{U.say(f.l>.3?'Turning left. Keep it down':f.r>.25?'Let the right one up':'Now pull the left toggle down');if(a<.12){end=q;U.say('You face forward again','ok');U.done(1,'You always turn toward the hand that is lower. The more you pull, the faster you turn.')}}
      if(f.h<50)go();return}
    if(h0===null&&Math.abs(d)>.12)h0=f.h;mx=Math.max(mx,d);const lost=h0===null?0:h0-f.h,L=Math.round(lost);
    U.say(stalled(f)?'Stalled. Let both up smoothly':a<-.3?`That is the wrong way. Pull the ${side} one`:h0===null?(!flat?(Math.max(f.l,f.r)>.2?'Both up first':'Now the right one, all the way'):Math.min(f.l,f.r)>.35?`Good. Now the ${side} one deeper`:'Pull both halfway first'):!flat&&mx<.75?'All the way down':`Turned ${Math.max(0,Math.round(a*57.3))}°, lost ${L} m`,!flat&&lost>9?'mid':'');
    if(a>1.42){end=q;h1=f.h;
      if(!flat)mx>.7?U.done(1,`One quarter turn cost you ${L} m, and you were still diving. Low down, that means hitting the ground in a dive.`):U.done(0,'That was a gentle turn. Let both up, then pull the right toggle all the way down.');
      else{const ok=lost<17;U.done(ok,ok?`You turned 90 degrees and lost only ${L} m.`:`You turned, but lost ${L} m. Pull both toggles halfway first, then the ${side} one deeper.`)}}};
  return{get f(){return f},step(dt){q+=dt;const a=f.hd*sg;if(!me)show(a);else if(!end)turn(a);{const t=q%13;f.look=end?0:me?(k===0?(ph?-1:q>.8?1:0):h0===null?sg:0):k===0?(t>.5&&t<1.6?1:t>6.5&&t<7.6?-1:0):q>1.9&&q<3.1?sg:0}
    f.step(dt);if(me&&end&&f.h<60){f.h=300;snap=1}J.set(f);if(k===0)W.arrows.g.g.visible=false;else W.arrows.g.set(P3(f,-2.6),V(sg*6,0,0));
    behind(W,f,dt,snap,18,.24);snap=0;U.read([['Turned',Math.abs(Math.round(f.hd*57.3))+' °'],['Height lost',Math.max(0,Math.round(h0===null?0:h0-(h1??f.h)))+' m'],['Bank',Math.round(Math.abs(f.bank)*57)+' °']].slice(k?0:2))}}}},
// 3 wind
{hand:1,steps:[
  {n:'No wind',dn:.5,y:'There is no wind. Pull one toggle and turn half way round. Watch the speed over the ground: it does not change.',t:'The canopy flies about 20 knots through the air. With no wind, the ground goes by at the same 20 knots.'},
  {n:'Face the wind: slow',dn:.5,y:'The blue arrows are the wind, 10 knots. Turn until they point straight at you. Then hold it for 2 seconds.',t:'The wind comes at you and holds you back. Only 10 knots over the ground. This is how you land.'},
  {n:'Wind behind you: fast',dn:.5,y:'Now turn the other way: put the wind behind you and hold it for 2 seconds. Watch the speed.',t:'Now the same wind pushes from behind and adds to your speed. Good for covering distance, bad for landing.'},
  {n:'Across the wind: stay on the line',dn:.5,y:'The wind pushes you off the white line. Point a little into the wind, to the left, and stay on the line for 4 seconds.',t:'Point straight along the white line and the wind carries you off it. Point partly into the wind and you stay on it.'}],
start(W,U){
  const J=W.jumper(1),me=U.man,k=U.step,w=k===0?0:10*KT,A=10.3,H=38,cross=k===3;W.setWind([0,w]);W.shz=9;W.setSun(k===2?.7:cross?Math.PI/2+2.4:Math.PI-.7);
  for(const n of['w','v'])W.arrow(n,BLU).g.scale.set(1.7,1,1.7);const lw=W.label('Wind 10 kt','b');lw.on=false;
  const rnd=(Math.random()<.5?-1:1),hd=me?[0,rnd*(1.7+Math.random()*.9),rnd*Math.random()*.4,Math.PI/2][k]:[0,0,Math.PI,Math.PI/2][k],f=new Fly({h:H,x:cross?-110:0,z:k===2&&!me?-100:cross?0:me&&k===2?0:100,hd,v:A});f.wind=[0,w];
  if(cross){const d=W.dot('l',0xffffff,90,.55);for(let i=0;i<90;i++)d.add(-130+i*3.2,.5,0)}
  let q=0,ok=0,end=0,snap=1,tot=0,was=hd;
  const win=(t,d)=>{end=1;f.look=0;U.say(t,'ok');U.done(1,d)};
  const turn=dt=>{
    if(k===0){tot+=Math.abs(wrap(f.hd-was));was=f.hd;U.say(tot<.3?'Pull one toggle down':'Keep turning. The speed stays the same');if(tot>2.8)win('Still 20 knots','With no wind, every direction is the same: 20 knots over the ground. Wind changes that, as you see next.')}
    else if(k<3){const g=k===1?0:Math.PI,e=wrap(g-f.hd),in1=Math.abs(e)<.28;ok=in1?ok+dt:0;f.look=in1?0:e>0?1:-1;U.say(in1?(k===1?'You face the wind. Hold it':'The wind is behind you. Hold it'):k===1?(e>0?'Pull the right toggle':'Pull the left toggle'):Math.abs(f.r-f.l)>.2?'Keep turning':'Pull one toggle down',in1?'ok':'');
      if(ok>2)win(k===1?'Slow over the ground':'Fast over the ground',k===1?'20 knots minus 10 leaves only 10 knots over the ground. That is a slow, safe landing.':'20 knots plus 10 makes 30 knots over the ground. Good to get somewhere, much too fast to land.')}
    else{const e=wrap(Math.PI/2-Math.asin(w/A)-cl(f.z*.03,-.5,.5)-f.hd)-f.w*.9,on=Math.abs(f.z)<10&&Math.abs(f.vz||9)<2.2;ok=on?ok+dt:Math.max(0,ok-dt*2);f.look=on||Math.abs(e)<.16?0:Math.sign(e);
      U.say(on?`On the line. Hold it: ${Math.min(4,Math.ceil(ok))} of 4`:Math.abs(e)<.16?'Good. Hold this direction':e<0?'Pull the left toggle a little':'Pull the right toggle a little',on?'ok':'');if(ok>4)win('Straight along the line','Your nose points partly into the wind, but your path is straight. You use this on the second leg of the pattern.')}};
  return{get f(){return f},step(dt){q+=dt;
    if(cross&&!me){const t=q%22;if(t<dt*1.5){f.x=-110;f.z=0;f.hd=Math.PI/2;snap=1}const c=t<8?0:Math.asin(w/A)+cl(f.z*.03,-.1,.45)*ss(8,9,t);f.hd+=wrap(Math.PI/2-c-f.hd)*(1-Math.exp(-dt*1.6));f.cl=t>8&&t<9.6?.35:0;f.look=t>6.9&&t<8.1?-1:0;U.say(t<8?'Pointing along the line: drifting off':'Pointing into the wind: back to the line',t<8?'mid':'ok')}
    f.step(dt);if(!me&&k<3)f.hd=hd;f.h=H;f.v=A;f.s=1;const gs=Math.hypot(f.vx,f.vz);
    for(const c of['x','z'])if(Math.abs(f[c])>150){f[c]*=-.98;snap=1}
    if(!me&&k<3)U.say(['20 knots over the ground','Only 10 knots over the ground','30 knots over the ground'][k]);if(me&&!end)turn(dt);
    J.set(f);const p=P3(f,-1);for(const[n,s]of[['w',-1],['v',1]])if(w)W.arrows[n].set(p.clone().add(V(s*3.4,0,-6)),V(0,0,11));else W.arrows[n].g.visible=false;if(w)lw.set(p.clone().add(V(3.4,.6,-6)));
    behind(W,f,dt,snap,20,.42);snap=0;U.read([['Over the ground',kt(gs)+' kt'],['Through the air','20 kt']])}}}},
// 4 pattern
{hand:1,steps:[
  {n:'Leg 1, with the wind',dn:.5,y:'The landing path has three straight legs, like three sides of a box. This is the first: away from the target. Follow the gold arrow to the turn point.',t:'Pass beside the target, going away from it. The ground goes by fast. Example height: 1,000 down to 600 ft.'},
  {n:'Leg 2, across the wind',dn:.5,y:'Turn onto the second leg, across the wind. Point partly into the wind so you do not drift away. Follow the gold arrow.',t:'Turn toward the final line. Point partly into the wind so you do not drift away. Example: 600 down to 300 ft.'},
  {n:'Leg 3, into the wind',dn:1,y:'Turn to face the target and the wind. Then toggles up, small corrections only. At about 5 m, pull both down.',t:'Turn to face the target and the wind. Toggles up, small corrections only, then flare. Example: from 300 ft.'},
  {n:'The whole path',dn:1,y:'Now all three legs in one flight. Follow the gold arrow. It changes at each turn point. Tap Show me to see the path from above.',t:'Seen from above, wind from the top: with the wind, across it, then into it. Three sides of a box.'}],
start(W,U){
  const k=U.step,me=U.man,over=k===3&&!me,leg=k+1,J=over?W.jumper(0,0xff5a10):W.jumper(1),w=8*KT,c=10.6,ba=Math.sqrt(c*c-w*w)*24,fi=(c-w)*24,dn=(c+w)*32,G=[V(ba,304,fi-dn),V(ba,182,fi),V(0,91,fi),V(0,0,0)],NM=['Leg 1','Leg 2','Leg 3'];
  W.setWind([0,w]);W.shz=over?75:9;const d=W.dot('p',0xffffff,240,over?2.2:1.1);for(let i=0;i<3;i++)for(let j=0,n=over?22:60;j<n;j++){const q=G[i].clone().lerp(G[i+1],j/n);d.add(q.x,over?q.y+1:.8,q.z)}
  W.target.scale.setScalar(over?3.4:1.6);const lt=W.label('Target','t');lt.set(V(0,over?16:5,0));
  if(over)NM.forEach((n,i)=>W.label(['1  With the wind','2  Across','3  Into the wind'][i]).set(G[i].clone().lerp(G[i+1],.5).add([V(-10,0,0),V(0,0,-18),V(10,0,-20)][i])));else W.arrow('g',ORG).g.scale.set(1.7,1,1.7);
  const turn=W.label('','o');turn.on=false;let f,st,hold,snap,end=0;
  // the pupil starts a little before the leg, so the turn onto it is part of the exercise
  const go=()=>{const i=over?1:!me?leg:k===0||k===3?1:k,a=G[i-1],b=G[i],p=a.clone().lerp(b,me?[.5,.92,.88,.72][k]:0);st=me&&(k===1||k===2)?leg:i;hold=0;snap=1;f=new Fly({x:p.x,z:p.z,h:p.y});f.wind=[0,w];const tr=Math.atan2(b.x-a.x,-(b.z-a.z));f.hd=wrap(tr+aim(f,tr).crab-(me&&k===0?.8:0));W.setSun(f.hd+Math.PI-.7)};go();
  // the way to fly now: along the leg, and back to it when off the line
  const track=()=>{const g=G[st],a=G[st-1],lx=g.x-a.x,lz=g.z-a.z,ll=Math.hypot(lx,lz)||1;return{al:((f.x-a.x)*lx+(f.z-a.z)*lz)/ll,ll,tr:Math.atan2(lx,-lz)+cl(((f.x-a.x)*lz-(f.z-a.z)*lx)/ll*(me?.012:.02),-.6,.6)}};
  const near=m=>{const q=track();if(st<3&&(q.ll-q.al<m||me&&f.h<[0,176,86][st])){st++;return 1}};
  const legDone=()=>{const g=G[leg],D=Math.round(Math.hypot(f.x-g.x,f.z-g.z)),ok=D<60;end=1;U.say(ok?'At the turn point':'Too far from the turn point',ok?'ok':'bad');U.done(ok,!ok?`You passed ${D} m from the turn point. Keep your nose on the gold arrow, with small pulls.`:k?'You held your nose partly into the wind and flew a straight line. Next you turn to face the wind.':'With the wind behind you the ground goes by fast, so this leg is over quickly. Look for the turn point early.')};
  return{get f(){return f},bare:over,map:over?0:()=>({f,wd:Math.PI,ws:w,legs:G}),step(dt){
    const n=me?1:over?16:6;let q=track();
    if(!me)for(let i=0;i<n&&!f.land;i++){const was=st;near(13);if(!over&&st!==was&&was===leg)hold=.01;q=track();const g=G[st],a=G[st-1];if(st===3&&f.h<4.2)f.cl=f.cr=cl(f.cl+dt/n*(over?4:1.6)/1);else{const ex=f.h-(g.y+(1-cl(q.al/q.ll))*(a.y-g.y));f.steer(q.tr,cl(-ex*.03,0,.5),.4)}f.step(dt/n*(over?5:1.7))}
    else if(!f.land){if(near(26)&&k<2&&!end)legDone();q=track();f.step(dt)}
    if(hold||f.land)hold+=dt;if(!me&&hold>(f.land?3:3.4)){go();q=track()}
    const e=aim(f,q.tr);
    if(over){U.say(f.land?'Down, facing the wind':['','Leg 1: with the wind','Leg 2: across the wind','Leg 3: into the wind'][st]);J.g.scale.setScalar(11)}
    else if(!me)U.say(f.land?'Down, facing the wind':st>leg?'Turn point: now the next leg':q.al<18&&leg>1?'Turning onto the leg':leg===1?'With the wind: fast over the ground':leg===2?'Nose partly into the wind, path stays straight':f.h>5?'Into the wind: slow and steady':'Both toggles down: flare',f.land?'ok':'');
    else if(!end){if(f.land){end=1;const D=Math.round(Math.hypot(f.x,f.z)),up=Math.abs(f.hit.hd)<.6,ok=D<90&&up;U.done(ok,ok?`You ${k===3?'flew the pattern and ':''}landed facing the wind, ${D} m from the target.`:!up?`Down ${D} m from the target, but not facing the wind. Keep following the arrow to the end.`:`Facing the wind, but ${D} m from the target. Turn sooner when the arrow changes.`)}
      else U.say(f.h<5?'Flare! Both toggles down':f.h<14?'Toggles up. Get ready to flare':stalled(f)?'Stalled. Let both up smoothly':wrap(e.hd-f.hd)-f.w*.9>.2?'Pull the right toggle':wrap(e.hd-f.hd)-f.w*.9<-.2?'Pull the left toggle':`${NM[st-1]}: good, toggles up`)}
    {const g=G[st],a=G[st-1],nx=G[st+1],er=wrap(e.hd-f.hd);f.eye=[g.x,0,g.z];                                    // look at the turn point, then round the corner
      f.look=over||f.land?0:nx&&q.ll-q.al<48?Math.sign(wrap(Math.atan2(nx.x-g.x,g.z-nx.z)-Math.atan2(g.x-a.x,a.z-g.z))):me&&f.h>14&&Math.abs(er)>.3?Math.sign(er):0}
    J.set(f);J.low=over?0:f.h<60?Math.min(4.3,(60-f.h)*.4,f.h+.45):0;
    if(!over){if(f.land)W.arrows.g.g.visible=false;else W.arrows.g.set(P3(f,-3.2),V(Math.sin(e.hd)*9,0,-Math.cos(e.hd)*9));const g=G[Math.min(st,2)];if(st<3){turn.set(V(g.x,6,g.z),`Turn point, ${st===1?600:300} ft`)}else turn.on=false}
    if(over)W.cam(V(ba/2,60,fi-dn/2+10),Math.PI,1.05,560,dt,snap);else behind(W,f,dt,snap,f.h<14?17:20,f.h<14?.14:.36,2);snap=0;
    U.read([['Height',Math.round(f.h/.3048/10)*10+' ft'],['Over the ground',kt(Math.hypot(f.vx||0,f.vz||0))+' kt']])}}}},
// 5 flare
{hand:1,steps:[
  {n:'Your first flare',dn:1,y:'Toggles up and wait. When the height shows 5 m, pull both down together, smoothly, in about one second.',t:'Fly the last part with toggles up. At about 3 to 5 m, pull both down together. The canopy slows and you touch down softly.'},
  {n:'Too high: feel it here',dn:1,y:'Do it wrong once, here where it costs nothing. Pull both all the way down at 10 m, and keep them down.',t:'Pulled at 10 m, the canopy slows too early, then drops you. If this happens, hold the toggles and finish the pull low.'},
  {n:'Too late: feel it here',dn:1,y:'Now the other mistake. Wait until about 1 m, then pull both down.',t:'Pulled at 1 m, there is no time for it to work. You hit at nearly full speed.'},
  {n:'Flare without help',dn:1,y:'No prompt this time. Watch the ground and the height, and choose the moment yourself.',t:'Toggles up, wait, then both down together at about 3 to 5 m.'}],
start(W,U){
  const J=W.jumper(1),k=U.step,me=U.man,at=[4,10,1,4.4][k];W.shz=9;W.setSun(Math.PI-.9);W.setWind([0,2]);W.target.position.set(0,0,-6);let f,o,snap,end=0,p0=null;
  const go=()=>{f=new Fly({x:0,z:me?62:46,h:me?24:17});f.wind=[0,2];o=0;snap=1;J.low=4.3};go();
  const say=()=>p0!==null?(k===1&&f.h<7?'Keep them down. Feel it drop':'Keep both down'):k===3?'Toggles up. You choose when':k===1?(f.h>11?'Toggles up. Wait':'Now! Both all the way down'):k===2?(f.h>1.7?(f.h>8?'Toggles up. Wait':'Wait. Much lower'):'Now! Both down'):f.h>5?'Toggles up. Wait':'Now! Both toggles down';
  const verdict=v=>{const h=p0===null?0:Math.max(1,Math.round(p0)),m=v.toFixed(1),lvl=f.hit.bank<.2;
    if(k===1){const ok=p0>7;U.say(`Touchdown at ${m} m/s`,ok?'mid':'bad');return U.done(ok,ok?`Pulled at ${h} m: slow while still high, then a drop to ${m} m/s. If it happens for real, hold the toggles and finish the pull low.`:'You waited longer than that. To feel this mistake, pull both all the way down when the height shows 10 m.')}
    if(k===2){const ok=p0===null||p0<2.4;U.say(`Touchdown at ${m} m/s`,ok?'mid':'bad');return U.done(ok,ok?(v>2.6?`No time to slow down: ${m} m/s. Better a little early, at 3 to 5 m, than this.`:`Only a very fast pull saved you: ${m} m/s, with nothing to spare. Pulled calmly from here, you would hit hard.`):`You pulled at ${h} m, early enough to work. To feel the difference, wait until about 1 m.`)}
    const ok=v<2.6&&lvl;U.say(`Touchdown at ${m} m/s`,ok?'ok':'bad');U.done(ok,ok?`Good landing, ${m} m/s. You flared at about ${h} m.`:!lvl?'You landed with one side low. Pull both toggles the same amount.':p0===null||p0<2?`Hard landing, ${m} m/s. You pulled too late. Start at about 5 m.`:p0>5.6?`Hard landing, ${m} m/s. You pulled at about ${h} m, which is too high.`:`Firm landing, ${m} m/s. Pull a little more smoothly, and all the way down.`)};
  return{get f(){return f},step(dt){const s=f.h<9&&!f.land?.6:1;
    if(!f.land){if(!me&&f.h<=at)f.cl=f.cr=cl(f.cl+dt*s/1.1);if(p0===null&&Math.min(f.l,f.r)>.12)p0=f.h;f.step(dt*s);f.hd*=Math.exp(-dt*(me?0:1))}else{o+=dt;f.pit*=.96;if(!me&&o>4.2)go()}
    J.low=Math.max(0,Math.min(4.3,f.h+.45));f.eye=[f.x,0,f.z-22];J.set(f);const v=f.hit?.vs;
    if(!me)U.say(!f.land?(f.h>at?'Toggles up. Wait':k===1&&f.h<5?'Slow, and dropping':'Both toggles down'):`${k===1||k===2?'Hard':'Soft'}: ${v?.toFixed(1)} m/s${['','. Pulled too high','. Pulled too late',''][k]}`,f.land?(k===1||k===2?'bad':'ok'):'');
    else if(!end){if(f.land){end=1;verdict(v)}else U.say(say())}
    behind(W,f,dt,snap,17.5,.1,2.6,.42);snap=0;U.read([['Height',f.h.toFixed(0)+' m'],['Descent',(f.land?v:f.s).toFixed(1)+' m/s']])}}}},
// 6 stack
{hand:1,steps:[
  {n:'Toggles move you up and down',dn:.55,y:'You are number 4, at the back. Pull both down a little: next to the others you rise. Then let both up: you sink back into line.',t:'The lead flies lowest, in front. Everyone else flies behind and a little higher, like stairs. You are number 4, at the back.'},
  {n:'Too low? More brake',dn:.55,y:'You sank below your place. Pull both toggles a little deeper until you are inside the green ring. Stay in it for 2 seconds.',t:'You sank below your place. Pull both toggles a little deeper. You come down more slowly, so the others sink to your level.'},
  {n:'Too high? Let up',dn:.3,y:'You are above your place. Let both toggles up until you are inside the green ring. Then pull a little to stay for 2 seconds.',t:'You are above your place. Let both toggles up smoothly. You come down faster and get back in line.'},
  {n:'Hold your place',dn:.55,y:'Stay inside the green ring for 8 seconds while the air moves you. Too low: both down a little. Too high: let them up.',t:'Small moves on both toggles, all the time. Keep the one ahead in sight.'}],
start(W,U){
  const k=U.step,me=U.man,N=4,Js=[],Ls=[],B=.25,need=k===3?8:2;W.setWind([0,0]);W.shz=26;W.setSun(Math.PI-.9);for(let i=0;i<N;i++){Js.push(i===N-1?W.jumper(1):W.jumper(0,i?0x9db7d9:0xd98a3a));Ls.push(W.label(i===N-1?'4  You':i?String(i+1):'1  Lead',i===N-1?'o':i?'':'t'))}
  if(me)U.set(B,B);
  const R=W.dot('r',GRN,30,.11),y0=[0,-8,8,me?(Math.random()<.5?-6:6):0][k];let z=400,y=y0,vy=0,q=0,ok=0,end=0,snap=1,bk=0;const f={x:0,z:0,h:0,hd:0,l:B,r:B,cl:B,cr:B,v:9,s:3,bank:0,pit:0};
  const turn=dt=>{const g=Math.abs(y)<2.6;
    if(k===0){if(!bk){U.say(y>1.5?'You rise next to the others':'Pull both down a little');if(y>4)bk=1}else{U.say('Now let both up: you sink back');if(y<1.2){end=1;U.say('Back in place','ok');U.done(1,'More brake: you rise next to the others. Less brake: you sink. That is all you need to hold a place.')}}return}
    ok=g?ok+dt:Math.max(0,ok-dt*2);U.say(g?`In place. Hold it: ${Math.min(need,Math.ceil(ok))} of ${need}`:y<0?'Too low: both down a little':'Too high: let up',g?'ok':'');
    if(ok>need){end=1;U.done(1,k===3?'You held your place in the stack. Small, smooth moves on both toggles are all it takes.':k===1?'A little more brake brought you back up into line. Ease off as you arrive, or you go past it.':'Letting up brought you back down into line. Take a little brake again as you arrive.')}};
  return{get f(){return f},step(dt){q+=dt;z-=9*dt;if(z<-400){z=400;snap=1}
    if(!me){if(k===1){if(q<3)bk=0;else if(y>-.6)bk=2;else if(!bk)bk=1;f.cl=f.cr=bk===1?.62:B}if(k===2){if(q<3)bk=0;else if(y<.8)bk=2;else if(!bk)bk=1;f.cl=f.cr=bk===1?0:B}if((k===1||k===2)&&bk===2){end+=dt;if(end>4){end=0;q=0;bk=0;y=y0;vy=0}}}
    const e=1-Math.exp(-dt/.13);f.l+=(f.cl-f.l)*e;f.r+=(f.cr-f.r)*e;const b=(f.l+f.r)/2;vy+=((b-B)*7+(me&&k===3&&!end?.45*Math.sin(q*.7):0)-(!me&&bk!==1?vy:0)-vy)*(1-Math.exp(-dt/.7));if(!me&&bk===2)y+=(0-y)*(1-Math.exp(-dt));y=cl(y+vy*dt,-13,13);if(Math.abs(y)>12.9)vy=0;
    if(me){f.bank+=((f.r-f.l)*.5-f.bank)*(1-Math.exp(-dt/.4))}
    const H=330;for(let i=0;i<N;i++){const u=i===N-1,p=q*.7+i*1.3,zz=z+i*15,hh=H+i*6.2;Js[i].set(u?Object.assign(f,{z:zz,h:hh+y,eye:[0,hh-4.7,zz-15]}):{x:Math.cos(p)*.3,z:zz,h:hh+Math.sin(p)*.3,hd:0,l:B+.05*Math.sin(p),r:B-.05*Math.sin(p),bank:0,pit:0});Ls[i].set(V(u?0:Math.cos(p)*.3,(u?hh+y:hh)+(u?-1.4:8.8),zz))}
    const yh=H+(N-1)*6.2+1,zz=z+(N-1)*15;for(let i=0;i<30;i++){const a=i/30*6.283;R.add(Math.cos(a)*2.6,yh+Math.sin(a)*2.6,zz)}
    if(!me)U.say(k===0||k===3?'Keep the one ahead in sight, all the time':k===1?(bk===0?'You are too low':bk===1?'Both toggles down a little: coming back up':'Back in place'):(bk===0?'You are too high':bk===1?'Toggles up: coming back down':'Back in place'),bk===2?'ok':'');
    else if(!end)turn(dt);
    W.cam(V(0,H+(N-1)*6.2-3.5+y*(y>0?.6:.3),z+(N-1)*15-8),Math.PI+.17,.05,36,dt,snap);snap=0;U.read([[y<0?'Below your place':'Above your place',Math.abs(Math.round(y))+' m'],['Both toggles',Math.round(b*100)+' %']])}}}},
// 7 avoid
{hand:1,steps:[
  {n:'Head-on: turn right',dn:.5,y:'Another canopy comes straight at you, at the same height. Pull the right toggle at once. They turn right too.',t:'Another canopy comes straight at you. You turn right, they turn right. You pass left side to left side.'},
  {n:'Why never left',dn:.5,y:'Do it wrong once, here where nobody gets hurt. This time pull the left toggle halfway, and see where the other one goes.',t:'Here the other jumper turns left. Seen from you, that is the same side you turn to. You meet again. So: both turn right.'},
  {n:'The lower one goes first',dn:.5,y:'A slower canopy is ahead and below. They cannot see you. Turn away early, to either side. Never fly over them.',t:'A slower canopy is ahead and below. They cannot see you. You are the one who turns away, early, and never flies over them.'},
  {n:'Stay clear',dn:.5,y:'Someone is close. Decide early and pull the correct toggle. Try it a few times: the situation changes.',t:'Look, decide, turn early. Head-on: right. Lower canopy: they go first, you turn away.'}],
start(W,U){
  const k=U.step,me=U.man,wrong=me&&k===1,low=k===2||me&&k===3&&U.tries%2===1;W.setWind([0,0]);W.shz=22;W.setSun(Math.PI-.8);const A=W.jumper(1),B=W.jumper(0,0x9db7d9),lb=W.label('','b');let a,b,end,go1,snap,mn,hit,T=0,first=0;
  const go=()=>{T=first=0;a=low?new Fly({x:0,z:60,h:250}):new Fly({x:0,z:wrong?40:me?86:62,h:240,s:3});b=low?new Fly({x:me?2:0,z:6,h:234,cl:.6,cr:.6,l:.6,r:.6,v:7.2,s:2.8}):new Fly({x:1,z:wrong?-40:me?-86:-62,h:240.5,hd:Math.PI,s:3});end=0;go1=0;snap=1;mn=999;hit=0};go();
  const fin=(ok,t,s)=>{end=.01;U.say(s||(ok?'Clear':'Too close'),ok&&!hit?'ok':'bad');U.done(ok,t)};
  return{get f(){return a},step(dt){const s=dt*(low?1:.7),dx=a.x-b.x,dz=a.z-b.z,fl=Math.hypot(dx,dz),D=Math.hypot(fl,a.h-b.h);mn=Math.min(mn,D);T+=s;if(!first&&Math.abs(a.hd)>.15)first=Math.sign(a.hd);if(D<9&&!end)hit=1;const stop=hit&&(end||!me);
    if(!me){if(!go1&&D<(low?46:95))go1=1;const past=low?0:a.z<b.z-14;a.cr=go1&&a.hd<(low?.7:.95)&&!past?.85:0;if(low)a.cr*=.8;else if(k===1)b.cl=go1&&!past?.85:0;else b.cr=go1&&wrap(b.hd-Math.PI)<.95&&!past?.85:0;if(hit||(low?fl>48&&go1&&a.z<b.z+14:past&&a.z<b.z-46))end+=dt;if(end>(hit?4:2))go()}
    else if(wrong&&a.hd<-.1){const e=wrap(Math.atan2(dx,-dz)-b.hd);b.cr=cl(e*1.6,0,.85);b.cl=0;b.hd=wrap(b.hd+cl(e*2,-1,1)*s*.9)}           // you turned left, they turned right: the two paths cross
    else if(!low)b.cr=D<80&&wrap(b.hd-Math.PI)<.9&&a.z>b.z?.85:0;
    if(!stop){a.step(s);b.step(s);if(!low)a.h=Math.max(a.h,b.h-1);if(wrong&&!first&&dz<62&&T<40)b.z=a.z-62}             // for the wrong turn, the other one waits at 62 m until you pull
    a.eye=[b.x,b.h+1.7,b.z];a.look=!me&&!go1&&D<(low?51:112)?1:0;A.set(a);B.set(b);lb.set(P3(b,8.6),(low?'Lower jumper, ':'Other jumper, ')+Math.round(D)+' m');
    if(!me)U.say(hit?'Same side: you meet':!go1?(low?'Slower and lower, straight ahead':'Straight at you, same height'):low?'You turn away. They keep going':end||a.z<b.z?'Clear. Look round, then straighten':k===1?'You turn right, they turn left':'Both turn right',hit?'bad':'');
    else if(!end){U.say(k===3?(low?'They are lower and slower':'Straight at you. Decide now'):low?'Turn away now, either side':wrong?'Pull the left toggle':'Pull the right toggle');
      if(hit)wrong?fin(1,'You turned left, they turned right, and you met in the middle. That is why everyone turns right.','You meet'):fin(0,low?'You flew into the space of the lower canopy. They go first. Turn away early, either side.':a.hd<-.1?'You turned left and they turned right, so you met. Head-on, always turn right.':'You did not turn in time. Head-on, turn right at once.');
      else if(low){if(fl<11&&a.h>b.h)fin(0,'You flew right over the lower canopy. Turn away early, either side.');else if(Math.abs(dx)>20&&Math.abs(a.hd)>.2)fin(1,'You turned away early and stayed clear of the lower canopy.')}
      else if(!wrong&&a.hd>.5&&dx>24)fin(1,'You turned right at once. They did the same, and you pass well clear, left side to left side.');
      else if(wrong){if(first>0&&a.hd>.5)fin(0,'You turned right, which is the correct way. For this one, turn left to see why it is wrong.','That is the right way');else if(T>14)fin(0,'You circled away this time. Pull the left toggle only halfway to see the danger.','No meeting')}
      else if(a.z<b.z-6||D<75&&D>mn+7)first>0?fin(1,`Head-on, and you turned right. Closest distance ${Math.round(mn)} m.`):fin(0,'You missed each other, but only by luck. Head-on, always turn right.')}
    behind(W,a,dt,snap,24,low?.2:.06,low?2.4:4.6,-a.hd*.8-.05);snap=0;U.read([['Distance',Math.round(D)+' m']])}}}},
// 8 low drills
{hand:1,steps:[
  {n:'Something in the way',t:'Too low for a normal turn, and a house ahead. Both toggles halfway, then one deeper: a flat turn. Level the wing, then flare.',dn:.5,y:'A house is ahead. Both toggles halfway, right one deeper until you pass it. Match them again, then pull both all the way.'},
  {n:'Flared too high',t:'Stop your hands where they are. Do not let up, or the canopy dives. Close to the ground, finish the pull fast.',dn:1,y:'You already pulled halfway, too high. Hold the toggles there. When the height shows 3 m, pull both all the way down.'},
  {n:'Turned too low',t:'One toggle is down and the canopy is diving. Pull the other toggle down to match. The wing levels. Keep pulling into a flare.',dn:1,y:'The right toggle is down and you are diving. Pull the left one down to match, at once. Then both all the way.'},
  {n:'Low, wind behind you',t:'Do not turn. A fast, straight landing with a level wing is safer than a low turn. Flare as usual, then do a landing fall.',dn:1,y:'You are low, with the wind behind you. Do not turn. Keep straight and flare at about 4 m.'}],
start(W,U){const J=W.jumper(1),m=U.step,me=U.man;W.shz=10;W.target.position.set(m===0?30:0,0,m===0?-30:m===3?40:-40);W.house.visible=m===0;if(m===0)W.house.position.set(0,0,22);const wd=m===3?[0,4]:[0,2];W.setWind(wd);let f,o,snap,end=0,crash=0;
  const go=()=>{o=0;snap=1;f=new Fly(m===0?{x:-1,z:104,h:36}:m===1?{x:0,z:42,h:me?12:15,...(me?{l:.55,r:.55,cl:.55,cr:.55,v:8.6,s:2.9}:{})}:m===2?{x:-30,z:20,h:me?30:27,hd:-.35,cr:.9,r:.6,w:.45,bank:.5}:{x:0,z:-46,h:17,hd:Math.PI});f.wind=wd;W.setSun((m===3?0:Math.PI)+(m===3?.8:-.8));if(me)U.set(f.cl,f.cr)};go();
  return{get f(){return f},step(dt){const s=f.h<9&&!f.land?.6:.85;let c='';
    if(!f.land){const h=f.h;
      if(!me){if(m===0){if(f.z>84)c='House ahead, too low for a normal turn';else if(f.hd<.85&&h>8){f.cl=.42;f.cr=.85;c='Both halfway, right one deeper: flat turn'}else if(h>4.4){f.cl+=(.42-f.cl)*.1;f.cr+=(.42-f.cr)*.1;c='Match the toggles: wing level'}else{f.cl=f.cr=cl(Math.max(f.cl,f.cr)+dt*s/.6);c='Both all the way: flare'}}
        else if(m===1){if(h<=9.5)f.cl=f.cr=h>2.6?Math.min(.55,f.cl+dt*s/.7):cl(f.cl+dt*s/.4);c=h>9?'The flare starts much too high':h>2.6?'Stop. Hold them there':'Now finish it, fast'}
        else if(m===2){if(h>17){f.cr=.95;f.cl=0;c='Low turn: diving at the ground'}else{const b=h>3.6?.45:1;f.cr+=(b-f.cr)*Math.min(1,dt*7);f.cl+=(b-f.cl)*Math.min(1,dt*7);c=h>3.6?'Other toggle down to match: wing level':'Keep pulling: flare'}}
        else{if(h<=4)f.cl=f.cr=cl(f.cl+dt*s/1.1);c=h>4?'Do not turn. Wing level':'Both down: flare'}}
      else c=m===0?(h<4.6?'Flare! Both all the way':f.z<14?'Past the house. Match the toggles':Math.min(f.l,f.r)<.25&&f.hd<.3?'Both halfway first':f.hd<.75?'Right one deeper':'Match the toggles, wing level'):m===1?(h>3?'Hold them there':'Now! Both all the way'):m===2?(Math.abs(f.l-f.r)>.25?(f.r>f.l?'Pull the left one down to match':'Too much left. Match them'):h>4?'Level. Hold it':'Both all the way'):Math.abs(wrap(f.hd-Math.PI))>.25?'Do not turn. Match the toggles':h>5?'Straight. Toggles up':'Now! Both down';
      f.step(dt*s);if(m===0&&Math.abs(f.x)<8&&Math.abs(f.z-22)<6.5&&f.h<9){crash=1;f.land=1;f.hit={vs:f.s,gs:8,bank:Math.abs(f.bank),hd:f.hd,x:f.x,z:f.z}}}
    else{o+=dt;f.pit*=.96;if(!me&&o>4.5)go()}
    J.low=Math.max(0,Math.min(4.3,f.h+.45));f.eye=m===0&&f.z>30?[0,5,22]:[f.x+Math.sin(f.hd)*22,0,f.z-Math.cos(f.hd)*22];f.look=m===0&&f.z<92&&f.z>40&&f.hd<.3?1:0;if(!crash)J.set(f);const h=f.hit;
    if(!f.land)U.say(c);else if(!me)U.say(m===3?`Fast but level: ${h.vs.toFixed(1)} m/s. Landing fall`:`Down, wing level: ${h.vs.toFixed(1)} m/s`,h.vs<3.4?'ok':'mid');
    else if(!end){end=1;const lvl=h.bank<.2,soft=h.vs<3.3,str=m!==3||Math.abs(wrap(h.hd-Math.PI))<.5,ok=!crash&&lvl&&soft&&str;U.say(crash?'You hit the house':`Touchdown at ${h.vs.toFixed(1)} m/s`,ok?'ok':'bad');U.done(ok,crash?'You hit the house. Start the flat turn at once: both halfway, then the right one deeper.':!str?'You turned low. Keep it straight, even with the wind behind you.':!lvl?'You landed with one side low. Level the wing first, then flare.':!soft?`Hard landing, ${h.vs.toFixed(1)} m/s. ${m===1?'Hold the toggles, then finish the pull at about 3 m.':'The wing was level. Now finish with both toggles all the way down at 3 to 5 m.'}`:`Down safely at ${h.vs.toFixed(1)} m/s, wing level.${m===3?' Fast over the ground, so do a landing fall.':''}`)}
    behind(W,f,dt,snap,m===0&&f.h>8?22:17.5,m===0?.3:.14,m===0&&f.h>8?1.8:2.4,m===0?0:.2);snap=0;U.read([['Height',f.h.toFixed(0)+' m'],['Descent',(f.land?h.vs:f.s).toFixed(1)+' m/s']])}}}},
// 9 fly it yourself
{hand:1,opt:['Easy','Windy','Mountain wind'],start(W,U){const J=W.jumper(1);W.shz=11;W.dot('t',ORG,280,.22);const lt=W.label('Target','t');W.arrow('g',ORG).g.scale.set(1.7,1,1.7);let f,wo,n,over,wd,ws,snap=1,ph=1;
  // Easy: a gold arrow shows the way. Lose height downwind of the target, then turn into the wind onto it
  const way=()=>{const wx=Math.sin(wd),wz=-Math.cos(wd),d=(10.8-ws)*85/3.9;{const D=Math.hypot(f.x,f.z)||1,dn=(f.x*wx+f.z*wz)/D;if(f.h<62||f.h<190&&dn>.6&&f.h<D/(10.8-ws*dn)*3.9+14)ph=3}const X=ph===3?0:wx*d,Z=ph===3?0:wz*d,dx=X-f.x,dz=Z-f.z,D=Math.hypot(dx,dz);if(ph!==3&&D<28)ph=2;if(ph===2&&D>52)ph=1;const into=wrap(wd+Math.PI);return f.h<18?into:ph===2?wrap(f.hd+.5):aim(f,Math.atan2(dx,-dz)).hd};const go=()=>{snap=1;ph=1;wo=U.opt||0;ws=[[2,5],[7,10],[12,15]][wo];ws=(ws[0]+Math.random()*(ws[1]-ws[0]))*KT;wd=Math.random()*6.283;const a=Math.random()*6.283,r=170+Math.random()*110;f=new Fly({h:305,hd:Math.random()*6.283});f.wind=[Math.sin(wd)*ws,-Math.cos(wd)*ws];f.x=-Math.sin(wd)*(ws*52)+Math.sin(a)*r*.6;f.z=Math.cos(wd)*(ws*52)-Math.cos(a)*r*.6;W.setWind(f.wind);W.snow(wo===2);n=0;over=0;J.low=0;W.dots.t.clear();U.man=1;U.zero();U.result(null)};go();U.again=go;return{get f(){return f},map:()=>({f,wd,ws}),step(dt,t){if(wo!==(U.opt||0))go();if(!f.land){f.step(dt);if(++n%24===0)W.dots.t.add(f.x,f.h+1,f.z);J.low=f.h<62?Math.min(4.3,(62-f.h)*.4):0}else{f.pit*=.96;if(!over){over=1;const h=f.hit,d=Math.hypot(f.x,f.z),up=Math.abs(wrap(h.hd-(wd+Math.PI))),R=[];let s=0;const a=(k,g,m)=>{s+=g;R.push([g>=m*.7?0:g>0?1:2,k,g,m])};a(h.vs<1.5?`Soft touchdown, ${h.vs.toFixed(1)} m/s`:h.vs<3?`Firm touchdown, ${h.vs.toFixed(1)} m/s. Flare at 3 to 5 m`:`Hard touchdown, ${h.vs.toFixed(1)} m/s. Toggles up on final, then flare at 3 to 5 m`,h.vs<1.5?35:h.vs<3?20:0,35);a(d<25?`On target, ${Math.round(d)} m away`:`${Math.round(d)} m from the target`,d<25?30:d<60?18:d<120?8:0,30);a(up<.5?'Landed into the wind':up<1.2?'Landed across the wind':'Landed with the wind behind you',ws<2.6?20:up<.5?20:up<1.2?8:0,20);a(h.bank<.14?'Wing level at touchdown':'Wing was banked at touchdown',h.bank<.14?15:0,15);U.result({s,R})}}J.low=Math.min(J.low,f.h+.45);f.eye=[0,0,0];J.set(f);lt.set(V(0,Math.max(4,f.h*.06),0),`Target, ${Math.round(Math.hypot(f.x,f.z))} m`);W.cam(P3(f,f.h<14?1.2:2.2),f.hd+Math.PI,f.h<14?.12:.3,f.h<14?15:19,dt,snap);snap=0;const up=Math.abs(wrap(f.hd-(wd+Math.PI))),easy=wo===0&&!f.land,go2=easy?way():0,er=easy?wrap(go2-f.hd)-f.w*.9:0;if(easy&&f.h>7)W.arrows.g.set(P3(f,-3.2),V(Math.sin(go2)*9,0,-Math.cos(go2)*9));else W.arrows.g.g.visible=false;
  if(easy)U.say(f.st>.4?'Stall! Let both up smoothly':f.h<5?'Flare! Both toggles down':f.h<15?'Toggles up. Get ready to flare':er>.3?'Pull the right toggle':er<-.3?'Pull the left toggle':ph===3?'To the target, into the wind. Toggles up':ph===2?'Circle here to lose height':'Good. Follow the gold arrow');else U.say(f.land?'':f.st>.4?'Stall! Let both toggles up smoothly.':f.h>240?'Drag the toggles down, or use the arrow keys. Find the target and the wind.':f.h>120?'Stay upwind of the target while you lose height.':f.h>28?(up<.6?'Into the wind. Good. Small corrections only.':'Turn to face the wind for landing. Watch the small map.'):f.h>6?(Math.max(f.l,f.r)>.35?'Toggles up now, so you have speed for the flare.':'Get ready to flare.'):'Flare! Both toggles down, smoothly.');U.read([['Height',Math.round(f.h/.3048/10)*10+' ft',f.h/305],['Over the ground',kt(Math.hypot(f.vx||0,f.vz||0))+' kt',Math.hypot(f.vx||0,f.vz||0)/22],['Descent',f.s.toFixed(1)+' m/s',f.s/9]])}}}}];
