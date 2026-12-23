// Detective layer: bigger wing, suspects, typing terminal, culprit step. Loads after the scripts in index.html.
// name, x, z, shirt, hair, what they carry, badge, alibi
const WHO={leo:['Intern Leo',-8,8,'#2f7d4a','#111','red cap',104,'in the lab charging my phone'],
 carla:['Receptionist Carla',1.8,10,'#b5544a','#3a2416','yellow scarf',117,'at the front desk'],
 jun:['Guard Jun',-3,14,'#27303d','#111','long flashlight',123,'doing my rounds'],
 rico:['IT tech Rico',8,8,'#8a7a3a','#5a3a20','grey toolbag',131,'fixing a cable outside'],
 cruz:['Director Cruz',8,14,'#444b57','#999']};
// culprit, time, attacker IP, log event (same order as CASES)
const PLOT=[['carla','02:14','10.0.0.41','ana login OK from NEW device (VPN)'],['leo','08:40','10.0.0.48','240 files renamed *.locked'],['rico','12:05','10.0.0.55','new access point OFFICE-WIFI'],['jun','02:52','10.0.0.62','ben: 312 fails, then login OK'],['leo','14:30','10.0.0.69','ana login 5 min after phone call'],['carla','19:10','10.0.0.76','new device linked to ben wallet']];
console.assert(PLOT.length==CASES.length&&PLOT.every(p=>WHO[p[0]]),'Bad plot data');
const SUS=Object.keys(WHO).slice(0,4);
const reg=(id,name)=>{IDS.push(id);NAMES.push(name)};

for(const[id,[name,x,z,shirt,hair]]of Object.entries(WHO)){
  person(id,x,z,shirt,hair);reg(id,name);const g=spots[id];g.userData.who=1;
  mouths[id]=box(.075,.018,.012,'#7a3b36',0,1.775,.182,g);
  const tag=new T.Sprite(new T.SpriteMaterial({map:page(name,id=='cruz'?'Boss':'Suspect','#13706f',330,110)}));tag.position.y=2.4;tag.scale.set(.75,.25,1);g.add(tag);
  BLOCK.push([x-.25,x+.25,z-.25,z+.25])}
spots.ana.userData.who=spots.ben.userData.who=1;
cyl(.21,.21,.12,'#c0261c',0,2.1,0,spots.leo);
add(new T.TorusGeometry(.12,.05,8,16),M('#f2c53d'),0,1.63,0,spots.carla).rotation.x=Math.PI/2;
cyl(.05,.07,.5,M('#111',.3,.8),.39,.8,.05,spots.jun);
round(.45,.28,.22,'#8d949b',-.42,.7,0,spots.rico);

// new wing
const wall=(w,d,x,z,h=4.4,c='#56655f')=>soft(box(w,h,d,c,x,h/2,z));
const solid=(w,d,x,z,h,c)=>{wall(w,d,x,z,h,c);BLOCK.push([x-w/2,x+w/2,z-d/2,z+d/2])};
box(24,.2,12,new T.MeshStandardMaterial({map:wood,roughness:.5}),0,-.1,11);
soft(box(24,.1,12,flat('#1d2124'),0,4.45,11));
wall(14,.2,-5,17.1);wall(8,.2,8,17.1);soft(box(2,1.4,.2,'#56655f',3,3.7,17.1));wall(.2,12,-12,11);wall(.2,12,12,11);wall(5,.2,-9.5,5);wall(5,.2,9.5,5);
solid(.15,5,-4.5,14.5,3,'#43524c');solid(.15,5,4.5,14.5,3,'#43524c');
for(let i=0;i<7;i++)solid(.6,.9,-11.55,6.5+i,2.2,i%2?'#6f7b86':'#8d979f'); // lockers
solid(2.6,1.4,8,11,.8,'#6b4c33'); // meeting table
for(const[x,z]of[[-11.2,16.2],[11.2,6],[11.2,16.2]])plant(x,z);
for(const x of[-8,0,8]){const l=new T.PointLight('#ffd9a0',.45,12);l.position.set(x,3.6,11);S.add(l);soft(box(1.6,.04,.5,flat('#fffbe8'),x,4.38,11))}
Object.assign(sun.shadow.camera,{left:-20,right:20,top:20,bottom:-20});sun.shadow.camera.updateProjectionMatrix();
const sign=(t,x,z,ry=Math.PI)=>{plane(2.2,.55,x,3.45,z,S,page(t,'','#13706f',400,100)).rotation.y=ry};
sign('FORENSICS LAB',-8,16.95);sign('RECEPTION',0,16.95);sign("DIRECTOR'S OFFICE",8,16.95);sign('OFFICE',-.7,5.12,0);

// new objects
const desk=(id,x,z)=>{const s=station(id,x,z);BLOCK.push([x-1.2,x+1.2,z-.55,z+.55]);return s};
const term=desk('term',-8,13);reg('term','Forensic computer');term.material.map=page('FORENSICS','> type help to start_','#0c3b22');term.material.needsUpdate=true;
for(const[i,x,z]of[[1,-8,10],[2,8,15],[3,0,12]]){desk('d'+i,x,z).material.color.set('#1b2a3a');delete spots['d'+i]} // decoration only
chair(-6.6,14,.5);chair(9,9.8,0);chair(1.4,13,0);

const obj=(id,name,x,y,z,w,d)=>{const g=hot(id,x,y,z);reg(id,name);if(w)BLOCK.push([x-w/2,x+w/2,z-d/2,z+d/2]);return g};
const bd=obj('board','Detective board',0,2.1,16.9);
box(3,1.7,.08,'#a97b4f',0,0,0,bd);
for(let i=0;i<6;i++){const x=-1+i%3,y=i<3?.38:-.38;box(.6,.45,.02,'#f4f1e6',x,y,-.06,bd);ball(.04,'#c0261c',x,y+.17,-.09,bd)}
for(const a of[.35,-.35])box(2.1,.015,.01,'#c0261c',0,0,-.09,bd).rotation.z=a;
const cv=obj('cctv','CCTV monitor',-3,0,16.3,1.4,.7);
box(1.4,.9,.7,'#3b4550',0,.45,0,cv);box(1.1,.7,.08,'#0e1013',0,1.35,0,cv);
plane(1.02,.62,0,1.35,-.05,cv,page('CAM 2 REC','4 views, night mode','#222')).rotation.y=Math.PI;
const bk=obj('book','Visitor logbook',3,0,8,.6,.5);
cyl(.06,.2,1,'#444',0,.5,0,bk);box(.7,.06,.5,'#7a2f35',0,1.03,0,bk);box(.62,.02,.42,'#fff',0,1.07,0,bk);
const bi=obj('bin','Trash bin',-10,0,15,.7,.7);
cyl(.35,.28,.7,M('#48525c',.4,.6),0,.35,0,bi);ball(.15,'#fff',.05,.75,0,bi);ball(.12,'#f7dc6f',-.15,.72,.1,bi);
const pr=obj('printer','Printer',10.8,0,9,.9,.7);
box(.9,.8,.7,'#6b4c33',0,.4,0,pr);round(.75,.35,.55,'#dfe3e6',0,1,0,pr);box(.45,.01,.4,'#fff',0,1.19,.1,pr);
S.traverse(o=>{const m=o.material;if(m&&m.isMeshBasicMaterial){m.toneMapped=false;m.needsUpdate=true}});

// case evidence for the new objects
const ev1=(([c,time,ip],i)=>Object.assign(CASES[i][2],{
  cctv:`${time}: a person with a ${WHO[c][5]} uses a computer with the lights off.`,
  book:'Badges: '+SUS.map(id=>`#${WHO[id][6]} ${WHO[id][0]}`).join(', '),
  term:`Trace of ${ip}: device signed in with badge #${WHO[c][6]}.`}));
const FLAVOR={bin:'Torn sticky note with an old Wi-Fi password. Bad habit, but not proof.',printer:'Last print job: the lunch menu.'};

// typing terminal
make('style','',document.head).textContent='#term{position:fixed;inset:60px 8px 70px;max-width:640px;margin:auto;z-index:4;display:flex;flex-direction:column;gap:6px;padding:12px;background:#04120a;color:#6f9;border:8px solid #2b333d;border-radius:10px;font:14px/1.5 ui-monospace,monospace}#term[hidden]{display:none}#term pre{flex:1;margin:0;overflow:auto;white-space:pre-wrap;font:inherit}#term input{background:#000;color:#6f9}#panel p{white-space:pre-line}#chips{display:flex;flex-wrap:wrap;gap:4px}#chips button{font-size:13px;padding:6px 8px}';
const tm=make('div','term'),out=make('pre','',tm),cmd=make('input','',tm),shut=make('button','',tm);
cmd.placeholder='Type a command, e.g. help';cmd.setAttribute('aria-label','Terminal command');cmd.autocomplete='off';cmd.autocapitalize='off';cmd.setAttribute('autocorrect','off');cmd.spellcheck=false;
shut.textContent='Close terminal';shut.onclick=()=>tm.hidden=true;tm.hidden=true;
function openTerm(){rest();if(document.pointerLockElement)document.exitPointerLock();P.hidden=true;tm.hidden=false;
  if(st.out==null)st.out='CYBERTRACE FORENSICS. Type help.\n';out.textContent=st.out;if(!coarse)setTimeout(()=>cmd.focus())} // delay: the E key must not type into the box
function run(line){const[c,a]=line.trim().toLowerCase().split(/\s+/),[who_,time,ip,ev]=PLOT[st.i];
  if(c=='help')return 'ls, cat <file>, scan, trace <ip>, block <ip>, clear, exit';
  if(c=='ls')return 'auth.log  alert.txt';
  if(c=='cat')return a=='auth.log'?`08:01 10.0.0.12 ana login OK\n08:15 10.0.0.15 ben login OK\n${time} ${ip} ${ev}`:a=='alert.txt'?CASES[st.i][1]:'No such file.';
  if(c=='scan')return `10.0.0.1  ROUTER\n10.0.0.12 ANA-PC\n10.0.0.15 BEN-PC\n${ip} UNKNOWN`;
  if(c=='trace'){if(a!=ip)return a?'Normal office device, or not on this network.':'Usage: trace <ip>';
    st.pins.add('term');status();return `Tracing...\nDevice signed in with badge #${WHO[who_][6]}.\nSaved as evidence. Who owns that badge?`}
  if(c=='block'){if(a!=ip){st.pen+=5;return 'Wrong target. You cut off a normal user (-5).'}return ip+' blocked. Attacker is offline.'}
  return 'Unknown command. Type help.'}
const submit=()=>{const v=cmd.value.trim();if(!v)return;cmd.value='';
  if(v=='exit')return tm.hidden=true;
  st.out=v=='clear'?'':st.out+`$ ${v}\n${run(v)}\n`;out.textContent=st.out;out.scrollTop=out.scrollHeight};
cmd.onkeydown=e=>{noise(.02,.25,4000);if(e.key=='Escape')tm.hidden=true;if(e.key=='Enter')submit()};
if(coarse){const row=make('div','chips',tm);tm.insertBefore(row,cmd);
  for(const c of['help','ls','cat auth.log','scan','trace ','block ']){const b=make('button','',row),ask=c.endsWith(' ');b.textContent=ask?c+'…':c;
    b.onclick=()=>{cmd.value=c;ask?cmd.focus():submit()}}}

function board(){show('Detective board',`${CASES[st.i][1]}\nTime of attack: ${PLOT[st.i][1]}\n\nPinned: ${[...st.pins].map(p=>NAMES[IDS.indexOf(p)]).join(', ')||'nothing yet'}\n\nSuspects: ${SUS.map(id=>WHO[id][0]).join(', ')}`)}

// hooks into the existing game
const look1=look,start1=start,debrief1=debrief;
start=i=>{tm.hidden=true;start1(i)};
look=id=>{if(st.phase!='look')return;
  if(id=='term')return openTerm();
  if(id=='board')return board();
  look1(id);const p=P.querySelector('p'),w=WHO[id];
  if(FLAVOR[id])p.textContent=FLAVOR[id];
  if(w){st.talked=true;p.textContent=w[7]?`"At ${PLOT[st.i][1]}? I was ${w[7]}. Am I a suspect?"`:'"Do not guess. Trace the device, check the cameras and the logbook, then tell me who did it."';say(p.textContent,id=='carla'?'ana':'ben')}};
debrief=(note='')=>show('Who did it?',(note?note+'\n\n':'')+'Your evidence:\n'+['term','cctv','book','tony','print'].filter(k=>st.pins.has(k)).map(k=>CASES[st.i][2][k]).join('\n'),
  SUS.map(id=>[WHO[id][0],()=>{if(id!=PLOT[st.i][0]){st.pen+=15;return debrief('Wrong person (-15). Check the evidence.')}debrief1()}]));
const ab=[...$('tools').children].find(b=>b.textContent=='Accuse'),go=ab.onclick;
ab.onclick=()=>st.phase=='look'&&!(st.pins.has('term')||st.pins.has('cctv'))?show('Not yet','Find who did it first. Trace the attacker at the Forensic computer, or check the CCTV. Pin the logbook too.'):go();
