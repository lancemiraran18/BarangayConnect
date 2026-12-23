// Agency layer: 3 new cases, random culprit, door log, coded note, notebook, rank. Loads last.
[['Web break-in','The customer database appeared for sale online.',{logs:"GET /login?user=' OR '1'='1 -- returned 200, then the whole user table was downloaded.",pc:'A file customers_dump.sql was created at night.',ben:'"My login page pastes what you type straight into the database query."'},'Take the page offline and patch the query','Use parameterized queries and validate input','Typed text ran as a database command (SQL injection).'],
['Lost USB','A strange program is sending files out of the office.',{pc:'USB "SALARY_2026" was inserted. A hidden script ran.',ana:'"I found it in the parking lot and plugged it in."',logs:'A new scheduled task uploads documents every 10 minutes.'},'Disconnect the PC and keep the USB for forensics','Never plug in found devices; block unknown USB drives','A bait USB planted malware.'],
["The boss's secret order",'Accounting nearly sent ₱250,000 on an order from the Director.',{mail:'From director@cruz-0ffice.co: "Pay today. Tell no one."',phone:'A voice note sounds like the Director, from an unknown number.',ana:'"He said he was in a meeting, so I must not call him."'},'Stop the payment and alert the bank','Confirm money requests on a second, known channel','A look-alike address and a cloned voice posed as the boss.']].forEach(c=>CASES.push(c));
PLOT.push(['leo','01:20','10.0.0.83','web server sent 4,000 customer rows'],['leo','10:05','10.0.0.90','removable drive mounted, script started'],['leo','16:45','10.0.0.97','mail rule added: hide bank replies']);
TITLES.push('For sale','Parking lot gift','The secret order');
while(cfg.stars.length<CASES.length)cfg.stars.push(0);

const NOTE=['The fake page worked. Use her password tonight.','Files locked. Wait for payment.','My copy of the Wi-Fi is louder than theirs.','ben12345. Too easy.','Say you are from IT. Make her hurry.','Get the code before the 5 minutes end.','The login box talks to the database.','Drop it where someone curious parks.','Sound like the boss. Forbid the callback.'];
const TIP=['Phishing, ATT&CK T1566. Read a sender domain letter by letter.','Ransomware, T1486. Keep 3 copies on 2 media, 1 offline.','Evil twin, T1557.004. A matching network name proves nothing.','Brute force, T1110. A long passphrase beats a short complex one.','Voice phishing, T1566.004. Hang up and call the listed number.','OTP theft, T1111. A real provider never asks for your code.','Web app exploit, T1190. Parameterized queries keep input as data.','Removable media, T1091. Found USB drives go to IT, not into a PC.','Impersonation, T1656. Urgency plus secrecy is a warning sign.'];
console.assert([NOTE,TIP,TITLES,PLOT].every(a=>a.length==CASES.length),'Bad agency data');
const ROOM={leo:'forensics lab',carla:'front desk',jun:'hallway',rico:'outside cable box'};
const clues=i=>{const[,time,ip]=PLOT[i];ev1(PLOT[i],i);ev2(PLOT[i],i);CASES[i][2].term=`Trace of ${ip}: the device was in the Office PC room at ${time}.`};
PLOT.forEach((_,i)=>clues(i));

// new culprit every run, so answers cannot be memorised
const start3=start;start=i=>{PLOT[i][0]=SUS[Math.random()*SUS.length|0];clues(i);start3(i);st.seen=new Set;st.t0=Date.now()};

const run1=run;run=line=>{const[c,a]=line.trim().toLowerCase().split(/\s+/),[bad,time,ip]=PLOT[st.i];let r;
  if(c=='help')return run1(line)+', doors, decode note.b64';
  if(c=='ls')return run1(line)+'  note.b64';
  if(c=='cat'&&a=='note.b64')return btoa(NOTE[st.i]);
  if(c=='decode'){if(a!='note.b64')return 'Usage: decode note.b64';r=`Attacker note: ${NOTE[st.i]}\n(Base64 is encoding, not encryption. Anyone can reverse it.)`}
  else if(c=='doors')r=`Badge swipes at ${time}:\n`+SUS.map(id=>`#${WHO[id][6]}  ${id==bad?'OFFICE PC ROOM':ROOM[id]}`).join('\n')+'\nCheck badges in the logbook. Whose alibi is a lie?';
  else if(c=='trace'&&a==ip){st.pins.add('term');status();r='Tracing...\nThe device was inside the Office PC room. Run doors.'}
  else return run1(line);
  st.seen.add(r);return r};
if($('chips'))for(const c of['doors','decode note.b64']){const b=make('button','',$('chips'));b.textContent=c;b.onclick=()=>{cmd.value=c;submit()}}

const look3=look;look=id=>{look3(id);const clue=st.phase=='look'&&CASES[st.i][2][id];
  if(clue&&!P.hidden&&(id!='print'||mode==2))st.seen.add(`${NAMES[IDS.indexOf(id)]}: ${clue}`)};
const note=make('button','',$('tools'));note.textContent='Notebook';
press(note,()=>{if(st.phase=='look'&&UI.hidden)show('Notebook',[...st.seen].join('\n\n')||'Nothing yet. Investigate.')});

// speed bonus, field tip and rank
const debrief3=debrief;debrief=msg=>{if(!st.timed){st.timed=true;if(Date.now()-st.t0<3e5)st.pts=Math.min(st.pts+10,100+st.pen)}
  debrief3(msg);
  if(st.phase=='done'){const n=cfg.stars.reduce((a,b)=>a+b,0);make('p','',P).textContent=`${TIP[st.i]}\nRank: ${['Rookie','Analyst','Investigator','Cyber Chief'][Math.min(3,n/7|0)]} (${n} stars)`}};
