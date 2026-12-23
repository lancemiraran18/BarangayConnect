// Noir layer: lighting, rainy alley, UV light, witness, confrontation, case intro. Loads last.
const hemi=S.children.find(o=>o.isHemisphereLight);hemi.intensity=.34;hemi.color.set('#8899bb');
sun.intensity=.3;sun.color.set('#9bb4ff');
S.traverse(o=>{if(o.isPointLight){o.intensity=.65;o.color.set('#ffb766')}});
S.background.set('#070b12');S.fog=new T.FogExp2('#070b12',.028);R.toneMappingExposure=1.2;

const glow=c=>new T.MeshBasicMaterial({color:c,toneMapped:false});
function lamp(x,y,z,i=1.3,c='#ffc267'){ball(.1,glow(c),x,y,z);const l=new T.PointLight(c,i,11);l.position.set(x,y-.2,z);S.add(l);
  add(new T.CylinderGeometry(.1,1.3,y,24,1,true),new T.MeshBasicMaterial({color:c,transparent:true,opacity:.05,depthWrite:false,side:T.DoubleSide}),x,y/2,z).castShadow=false}
for(let i=0;i<8;i++)box(2.4,.07,.02,'#15110d',-3.8,2.02+i*.2,-4.76); // window blinds
lamp(8,2.9,11,.9);cyl(.01,.01,1.55,'#111',8,3.7,11); // interrogation lamp over the table

// rainy back alley
box(24,.2,12,M('#10151c',.15,.6),0,-.1,23);
const brick=paint(256,256,g=>{g.fillStyle='#1a0f0d';g.fillRect(0,0,256,256);for(let r=0;r<16;r++)for(let k=0;k<5;k++){g.fillStyle=`hsl(10,35%,${16+(r*7+k*5)%10}%)`;g.fillRect(k*64+r%2*32-32,r*16,61,13)}});
brick.wrapS=brick.wrapT=T.RepeatWrapping;brick.repeat.set(4,2);
const bm=new T.MeshStandardMaterial({map:brick});
soft(box(24,7,.2,bm,0,3.5,29.1));soft(box(.2,7,12,bm,-12,3.5,23));soft(box(.2,7,12,bm,12,3.5,23));
soft(box(14,4.4,.1,bm,-5,2.2,17.25));soft(box(8,4.4,.1,bm,8,2.2,17.25));
for(const x of[-7,7]){cyl(.07,.1,4,'#1b1f24',x,2,23);lamp(x,4,23)}
plane(3.4,1.1,0,3.6,28.95,S,page('THE BLUE CUP','open all night','#a8241c',420,140)).rotation.y=Math.PI;
{const l=new T.PointLight('#ff3b6b',.9,9);l.position.set(0,3.4,28);S.add(l)}
// parked car and dumpster
round(3.2,.62,1.5,M('#0e1a2b',.2,.8),-6,.65,25.5,S,.2);round(1.7,.55,1.36,M('#16263c',.1,.9),-6.2,1.2,25.5,S,.24);
for(const x of[-7,-5])for(const z of[24.75,26.25])cyl(.33,.33,.22,'#08080a',x,.33,z).rotation.x=Math.PI/2;
for(const z of[25,26])ball(.09,glow('#fff1b8'),-4.4,.7,z);
round(2.2,1.3,1.1,M('#23503a',.5,.5),9,.65,27,S,.08);
BLOCK.push([-7.7,-4.3,24.7,26.3],[7.9,10.1,26.4,27.6],[-7.15,-6.85,22.85,23.15],[6.85,7.15,22.85,23.15]);

// witness and hidden physical evidence
person('tony',-2,22,'#5b4a35','#777');reg('tony','Vendor Tony');spots.tony.userData.who=1;
mouths.tony=box(.075,.018,.012,'#7a3b36',0,1.775,.182,spots.tony);BLOCK.push([-2.25,-1.75,21.75,22.25]);
const cr=obj('print','Back-alley crate',6,0,20,.9,.9);box(.8,.8,.8,'#6b4c33',0,.4,0,cr);
const steps=[...Array(8)].map((_,i)=>{const f=plane(.13,.28,3+i*.36,.02,17.6+i*.3+i%2*.18);f.material=glow('#a77bff');f.rotation.set(-Math.PI/2,0,-.9);f.visible=false;return f});
const ev2=(([c,time],i)=>Object.assign(CASES[i][2],{
  tony:`"Around ${time} someone slipped out the back door with a ${WHO[c][5]}."`,
  print:`UV shows a fresh fingerprint. Lab match: badge #${WHO[c][6]}.`}));
console.assert(Object.keys(spots).every(k=>IDS.includes(k)),'Bad spot list');

// flashlight and UV
const fl=new T.SpotLight('#fff2d0',0,16,.42,.6);C.add(fl,fl.target);fl.target.position.z=-1;S.add(C);let mode=0;
function torch(){mode=(mode+1)%3;fl.intensity=[0,1.4,2.2][mode];fl.color.set(mode==2?'#6a2cff':'#fff2d0');steps.forEach(f=>f.visible=mode==2);tone(300,.08,'square',.1)}
addEventListener('keydown',e=>{if(e.code=='KeyF'&&!e.repeat&&e.target.tagName!='INPUT'&&UI.hidden)torch()});
{const b=make('button','light',coarse?$('pad'):$('tools'));b.textContent=coarse?'Light / UV':'Light / UV (F)';press(b,torch)}

// movie look
make('style','',document.head).textContent=`body,button,input{font-family:'Courier New',monospace}#menu h1{letter-spacing:.06em;text-shadow:0 4px 24px #000}
#panel{background:#e9dcc0;border-top:5px solid #7a1f1f;box-shadow:0 10px 30px #000a;z-index:3}#tools,#goal,#use,#aim,#stick{z-index:2}
#film{position:fixed;inset:0;z-index:1;pointer-events:none;box-shadow:inset 0 0 16vmax 3vmax #000c;background:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)' opacity='.09'/%3E%3C/svg%3E")}
#card{position:fixed;inset:0;z-index:6;display:flex;flex-direction:column;justify-content:center;padding:10vw;background:#050608f2;color:#e9dcc0;cursor:pointer;font-size:18px}#card[hidden]{display:none}#card p{max-width:60ch;min-height:6em}`;
make('div','film');
const card=make('div','card');card.hidden=true;card.tabIndex=0;let typer;
const skip=()=>{card.hidden=true;clearInterval(typer)};card.onclick=card.onkeydown=skip;

// confront suspects, intro per case
const look2=look,start2=start;
start=i=>{start2(i);card.hidden=false;card.innerHTML='<h2></h2><p></p><small>Click to begin</small>';card.children[0].textContent=`Case ${i+1}: ${TITLES[i]}`;
  const text=`${PLOT[i][1]}. Rain hits the glass. ${CASES[i][1]} Someone here is lying.`;let n=0;card.focus();
  clearInterval(typer);typer=setInterval(()=>{card.children[1].textContent=text.slice(0,++n);if(n%3==0)noise(.02,.2,3500);if(n>=text.length)clearInterval(typer)},35)};
look=id=>{if(st.phase!='look')return;
  if(id=='print'&&mode!=2)return show('Back-alley crate','Looks clean in normal light. Follow the trail with UV (F).');
  look2(id);
  if(id=='tony'){st.talked=true;say(CASES[st.i][2].tony,'ben')}
  if(SUS.includes(id)){const b=make('button','',P);b.textContent='Confront with evidence';b.className='go';b.onclick=()=>confront(id)}};
function confront(id){const name=NAMES[IDS.indexOf(id)];
  if(!['term','cctv','print','tony'].some(k=>st.pins.has(k)))return show(name,'"Confront me with what? Bring proof."');
  const guilty=id==PLOT[st.i][0],line=guilty?'"...Fine. The badge, the cameras. You got me, detective."':'"You have nothing on me!"';
  if(!guilty)st.pen+=10;show(name,guilty?line:line+' (-10)');say(line,id=='carla'?'ana':'ben')}

// rain, lightning, rain sound
const N=900,rp=new Float32Array(N*6),drop=(i,y)=>{const x=Math.random()*23.6-11.8,z=17.5+Math.random()*11.4;rp.set([x,y,z,x,y-.3,z],i*6)};
for(let i=0;i<N;i++)drop(i,Math.random()*7);
const rg=new T.BufferGeometry();rg.setAttribute('position',new T.BufferAttribute(rp,3));
const rain=new T.LineSegments(rg,new T.LineBasicMaterial({color:'#8fb4e8',transparent:true,opacity:.45}));rain.frustumCulled=false;S.add(rain);
let flash=8000;(function tick(t=0){requestAnimationFrame(tick);if(calm)return;
  for(let i=0;i<N;i++){const j=i*6+1;rp[j]-=.16;rp[j+3]-=.16;if(rp[j]<0)drop(i,7)}rg.attributes.position.needsUpdate=true;
  if(t>flash){flash=t+9000+Math.random()*14000;hemi.intensity=1.4;setTimeout(()=>hemi.intensity=.34,110);setTimeout(()=>noise(1.6,.7,180),500)}})();
setInterval(()=>noise(.5,pos.z>17?.14:.025,2000),450);
