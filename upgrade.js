// Upgrade layer: bigger map, realistic people, physics props, 4 field missions, minimap, jump. Loads last.
const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z),any=a=>a[Math.random()*a.length|0];
const std=(map,r=.8)=>new T.MeshStandardMaterial({map,roughness:r});
const tile=(a,b,n,rx,ry)=>{const t=paint(256,256,g=>{const s=256/n;for(let i=0;i<n*n;i++){g.fillStyle=(i+(i/n|0))%2?a:b;g.fillRect(i%n*s,(i/n|0)*s,s-1,s-1)}for(let i=0;i<5000;i++){g.fillStyle=i%2?'#0001':'#fff1';g.fillRect(Math.random()*256,Math.random()*256,2,2)}});t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.set(rx,ry);return t};

// ---- map: accounting (west), server hall (east), cafe (south)
for(const o of [...S.children]){const p=o.geometry&&o.geometry.parameters;if(p&&((Math.abs(o.position.x)==12&&p.depth==12)||o.position.z==29.1))S.remove(o)}
const W=(x1,x2,z1,z2,c='#56655f')=>soft(box(Math.max(.2,x2-x1),4.4,Math.max(.2,z2-z1),c,(x1+x2)/2,2.2,(z1+z2)/2));
for(const s of[-1,1]){const x=12*s,f=28*s;
  W(x,x,5,13);W(x,x,15,29);soft(box(.2,1.6,2,'#56655f',x,3.6,14));
  W(f,f,5,29);W(Math.min(x,f),Math.max(x,f),5,5);W(Math.min(x,f),Math.max(x,f),29,29);W(x,x,29,41,'#5a3f36')}
W(-12,-1,29,29,'#5a3f36');W(2,12,29,29,'#5a3f36');soft(box(3,1.6,.2,'#5a3f36',.5,3.6,29));W(-12,12,41,41,'#5a3f36');
for(const[x,z,w,d,map]of[[-20,17,16,24,tile('#4a5560','#46505a',8,4,6)],[20,17,16,24,tile('#9aa3ab','#8d969e',4,8,12)],[0,35,24,12,tile('#d8cbb4','#6b4c3b',8,6,3)]]){
  box(w,.2,d,std(map,.6),x,-.09,z);soft(box(w,.1,d,flat('#1d2124'),x,4.45,z))}
for(const[x,z,c]of[[-20,17,'#ffd9a0'],[20,17,'#8fc4ff'],[0,35,'#ffb766']]){const l=new T.PointLight(c,1,20);l.position.set(x,3.7,z);S.add(l);for(const d of[-6,0,6])soft(box(1.8,.05,.4,flat('#fffbe8'),x,4.37,z+d))}
const solidAt=(x,z,w,d)=>BLOCK.push([x-w/2,x+w/2,z-d/2,z+d/2]);
// accounting cubicles
for(const x of[-24,-18])for(const z of[9,17,24]){
  round(2,.08,1,M('#9a6b43',.4),x,.78,z);for(const a of[-.9,.9])box(.07,.75,.9,'#777',x+a,.39,z);box(2.2,1.3,.08,'#3e5b66',x,.85,z-.6);
  round(.8,.5,.05,M('#111418',.3,.5),x,1.2,z-.25);plane(.73,.43,x,1.2,z-.215,S,page('Accounts','Ledger open. Do not share passwords.','#2f4a63'));
  box(.6,.03,.22,'#222',x,.84,z+.15);cyl(.06,.05,.12,'#b93a32',x+.7,.88,z+.1);solidAt(x,z-.1,2.2,1.1)}
// server hall racks
for(const x of[17,22.5])for(let i=0;i<6;i++){const z=7.5+i*3.6;round(1,2.6,1.6,M('#12161b',.35,.6),x,1.3,z);solidAt(x,z,1,1.6);
  for(let k=0;k<8;k++){box(.02,.18,1.35,'#39434e',x-.51,.35+k*.28,z);for(let n=0;n<3;n++)led(n?'#3f6':'#fb3',x-.53,.35+k*.28,z-.4+n*.18,S)}}
for(const x of[17,22.5])box(.4,.06,21,'#777',x,3.2,16.5);
// cafe
box(6,1.1,.9,'#6b4c33',-6,.55,37.5);box(6.2,.08,1.05,M('#222',.2,.4),-6,1.13,37.5);solidAt(-6,37.5,6.2,1.1);
round(.9,.55,.5,M('#c7ccd1',.2,.9),-7,1.45,37.5);for(let i=0;i<5;i++)cyl(.06,.045,.11,'#fff',-5.4+i*.22,1.22,37.4);
for(const x of[3,7.5])for(const z of[32.5,37]){cyl(.6,.6,.05,'#e7e2d8',x,.8,z);cyl(.05,.05,.8,'#555',x,.4,z);solidAt(x,z,1,1);
  cyl(.01,.01,1.6,'#111',x,3.6,z);ball(.14,flat('#ffd9a0'),x,2.75,z)}
plane(3,1.2,-6,2.8,40.85,S,page('Menu','Coffee 90. Sandwich 120. Cake 75.','#3b2418')).rotation.y=Math.PI;
sign('ACCOUNTING',-11.85,14,Math.PI/2);sign('SERVER HALL',11.85,14,-Math.PI/2);sign('THE BLUE CUP',.5,28.85);
for(const[x,z]of[[-27,6],[-13,28],[27,28],[-11,40],[11,40]])plant(x,z);
// every tall box is a wall
S.children.forEach(o=>{const p=o.geometry&&o.geometry.parameters;if(o.geometry&&o.geometry.type=='BoxGeometry'&&p.height>=2.5){const{x,z}=o.position;BLOCK.push([x-p.width/2,x+p.width/2,z-p.depth/2,z+p.depth/2,9])}});
for(let i=BLOCK.length;i--;){if(BLOCK[i][2]==-1&&BLOCK[i][3]==-.4)BLOCK.splice(i,1)} // chairs now roll
blocked=(x,z)=>x<-27.7||x>27.7||z<-4.7||z>40.7||BLOCK.some(([a,b,c,d])=>x>a-.25&&x<b+.25&&z>c-.25&&z<d+.25);

// ---- realistic people
const shade=paint(64,64,g=>{const r=g.createRadialGradient(32,32,4,32,32,32);r.addColorStop(0,'#000a');r.addColorStop(1,'#0000');g.fillStyle=r;g.fillRect(0,0,64,64)});
function face(skin,hair,shut){return paint(512,256,g=>{g.fillStyle=skin;g.fillRect(0,0,512,256);
  const e=(x,y,a,b,c)=>{g.fillStyle=c;g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill()};
  for(const s of[-1,1]){const x=128+s*24;e(x,127,15,10,'#00000018');
    if(shut){g.fillStyle='#5a3328';g.fillRect(x-9,126,18,2)}else{e(x,126,9,5,'#f4eee8');e(x,126,4,4.5,'#4a2e1c');e(x,126,2,2,'#000');e(x+1,124,1,1,'#fff');g.fillStyle='#3a2018';g.fillRect(x-10,120,20,2)}
    g.fillStyle=hair;g.fillRect(x-12,111,24,4);e(128+s*34,146,13,10,'#c0504020')}
  e(128,145,7,5,'#00000020');e(128,165,15,5,'#9c4a44');g.fillStyle='#5b2624';g.fillRect(114,164,28,2)})}
const FEM=['ana','carla','mia'],rigs={};
function build(id,shirt,hair){const g=spots[id],fem=FEM.includes(id),skin=any(['#c98f68','#b87b55','#d9a47c','#a86b48']);
  g.children.filter(o=>!o.isSprite).forEach(o=>g.remove(o));
  const sk=M(skin,.6),top=M(shirt,.85),pants=M('#232a35',.9),shoe=M('#111',.35),hm=M(hair,.55);
  const grp=(x,y,z,p=g)=>{const n=new T.Group();n.position.set(x,y,z);p.add(n);return n};
  const limb=(a,b,h,m,p)=>{ball(a,m,0,0,0,p);cyl(a,b,h,m,0,-h/2,0,p);ball(b,m,0,-h,0,p)};
  for(const s of[-1,1]){const leg=grp(s*.1,.93,0);limb(.085,.065,.43,pants,leg);limb(.065,.048,.43,pants,grp(0,-.43,0,leg));
    round(.11,.09,.27,shoe,s*.1,.05,.05,g,.03)}
  const torso=grp(0,0,0),w=fem?.17:.21;
  lathe([[0,.9],[fem?.18:.16,.92],[.14,1.08],[w,1.3],[w,1.4],[.1,1.48],[0,1.49]],top,0,0,0,torso).scale.z=.65;
  cyl(.165,.165,.05,shoe,0,.95,0,torso).scale.z=.68;
  const arms=[-1,1].map(s=>{const a=grp(s*(w+.04),1.4,0,torso);a.rotation.z=s*.08;limb(.062,.043,.29,top,a);const f=grp(0,-.29,0,a);f.rotation.x=-.12;limb(.043,.03,.26,top,f);
    round(.055,.09,.03,sk,0,-.31,0,f,.012);for(let i=0;i<4;i++)cyl(.007,.006,.065,sk,-.02+i*.013,-.38,0,f);cyl(.009,.008,.05,sk,-s*.035,-.31,.01,f).rotation.z=-s*.6;return a});
  cyl(.048,.058,.11,sk,0,1.52,0,torso);
  const head=grp(0,1.65,0),open=face(skin,hair),shut=face(skin,hair,true),fm=std(open,.6);
  ball(.125,fm,0,0,0,head).scale.set(.9,1.12,.97);
  ball(.017,sk,0,-.028,.12,head).scale.set(.9,1.4,1);for(const s of[-1,1])ball(.025,sk,s*.113,-.005,0,head).scale.set(.45,1,.75);
  const cap=add(new T.SphereGeometry(.133,28,16,0,6.3,0,1.45),hm,0,.008,-.008,head);cap.scale.set(.93,1.13,1);cap.rotation.x=-.42;
  if(fem)ball(.12,hm,0,-.06,-.065,head).scale.set(1.05,1.5,.65);
  mouths[id]=box(.04,.006,.006,'#5b2624',0,-.064,.113,head);
  if(id=='ben')for(const s of[-1,1])add(new T.TorusGeometry(.028,.004,8,20),shoe,s*.043,0,.125,head);
  if(id=='leo'){const r=M('#c0261c',.8);cyl(.11,.13,.08,r,0,.12,-.005,head);box(.15,.015,.12,r,0,.09,.14,head)}
  if(id=='carla')add(new T.TorusGeometry(.075,.035,10,20),M('#f2c53d',.9),0,1.48,0,torso).rotation.x=Math.PI/2;
  if(id=='jun')cyl(.035,.05,.5,M('#111',.3,.8),.34,.72,.08,torso);
  if(id=='rico')round(.42,.26,.2,M('#8d949b',.6),-.38,.66,0,torso);
  box(.075,.1,.008,'#f4f4f4',.07,1.22,.145,torso);
  const s=plane(.9,.9,0,.012,0,g,shade);s.rotation.x=-Math.PI/2;s.material.transparent=true;s.material.depthWrite=false;
  g.traverse(o=>o.receiveShadow=false);
  rigs[id]={torso,arms,fm,open,shut,seed:Math.random()*9}}
[['ana','#8e4a72','#2a1a12'],['ben','#3f6e9e','#141414'],['tony','#5b4a35','#777777'],...Object.entries(WHO).map(([id,w])=>[id,w[3],w[4]])].forEach(a=>build(...a));
const LINES={mia:['Barista Mia',-6,38.8,'#2f6b5e','#3a2416','"Someone from your office sat here very late."'],dex:['Dex, Accounts',-21,12,'#6a6f8a','#222222','"People leave passwords on everything here."'],lina:['Lina, Sysadmin',19.7,27,'#7a5a86','#141414','"One server runs hot and loud. Check the middle racks."']};
for(const[id,[name,x,z,shirt,hair]]of Object.entries(LINES)){const g=hot(id,x,0,z);reg(id,name);g.userData.who=1;build(id,shirt,hair);solidAt(x,z,.45,.45);
  const t=new T.Sprite(new T.SpriteMaterial({map:page(name,'','#0b131c',330,56)}));t.position.y=2.05;t.scale.set(.6,.1,1);g.add(t)}

// ---- field missions
const FIELD={};
[['Unwanted guest','An unknown device is sending office data out at night.',{net:'A new wired device named raspberrypi appeared.',logs:'Small uploads to an outside server every hour.'},'Unplug the device and keep it for forensics','Lock unused ports and alert on new devices','A tiny computer inside the office bypassed the firewall.',
  ['net','Network devices',["((ANA-PC, known|A listed computer.))","[[raspberrypi, first seen last night|A computer nobody registered.]]","[[Uploads outside every hour|Regular night traffic suggests an implant.]]"]],
  ['Leave it running for weeks','Break it and bin it','Rename the Wi-Fi','Remove the server room sign'],'Plug it in behind something. Nobody looks.','Hardware additions, T1200. Know every device on your network.',
  {task:'Find the hidden device',name:'Hidden device',n:1,color:'#1d7a46',at:[[-27,.15,20],[25.5,.15,25],[10.5,.15,39],[-13,.15,6.5],[26.5,.15,7]]}],
 ['Menu of lies','Staff scanned a menu QR code and their accounts now act strangely.',{phone:'The code opened bluecup-menu.co/login and asked for the work password.',ana:'"The menu asked me to sign in with my office account."'},'Remove the stickers and reset affected passwords','Preview links and never sign in from a QR code','A pasted QR code led to a fake sign-in page.',
  ['phone','Scanned link',["[[bluecup-menu.co/login|Not the café’s own domain.]]","[[Sign in with office account|A menu never needs a work password.]]","((Coffee 90|Normal menu text.))"]],
  ['Scan each code again to test it','Tell staff to use mobile data','Pay only in cash','Put a warning under the same code'],'Stick my code over theirs.','Spearphishing link, T1566.002. A QR code is a link you cannot read.',
  {task:'Peel the fake QR stickers',name:'QR sticker',n:5,color:'#f4f4f4',at:[[3,.9,32.5],[7.5,.9,37],[-11.7,1.4,33],[-11.7,1.4,24],[11.7,1.4,20],[0,1.4,40.7],[-27.6,1.4,13]]}],
 ['Sticky secrets','Payroll was opened at midnight with the right password.',{pc:'Payroll opened 00:12 with the shared admin account.',logs:'admin: correct password on the first try.'},'Change the shared password and end sessions','Give each person an account and a password manager','A written-down shared password let anyone in.',
  ['logs','Sign-in log',["((08:03 ana login OK|A normal login.))","[[00:12 admin login OK, first try|The person already had it.]]","[[admin used by 6 people|Shared accounts hide who did what.]]"]],
  ['Write the new one on a note','Email it to everyone','Rename the shared account','Hide notes under keyboards'],'Read it off the monitor.','Unsecured credentials, T1552. A note on a desk is a public password.',
  {task:'Collect the password notes',name:'Password note',n:5,color:'#f7dc6f',at:[[-24,.9,9.2],[-18,.9,9.2],[-24,.9,17.2],[-18,.9,17.2],[-24,.9,24.2],[-18,.9,24.2]]}],
 ['Fans at full speed','The system is crawling and the server hall is hot.',{logs:'A process named kworker-update uses 99% CPU all night.',net:'Constant connection to pool.coin-mine.xyz:3333.'},'Disconnect the server, remove the miner, rotate keys','Patch servers and alert on unusual CPU use','A hidden miner stole computing power.',
  ['logs','Process list',["((sshd 0.1% CPU|Normal admin access.))","[[kworker-update 99% CPU|A fake system name using every core.]]","[[pool.coin-mine.xyz:3333|A mining pool.]]"]],
  ['Add fans and keep working','Reboot nightly','Buy a faster server','Mute the alerts'],'Their servers, my coins.','Resource hijacking, T1496. Heat and slowness are clues too.',
  {task:'Pull the red cable on the hot server',name:'Infected server cable',n:1,color:'#ff3b30',at:[[16.4,1.2,11.1],[21.9,1.2,14.7],[16.4,1.2,21.9],[21.9,1.2,25.5]]}]
].forEach(([title,alert,clue,contain,prevent,lesson,ev,wrong,note,tip,field],k)=>{const i=CASES.length;FIELD[i]=field;
  clue.field='Field evidence secured: '+field.name+'.';CASES.push([title,alert,clue,contain,prevent,lesson]);
  PLOT.push(['leo',['03:10','12:40','00:12','23:55'][k],'10.0.0.'+(104+k*7),'unusual activity']);EV.push(ev);WRONG.push(wrong);NOTE.push(note);TIP.push(tip);TITLES.push(title);clues(i);cfg.stars[i]=cfg.stars[i]||0});
reg('field','Field evidence');
const items=[...Array(5)].map((_,i)=>{const g=hot('f'+i,0,-20,0);reg('f'+i,'Item');return g});
const start5=start;start=i=>{start5(i);items.forEach(g=>{g.position.set(0,-20,0);g.clear()});const f=FIELD[i];st.got=0;if(!f)return;
  [...f.at].sort(()=>Math.random()-.5).slice(0,f.n).forEach((p,k)=>{const g=items[k];g.position.set(...p);NAMES[IDS.indexOf('f'+k)]=f.name;
    box(.3,.3,.06,f.color,0,0,0,g);box(.3,.06,.3,f.color,0,-.1,0,g);led('#f33',0,.18,.04,g)})};
const look5=look;look=id=>{const k=items.findIndex((_,i)=>id=='f'+i),f=FIELD[st.i];
  if(st.phase=='look'&&LINES[id]){st.talked=true;show(LINES[id][0],LINES[id][5]);return say(LINES[id][5],FEM.includes(id)?'ana':'ben')}
  if(k<0)return look5(id);if(st.phase!='look'||!f)return;items[k].position.y=-20;st.got++;tone(880,.2,'sine',.3);
  if(st.got>=f.n){st.pins.add('field');status();show('Field task done',CASES[st.i][2].field)}};
{const b=[...$('tools').children].find(b=>b.textContent=='Accuse'),go=b.onclick;b.onclick=()=>st.phase=='look'&&FIELD[st.i]&&!st.pins.has('field')?show('Not yet',FIELD[st.i].task+' first.'):go()}

// ---- physics props, jump, grab and throw
const bodies=[],body=(o,r,y0,e,f)=>bodies.push({o,r,y0,e,f,v:V()});
S.children.filter(o=>o.type=='Group'&&!o.userData.id).forEach(o=>body(o,.35,0,0,3)); // office chairs
for(const[x,z]of[[1,2],[-9,7],[-20,13],[5,34],[-3,24]]){const g=new T.Group();g.position.set(x,.2,z);S.add(g);box(.4,.4,.4,'#a97b4f',0,0,0,g);box(.41,.06,.08,'#6b4c33',0,.1,.19,g);body(g,.25,.2,.2,6)}
for(const[x,z,c]of[[-2,9,'#f4f4f4'],[6,23,'#d9542b'],[-15,26,'#f4f4f4'],[20,9,'#3f6e9e'],[2,35,'#d9542b']])body(ball(.13,c,x,.13,z),.13,.13,.7,.8);
let held=null,jy=0,jv=0;const dir=V();
const jump=()=>{if(!jy&&UI.hidden)jv=3.2};
function grab(){if(!UI.hidden)return;C.getWorldDirection(dir);
  if(held){const p=held.o.position;if(blocked(p.x,p.z)){p.x=pos.x;p.z=pos.z}held.v.copy(dir).multiplyScalar(6);held.v.y+=1.5;held=null;return}
  held=bodies.find(b=>{const d=b.o.position.clone().sub(C.position);return d.length()<2.4&&d.normalize().dot(dir)>.75})||null}
addEventListener('keydown',e=>{if(e.target.tagName=='INPUT'||!UI.hidden)return;if(e.code=='Space'){e.preventDefault();jump()}if(e.code=='KeyG'&&!e.repeat)grab();if(e.code=='KeyM')map.classList.toggle('big')});
for(const[t,fn]of[['Jump',jump],['Grab / Throw',grab]]){const b=make('button','',coarse?$('pad'):$('tools'));b.textContent=coarse?t:t+(t=='Jump'?' (Space)':' (G)');press(b,fn)}

// ---- minimap
const map=make('canvas','map'),mx=map.getContext('2d');map.width=336;map.height=276;map.setAttribute('aria-label','Map');map.onclick=()=>map.classList.toggle('big');
make('style','',document.head).textContent='#map{position:fixed;right:8px;top:92px;width:168px;background:#0b131cdd;border:1px solid #e9dcc055;border-radius:4px;z-index:2}#map.big{width:min(92vw,672px)}#pad{grid-auto-rows:56px;grid-template-columns:56px 56px}#pad button{grid-area:auto!important}#panel .go{background:#f0a830;color:#14212e}@media(max-height:500px){#map{width:120px;top:48px;right:64px}}';
function drawMap(){const X=x=>(x+28)*6,Z=z=>(z+5)*6;mx.clearRect(0,0,336,276);
  mx.fillStyle='#e9dcc022';for(const[a,b,c,d]of[[-7,7,-5,5],[-12,12,5,29],[-28,-12,5,29],[12,28,5,29],[-12,12,29,41]])mx.fillRect(X(a),Z(c),(b-a)*6,(d-c)*6);
  mx.fillStyle='#e9dcc0';for(const[a,b,c,d,h]of BLOCK)if(h==9)mx.fillRect(X(a),Z(c),Math.max(2,(b-a)*6),Math.max(2,(d-c)*6));
  mx.font='14px sans-serif';mx.textAlign='center';for(const[t,x,z]of[['Office',0,0],['Lab wing',0,9],['Alley',0,23],['Accounts',-20,13],['Servers',20,13],['Café',0,35]])mx.fillText(t,X(x),Z(z));
  for(const id in rigs){const p=spots[id].position;mx.fillStyle=SUS.includes(id)?'#f0a830':'#8fb4e8';mx.beginPath();mx.arc(X(p.x),Z(p.z),4,0,7);mx.fill()}
  mx.save();mx.translate(X(pos.x),Z(pos.z));mx.rotate(-yaw);mx.fillStyle='#ff5a4d';mx.beginPath();mx.moveTo(0,-10);mx.lineTo(6,7);mx.lineTo(-6,7);mx.fill();mx.restore()}

// match the reflection strength of the older materials
S.traverse(o=>{const m=o.material;if(m){if(m.isMeshStandardMaterial)m.envMapIntensity=.35;if(m.isMeshBasicMaterial)m.toneMapped=false;m.needsUpdate=true}});

// ---- per frame
S.add(sun.target);Object.assign(sun.shadow.camera,{left:-12,right:12,top:12,bottom:-12});sun.shadow.camera.updateProjectionMatrix();
let frame=0;
self.step=(t,dt)=>{const open=!UI.hidden;map.hidden=open||!P.hidden;if(frame++%6==0&&!map.hidden)drawMap();
  sun.position.set(pos.x+4,9,pos.z+6);sun.target.position.set(pos.x,0,pos.z);
  for(const id in rigs){const r=rigs[id],k=t*.002+r.seed;r.torso.scale.z=1+Math.sin(k)*.02;r.arms.forEach((a,i)=>a.rotation.x=talking(id)&&i?-.5+Math.sin(t*.006)*.25:Math.sin(k*.6+i)*.04);
    r.fm.map=(t/1000+r.seed)%4<.13?r.shut:r.open}
  if(open)return;
  jv-=9.8*dt;jy=Math.max(0,jy+jv*dt);if(!jy)jv=0;C.position.y+=jy;
  if(near){const p=spots[near].position;for(let k=1;k<18;k++){const x=pos.x+(p.x-pos.x)*k/20,z=pos.z+(p.z-pos.z)*k/20;if(BLOCK.some(([a,b,c,d,h])=>h==9&&x>a&&x<b&&z>c&&z<d)){near=null;use.hidden=true;useb.disabled=true;break}}}
  for(const b of bodies){const p=b.o.position;
    if(b==held){C.getWorldDirection(dir);p.copy(C.position).addScaledVector(dir,.9);b.v.set(0,0,0);continue}
    const dx=p.x-pos.x,dz=p.z-pos.z,d=Math.hypot(dx,dz);if(d>.01&&d<b.r+.3&&p.y<1.1){b.v.x=dx/d*2.4;b.v.z=dz/d*2.4}
    b.v.y-=9.8*dt;const n=Math.ceil(Math.hypot(b.v.x,b.v.z)*dt/.08)||1;
    for(let i=0;i<n;i++){const x=p.x+b.v.x*dt/n;if(blocked(x,p.z))b.v.x*=-.5;else p.x=x;const z=p.z+b.v.z*dt/n;if(blocked(p.x,z))b.v.z*=-.5;else p.z=z}
    p.y+=b.v.y*dt;if(p.y<=b.y0){p.y=b.y0;if(b.v.y<-1.5)noise(.05,.25,600);b.v.y=b.v.y<-1?-b.v.y*b.e:0;const f=Math.exp(-b.f*dt);b.v.x*=f;b.v.z*=f}
    if(b.e>.5){b.o.rotation.x+=b.v.z*dt/b.r;b.o.rotation.z-=b.v.x*dt/b.r}}
  if(st.phase=='look'&&FIELD[st.i])goal.textContent+=`\n${st.pins.has('field')?'✓':'○'} ${FIELD[st.i].task} (${st.got}/${FIELD[st.i].n})`};
const talking=id=>talk==id;
console.assert(CASES.length==13&&[PLOT,EV,WRONG,NOTE,TIP,TITLES].every(a=>a.length==13),'Bad upgrade data');
console.assert(Object.values(FIELD).every(f=>f.at.length>=f.n),'Not enough item spots');
