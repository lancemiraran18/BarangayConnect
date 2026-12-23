// Evidence screens, harder answers, realism pass. Loads last.
// [[text|why]] is a red flag, ((text|why)) is normal. One entry per case: spot, window title, rows.
const EV=[
['mail','Inbox',["From: IT Helpdesk [[it-helpdesk@schoo1-mail.com|Digit 1 where the letter l belongs.]]","To: ((ana@school-mail.com|Her correct work address.))","Subject: [[Password expires today|False urgency stops people checking.]]","((Dear Ms. Ana,|Using your name is normal.))","[[Sign in here|Leads to a look-alike page that steals passwords.]]"]],
['pc','Documents',["((budget.xlsx.locked|A victim file, not the cause.))","[[invoice.pdf.exe|Two extensions: a program posing as a PDF.]]","[[READ_ME_TO_RESTORE.txt|A ransom note.]]","((team.jpg.locked|Another victim file.))"]],
['net','Wi-Fi networks',["((OFFICE-WIFI, WPA2, known router|The real, encrypted network.))","[[OFFICE-WIFI, open, no password|An open copy of the office name: evil twin.]]","[[Access point first seen today|An unknown device is using your name.]]","((PRINTER-SETUP, WPA2|The printer’s own network.))"]],
['logs','Sign-in log',["((08:01 ana login OK|A normal morning login.))","[[02:41 ben: 312 failures in 10 minutes|A tool is guessing passwords.]]","[[02:52 ben login OK|Success right after the guessing: account taken.]]","((17:05 ben logout|Routine.))"]],
['phone','Recent calls',["((IT Desk, ext. 100|A listed internal number.))","[[Unknown number, 9 minutes|Not in the company directory.]]","Note: [[“Give your password or lose the account”|Real IT never asks for your password.]]","((Mom, 3 minutes|A saved contact.))"]],
['phone','Messages',["From: [[Wallet Support, a personal mobile|Providers do not use personal numbers.]]","[[“Locked! Reply with your OTP in 5 minutes”|Deadline plus a code request.]]","((“Your OTP is ******. Never share it.”|A genuine provider warning.))"]],
['logs','Web server log',["((GET /index.html 200|A normal visit.))","[[GET /login?user=' OR '1'='1 200|Input rewritten into a database command.]]","[[GET /export/customers.sql 4 MB|The whole table left the server.]]","((GET /logo.png 200|Normal.))"]],
['pc','Device events',["((USB mouse connected|Normal hardware.))","[[USB “SALARY_2026” connected|A tempting label on a found drive is bait.]]","[[run_me.vbs started from the drive|Scripts should not run from a drive.]]","((Windows update finished|Routine.))"]],
['mail','Inbox',["From: Director [[director@cruz-0ffice.co|Zero for the letter o, odd ending.]]","Subject: [[Secret payment, today|Secrecy plus urgency.]]","[[“Do not call me, I am in a meeting”|It blocks you from verifying.]]","((Sent 09:05 Monday|Office hours prove nothing.))"]]];
// plausible wrong answers: two for containment, two for prevention
const WRONG=[['Delete the email and carry on','Scan the PC but keep the password','Block only this sender','Longer passwords without MFA'],
['Restart the PC and retry the files','Pay the ransom for the key','Keep backups on the same PC','Rely on antivirus alone'],
['Reboot the real router','Ask staff to pick the stronger signal','Hide the network name','Rename the Wi-Fi monthly'],
['Ask Ben to watch his account','Delete the failed login entries','Force weekly password changes','Block only that one address'],
['Call back the number that called','Wait and watch the account','Ignore every unknown caller','Give passwords only to IT staff'],
['Reply STOP to the message','Delete the SMS and the app','Use a longer PIN only','Give codes only to support agents'],
['Delete the dump file','Change only the admin password','Hide the login page address','Block quotes in the browser only'],
['Remove the USB and keep working','Format the USB and reuse it','Scan found drives on your own PC','Label company USB drives'],
['Reply to the email to confirm','Delete it and tell no one','Trust a voice you recognise','Confirm by replying to the sender']];
console.assert(EV.length==CASES.length&&WRONG.length==CASES.length&&EV.every((e,i)=>CASES[i][2][e[0]]),'Bad evidence data');
CASES[0][2].logs='ana: successful login 02:14 from a new device on the office network.';

const choose4=choose;choose=(title,right,_,next,msg)=>choose4(title,right,WRONG[st.i].slice(...(title.startsWith('Contain')?[0,2]:[2,4])),next,msg);
const plain=l=>l.replace(/(\[\[|\(\()(.*?)\|.*?(\]\]|\)\))/g,'$2');
const start4=start;start=i=>{start4(i);st.found=new Set;const[id,title,rows]=EV[i],s={mail,pc,phone:ph}[id];if(!s)return;
  const w=id=='phone'?290:512,h=id=='phone'?570:300;s.material.map.dispose();
  s.material.map=paint(w,h,g=>{g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle='#1f2a36';g.fillRect(0,0,w,36);g.fillStyle='#fff';g.font='bold 18px sans-serif';g.fillText(title,12,24);
    g.fillStyle='#17212b';g.font='17px sans-serif';rows.forEach((l,k)=>g.fillText(plain(l),12,66+k*32,w-24))});s.material.needsUpdate=true};

make('style','',document.head).textContent='#panel.ev{width:min(560px,calc(100% - 20px));max-height:72vh}.evi{background:#fff;color:#17212b;border:1px solid #8a95a3;font:14px/2.1 system-ui,sans-serif}.evi div{padding:2px 10px;border-bottom:1px solid #dde2e8}#panel .evi button{display:inline;width:auto;margin:0;padding:1px 2px;border:0;border-bottom:1px dotted #667;border-radius:0;background:none;color:inherit;font:inherit}#panel .evi .bad{background:#f8c9c4}#panel .evi .fine{background:#d3ecd6}#panel .evi p{margin:0;padding:8px 10px}';
const show4=show;show=(...a)=>{P.classList.remove('ev');show4(...a)};
function inspect(){const[id,title,rows]=EV[st.i],flags=rows.join('').match(/\[\[[^|]+/g).map(f=>f.slice(2));
  show(title,'Click every part that looks wrong. A false alarm costs 2 points.');P.classList.add('ev');
  const win=make('div','',P);win.className='evi';
  rows.forEach(l=>{const row=make('div','',win);l.split(/(\[\[.*?\]\]|\(\(.*?\)\))/).forEach(part=>{
    const m=part.match(/^(\[\[|\(\()(.*)\|(.*)(\]\]|\)\))$/);if(!m)return row.append(part);
    const[,kind,text,why]=m,bad=kind=='[[',b=make('button','',row),mark=()=>b.className=bad?'bad':'fine';
    b.textContent=text;if(st.found.has(text))mark();
    b.onclick=()=>{if(!st.found.has(text)){st.found.add(text);if(!bad)st.pen+=2}mark();
      const n=flags.filter(f=>st.found.has(f)).length;
      out2.textContent=`${bad?'Red flag':'Not a red flag'}. ${why} Found ${n} of ${flags.length}.`;
      if(n==flags.length){out2.textContent+=' Saved as evidence.';st.pins.add(id);status();st.seen.add(`${title}: ${flags.join('; ')}`)}}})});
  const out2=make('p','',win);P.append(P.querySelector('button'))}
const look4=look;look=id=>st.phase=='look'&&id==EV[st.i][0]?inspect():look4(id);

// realism: reflections, clean faces, small name labels, numbered forensic markers
const env=new T.Scene();env.background=new T.Color('#2b333d');
for(const[x,y,z,c]of[[0,7,0,'#fff1d6'],[-7,2,0,'#6f8fb0'],[7,2,4,'#ffb766']]){const m=new T.Mesh(new T.SphereGeometry(2),new T.MeshBasicMaterial({color:c}));m.position.set(x,y,z);env.add(m)}
S.environment=new T.PMREMGenerator(R).fromScene(env,.05).texture;
const grain=paint(256,256,g=>{for(let i=0;i<9000;i++){g.fillStyle=`hsl(0,0%,${40+Math.random()*30}%)`;g.fillRect(Math.random()*256,Math.random()*256,2,2)}});
grain.wrapS=grain.wrapT=T.RepeatWrapping;grain.repeat.set(6,2);
S.traverse(o=>{const m=o.material;if(m&&m.isMeshStandardMaterial){m.envMapIntensity=.35;if(o.geometry.parameters?.height>4){m.bumpMap=grain;m.bumpScale=.015}m.needsUpdate=true}});
const labels=[];
for(const id in spots){const g=spots[id];if(!g.userData.who)continue;
  g.traverse(o=>o.receiveShadow=false); // coarse shadow map blotched the faces
  const hair=g.children.find(o=>o.position.y==1.55);if(hair){hair.position.z=-.14;hair.scale.set(.85,1,.5)}
  const tag=g.children.find(o=>o.isSprite);if(!tag)continue;
  tag.material.map=paint(256,56,c=>{c.fillStyle='#0b131c';c.fillRect(0,0,256,56);c.fillStyle='#fff';c.font='26px sans-serif';c.textAlign='center';c.fillText(NAMES[IDS.indexOf(id)],128,37)});
  tag.scale.set(.46,.1,1);tag.position.y=2.22;labels.push(tag)}
const digits=[1,2,3,4,5,6,7,8,9].map(n=>paint(64,64,g=>{g.fillStyle='#ffd21f';g.fillRect(0,0,64,64);g.fillStyle='#111';g.font='bold 44px sans-serif';g.textAlign='center';g.fillText(n,32,47)})),marks={};
const inRange=o=>Math.hypot(o.x-pos.x,o.z-pos.z)<5;
setInterval(()=>{labels.forEach(t=>t.visible=inRange(t.parent.position));const list=[...(st.pins||[])];
  for(const id in spots){const n=list.indexOf(id);let m=marks[id];
    if(n>=0&&!m){m=marks[id]=new T.Sprite(new T.SpriteMaterial({map:digits[0]}));const b=new T.Box3().setFromObject(spots[id]);b.getCenter(m.position);m.position.y=b.max.y+.15;m.scale.set(.14,.14,1);S.add(m)}
    if(m){m.visible=n>=0&&inRange(m.position);if(n>=0)m.material.map=digits[n%9]}}},250);
