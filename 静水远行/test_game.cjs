// Deterministic rules tests, with DOM/canvas stand-ins. Does not certify browser rendering.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/stillwater.html','utf8');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const noop=()=>{},elements={},store={};
function element(id){return elements[id]??={textContent:'',innerHTML:'',style:{},dataset:{},classList:{toggle:noop},addEventListener:noop,setAttribute:noop,focus:noop,click:noop,setPointerCapture:noop,getBoundingClientRect:()=>({width:1200,height:800}),getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop})},{get:(o,k)=>o[k]??noop}),tagName:'DIV'};}
const doc={getElementById:element,querySelectorAll:()=>[],addEventListener:noop,hidden:false,activeElement:{tagName:'BODY'}};
const sandbox={document:doc,window:{addEventListener:noop},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},ResizeObserver:class{observe(){}},devicePixelRatio:1,requestAnimationFrame:noop,setInterval:noop,setTimeout:noop,clearTimeout:noop,console,Blob,URL,confirm:()=>true};
vm.createContext(sandbox);vm.runInContext(script,sandbox);
const run=s=>vm.runInContext(s,sandbox);let count=0;
function check(name,code){try{assert.equal(run(code),true);console.log('PASS',name);count++;}catch(e){console.error('FAIL',name);throw e;}}
check('loaded rod and its water entry mirror through a complete sweep at two viewport sizes', `(()=>{
 const g={state:'fight',distance:14,load:1.5},oldW=W,oldH=H;
 let previous=null,reference=[];
 try{
  for(const width of [1200,640]){
   W=width;H=width===1200?800:920;previous=null;
   for(let i=0;i<=100;i++){
    const travel=(i-50)*.0032;
    const a=rodCurve(W*.26,H*.88,W*.26,H*.28,W*(.26+travel),H*.53,g,'bottom');
    const b=rodCurve(W*.74,H*.88,W*.74,H*.28,W*(.74-travel),H*.53,g,'bottom');
    if(!a.every((p,j)=>Math.abs(p.x+b[j].x-W)<.02&&Math.abs(p.y-b[j].y)<.02))return false;
    const tip=a[18],x=tip.x/W,y=tip.y/H;
    if(previous&&Math.hypot(x-previous.x,y-previous.y)>.02)return false;
    if(width===1200)reference[i]={x,y};else if(Math.hypot(x-reference[i].x,y-reference[i].y)>.00004)return false;
    previous={x,y};
   }
  }
  return reference[100].x-reference[0].x>.03;
 }finally{W=oldW;H=oldH;}
})()`);
check('near-bank sweep keeps the loaded tip above the water entry without snapping', `(()=>{
 const oldW=W,oldH=H;
 try{
  for(const [width,height] of [[1200,800],[640,920]]){
   W=width;H=height;
   for(const [mode,load,last] of [['float',7,1.1],['bottom',3.8,1.8]]){
    for(const [rootX,aimX,aimY] of mode==='float'?[[.61,.575,.205],[.32,.31,.34]]:[[.61,.51,.415],[.32,.31,.56]]){
     for(const entryX of [.32,.52,.58,.72]){
      const g={state:'fight',load};let previous=null;
      for(let distance=10;distance>=last-.00001;distance-=.05){
       g.distance=distance;
       const ty=H*(.83-.45*(1-Math.exp(-distance/19)));
       const tip=rodCurve(W*rootX,H*1.014,W*aimX,H*aimY,W*entryX,ty,g,mode)[18];
       if(!Number.isFinite(tip.x)||!Number.isFinite(tip.y))return false;
       if(distance<3&&tip.y>=ty-H*.012)return false;
       if(previous&&Math.hypot((tip.x-previous.x)/W,(tip.y-previous.y)/H)>.017)return false;
       previous=tip;
      }
     }
    }
   }
  }
  return true;
 }finally{W=oldW;H=oldH;}
})()`);
check('one-third static hang across 24 length, load and action combinations', `(()=>{
 for(const [length,fixed] of [[2.4,.4],[6.3,.3]])for(const action of ['medium','fast','uniform']){
  for(const ref of [.5,1,2,4]){
   const stiffness=calibratedEI(length,fixed,ref,action);
   const beam=solveRod(length-fixed,stiffness,0,0,ref*9.80665,action,true);
   if(Math.abs(beam.y[18]-length/3)>.001||beam.residual>=.00008)return false;
  }
 }
 return true;
})()`);
check('rod equilibrium converges and preserves section lengths under cross loads', `(()=>{
 for(const load of [0,5,15,35,65])for(const side of [-8,-2,0,2,8]){
  const r=solveRod(3,81,12,side,load);
  if(r.residual>.00008)return false;
  for(let i=1;i<=18;i++)if(Math.abs(Math.hypot(r.x[i]-r.x[i-1],r.y[i]-r.y[i-1])-3/18)>1e-10)return false;
 }
 return true;
})()`);
check('12 unique species; all references legal',`FISH.length===12&&new Set(FISH.map(f=>f.id)).size===12&&FISH.every(f=>f.waters.every(w=>WATERS[w])&&f.baits.every(b=>BAITS[b])&&f.modes.every(m=>MODES[m]))`);
check('save roundtrip and independent key',`S.money=432;save();S=clean(JSON.parse(localStorage.getItem(KEY)));S.money===432&&KEY==='mg_stillwater_v1'`);
check('malformed version rejected',`(()=>{try{clean({v:99});return false}catch{return true}})()`);
check('invalid values sanitized',`(()=>{const d=clean({...defaults(),money:-50,depth:Infinity,gear:{rod:99},keep:[{species:'bad'}]});return d.money===0&&d.depth===1.5&&d.gear.rod===2&&d.keep.length===0})()`);
check('both V4 methods reach bite with real time updates',`(()=>{started=true;const rng=Math.random;Math.random=()=>0;for(const m of ['bottom','float']){S=defaults();S.mode=m;normalizeBait();idle();cast();for(let i=0;i<3000&&!['bite','idle'].includes(G.state);i++){if(G.state==='retrieve')G.hold=true;update(1/60);}if(G.state!=='bite')return false;strike();if(G.state!=='fight')return false;}Math.random=rng;return true})()`);
check('opening travel during fight is blocked',`(()=>{modalType='';G.state='fight';menu('travel');return modalType===''})()`);
check('background pauses fight and clock',`(()=>{document.hidden=true;const t=S.time,d=G.distance;update(10);document.hidden=false;return t===S.time&&d===G.distance})()`);
check('guide pauses gameplay',`(()=>{guide();const t=S.time;update(10);const ok=t===S.time;closeModal();return ok})()`);
check('one landing creates one fish and one XP award',`(()=>{S=defaults();G.fish={id:'one',species:'crucian',weight:.5,value:12,water:0};land();const xp=S.xp;land();return S.xp===xp&&S.book.crucian.count===1&&S.pending.id==='one'})()`);
check('pending fish restored on save load',`(()=>{save();S=clean(JSON.parse(localStorage.getItem(KEY)));return S.pending.id==='one'&&S.pending.value===12})()`);
check('repeated sell cannot duplicate money',`(()=>{const m=S.money;settle('sell');settle('sell');return S.money===m+12&&!S.pending})()`);
check('full keep rejects fish without losing pending catch',`(()=>{S.keep=Array.from({length:12},(_,i)=>({id:'k'+i,species:'crucian',weight:.5,value:12,water:0}));S.pending={id:'full',species:'crucian',weight:.5,value:12,water:0};settle('keep');return S.keep.length===12&&S.pending.id==='full'})()`);
check('duplicate fish IDs removed on import',`(()=>{const d=clean({...defaults(),keep:[S.keep[0],S.keep[0]],pending:S.keep[0]});return d.keep.length===1&&d.pending===null})()`);
check('holding with starter line against a large fish breaks line',`(()=>{S=defaults();S.mode='float';modalType='';G={...G,state:'fight',fish:{species:'carp',weight:7},hold:true,tension:.3,distance:35,energy:1,timer:0,over:0,slack:0,surge:8,surgeTime:0};for(let i=0;i<600&&G.state==='fight';i++)update(1/60);return G.state==='idle'})()`);
check('controlled reeling can land starter fish',`(()=>{S=defaults();G={...G,state:'fight',fish:{id:'small',species:'crucian',weight:.3,value:7,water:0},hold:true,tension:.3,distance:35,energy:1,timer:0,over:0,slack:0,surge:6,surgeTime:0};for(let i=0;i<3600&&G.state==='fight';i++){G.hold=G.tension<.65&&G.surgeTime<=0;update(1/60);}return G.state==='result'&&S.pending.id==='small'})()`);
check('save denial returns explicit failure',`(()=>{const original=localStorage.setItem;localStorage.setItem=()=>{throw Error('denied')};const ok=save()===false&&!storageOK;localStorage.setItem=original;return ok})()`);

run(`function setupFight(mode='bottom',weight=5){S=defaults();S.mode=mode;modalType='';started=true;G={...G,state:'fight',burstReserve:1,runPressure:0,onRack:false,inwardTime:0,swimHeading:0,turnSign:1,headingSeed:0,side:0,steer:0,steerPose:0,liftPose:0,handGive:0,position:0,walkTarget:0,flexLoad:0,raisedLine:0,looseLine:0,liftTime:0,nextTurn:undefined,fish:{id:'test',species:'carp',weight,value:100,water:0},distance:25,castLength:25,lineOut:25,energy:1,timer:1,tension:0,load:0,over:0,slack:0,surge:10,surgeTime:0,hold:true,lift:false};}`);
check('initial strike produces immediate load',`(()=>{setupFight('float',1);G.state='bite';strike();return G.load>.2&&G.tension>0})()`);
check('low drag caps sustained load and pays out',`(()=>{setupFight();S.drag=20;const initial=G.distance;for(let i=0;i<60;i++)fightStep(1/60);return G.state==='fight'&&G.distance>initial&&G.outSpeed>0&&G.load<=rig().dragMax*.2+.01})()`);
check('low drag stays bounded through a burst',`(()=>{setupFight();S.drag=20;G.surgeTime=1;for(let i=0;i<30;i++)fightStep(1/60);return G.state==='fight'&&G.load<.5&&G.outSpeed>0})()`);
check('small fish retrieve near maximum speed',`(()=>{setupFight('bottom',.1);fightStep(.01,true);return G.reelSpeed>rig().speed*.9&&G.outSpeed===0})()`);
check('larger resistance reduces winding speed',`(()=>{setupFight('bottom',.1);fightStep(.01,true);const fast=G.reelSpeed;setupFight('bottom',1);S.drag=95;fightStep(.01,true);return G.reelSpeed<fast&&G.reelSpeed>0&&G.outSpeed>0})()`);
check('hand rod release cannot pay out line',`(()=>{setupFight('float',1);G.hold=false;const d=G.distance;for(let i=0;i<30;i++)fightStep(1/60);return G.lineOut===25&&G.outSpeed===0&&G.distance<=d})()`);
check('hand rod release reduces load',`(()=>{setupFight('float',1);fightStep(.01,true);const up=G.load;G.hold=false;fightStep(.01,true);return G.load<up})()`);
check('cast power changes actual distance',`(()=>{S=defaults();S.mode='bottom';S.power=20;const a=castDistance();S.power=90;return castDistance()>a*1.5})()`);
check('hand-rod power reaches one rod length at 50 and twice the length less one metre at 100', `(()=>{
 S=defaults();S.mode='float';S.power=50;
 const midway=castDistance();S.power=100;G.target.y=.45;
 return midway===6.3&&castDistance()===11.6;
})()`);
check('cast coordinate changes depth and habitat',`(()=>{S=defaults();G.target={x:.25,y:.55};const a=spotContext();G.target={x:.63,y:.43};const b=spotContext();return a.hab!==b.hab&&b.depth>a.depth})()`);
check('pike favours grass over unsuitable bottom',`(()=>{S=defaults();S.time=420;S.mode='spin';const f=FISH.find(f=>f.id==='pike');return fishWeight(f,{depth:2,hab:'grass'})>fishWeight(f,{depth:2,hab:'silt'})*4})()`);
check('crucian favours shallow over deep water',`(()=>{S=defaults();const f=FISH[0];return fishWeight(f,{depth:2,hab:'silt'})>fishWeight(f,{depth:9,hab:'silt'})*2})()`);
check('catfish night activity is higher than noon',`(()=>{S=defaults();S.mode='bottom';const f=FISH.find(f=>f.id==='catfish'),c={depth:5,hab:'hole'};S.time=60;const night=fishWeight(f,c);S.time=720;return night>fishWeight(f,c)*5})()`);
check('species specific star and blue thresholds',`FISH.every(f=>grade(f,f.trophy)==='star'&&grade(f,f.blue)==='blue'&&grade(f,f.min)==='normal')`);
check('blue catch persists grade, value and collection',`(()=>{S=defaults();G.fish={id:'blue',species:'crucian',weight:1.7,value:fishValue(FISH[0],1.7),water:0};land();save();S=clean(JSON.parse(localStorage.getItem(KEY)));return grade(FISH[0],S.pending.weight)==='blue'&&S.pending.value===163&&S.book.crucian.blues===1})()`);
check('30, 60 and 120 Hz produce close fight travel',`(()=>{const distances=[];for(const hz of [30,60,120]){setupFight('bottom',.4);for(let i=0;i<hz;i++)fightStep(1/hz);distances.push(G.distance);}return Math.max(...distances)-Math.min(...distances)<.05})()`);
check('paint executes for all rods, night and fight',`(()=>{S.pending=null;for(const mode of Object.keys(MODES)){S.mode=mode;for(const state of ['idle','casting','bite','fight','retrieve']){G.state=state;G.target={x:.5,y:.6};paint(3);}}S.time=60;paint(8);return true})()`);
check('parked bite keeps its fish while another rod is active', `(()=>{
 S=defaults();started=true;modalType='';slot=0;parked.fill(null);idle();cast();
 update(.8);switchRod(1);const waiting=parked[0];waiting.game.state='nibble';waiting.game.timer=0;
 tickRack(.05);const fish=waiting.game.fish;
 if(G.state!=='idle'||waiting.game.state!=='bite'||!fish)return false;
 switchRod(0);return G.fish.id===fish.id&&G.state==='bite'&&S.baitStock.worm===25;
 })()`);
check('score ducks for fish signals and recovers', `(()=>{G.state='wait';duck=0;score.volume=volume*.25;const baseline=score.volume;duck=2;mixAudio(.1);const quiet=score.volume;duck=0;mixAudio(.5);return quiet<baseline&&score.volume>quiet&&baseline<=.025})()`);
check('continuous lift exhausts its stroke', `(()=>{setupFight('bottom',.5);G.lift=true;G.hold=false;for(let i=0;i<65;i++)fightStep(.02);return G.reelSpeed===0})()`);
check('7 kg hand rod displays roughly 20 and 45 percent while lifting bream', `(()=>{
 const loads=[.5,1].map(weight=>{setupFight('float',weight);G.fish.species='bream';G.timer=0;G.headingSeed=0;G.steer=0;fightStep(.02,true);return G.load/rig().rod;});
 return loads[0]>.20&&loads[0]<.30&&loads[1]>.40&&loads[1]<.51;
})()`);
check('two kg reel yields to fresh two kg bream and gains on exhausted fish', `(()=>{
 const rates=[1,.12].map(energy=>{setupFight('bottom',2);G.fish.species='bream';G.energy=energy;G.surgeTime=0;G.timer=0;G.headingSeed=0;G.steer=0;S.drag=100;fightStep(.02,true);return G.reelSpeed-G.outSpeed;});
 return rates[0]<0&&rates[1]>0;
})()`);
check('practice runs a real fight then restores equipment and economy', `(()=>{
 setupFight();G.state='idle';G.practice=null;S.water=1;S.spot=2;S.gear.line=2;const before=JSON.stringify(S);
 modalType='drills';trial(3);if(!G.practice||S.water!==0||G.state!=='fight')return false;land();
 return before===JSON.stringify(S)&&G.state==='idle'&&!G.practice;
})()`);
check('4.5 kg hand-rod limit rewards pressure control', `(()=>{
 function attempt(control){
 setupFight('float',4.5);G.fish.species='carp';G.castLength=G.distance=5.2;G.headingSeed=0;G.side=0;G.steer=0;G.rub=0;G.surge=4;G.target={x:.5,y:.6};S.pending=null;
 for(let i=0;i<9000&&G.state==='fight';i++){
   G.hold=control?(G.over<.12&&G.surgeTime<=0):true;
   if(control)G.steer=Math.sign(Math.sin(G.swimHeading));
   fightStep(1/60);
 }
 return G.state;
 }
 return attempt(false)==='idle'&&attempt(true)==='result';
})()`);
check('bottom bell waits for player, even after returning to the open tab', `(()=>{
 S=defaults();G.practice=null;modalType='';started=true;idle();cast();advanceFishSignal(120);
 const fish=G.fish;if(!fish||G.state!=='bite')return false;
 advanceFishSignal(600);if(G.fish!==fish||G.state!=='bite')return false;strike();return G.state==='fight';
})()`);
check('first three landed fish gate novice protection regardless of failed casts', `(()=>{
 S=defaults();S.casts=90;const early=scheduleBite();S.book.carp={count:3,best:.6};return early.gentle&&early.seconds<=6&&!scheduleBite().gentle;
})()`);
check('head turn produces geometric slack and a gradual visual unloading', `(()=>{
 setupFight('bottom',1);G.practice=null;G.nextTurn=G.timer+.01;G.flexLoad=2;G.hold=false;
 const start=G.distance;fightStep(.05);
 if(!(G.swimHeading>0&&G.swimAlong>0&&G.distance>=start))return false;
 const before=G.distance;
 for(let i=0;i<11;i++)fightStep(.05);
 if(!(G.distance<before&&G.looseLine>.1&&G.load===0&&G.flexLoad>0&&G.flexLoad<2))return false;
 const length=G.lineOut;G.hold=true;fightStep(.05);
 return G.lineOut<length&&Math.abs(G.looseLine-Math.max(0,G.lineOut-G.distance-G.raisedLine))<1e-8;
})()`);
check('switching from fighting bottom to hand and back preserves fish as slack self-tightens', `(()=>{
 setupFight('bottom',1);slot=0;parked.fill(null);G.gentle=false;G.practice=null;G.hold=false;
 G.fish.id='rack-fish';G.lineOut=G.distance+.8;G.looseLine=.8;G.inwardTime=.3;G.swimHeading=2.08;G.nextTurn=100;
 const savedLength=G.lineOut;switchRod(2);
 for(let i=0;i<60;i++)tickRack(.05);
 switchRod(0);
 return G.state==='fight'&&G.fish.id==='rack-fish'&&G.looseLine<.001&&G.load>0&&G.lineOut>=savedLength-1e-8;
})()`);
check('unlocked spool and crank move together; locked spool holds its line', `(()=>{
 setupFight('bottom',2);S.drag=30;G.hold=true;fightStep(.02,true);
 if(!(G.reelSpeed>0&&G.outSpeed>G.reelSpeed&&G.load<=.600001))return false;
 const old=G.lineOut;fightStep(.02);
 if(Math.abs(G.lineOut-old-(G.outSpeed-G.reelSpeed)*.02)>1e-8)return false;
 S.locked=true;fightStep(.05);return G.outSpeed===0&&G.load>.6;
})()`);
check('a slipping spool can show net retrieval at its drag ceiling', `(()=>{
 setupFight('bottom',2);G.fish.species='bream';S.gear.reel=1;
 fightStep(.02,true,0);
 return Math.abs(G.load-3.8)<1e-6&&G.outSpeed>0&&G.reelSpeed>G.outSpeed
 &&reelMotion(G,false)==='泄力滑出 · 净回线';
})()`);
check('the held crank eases under a slipping drag and restores speed on slack line', `(()=>{
 setupFight('bottom',2);G.fish.species='bream';S.drag=65;
 fightStep(.02,true,0);
 const request=rig().speed/(1+3.5*(G.fishForce/rig().torque)**2);
 if(!(G.outSpeed>G.reelSpeed&&G.reelSpeed<request*.7))return false;
 G.lineOut=G.distance+4;
 fightStep(.02,false,0);
 const unloadedRequest=rig().speed/(1+3.5*(G.fishForce/rig().torque)**2);
 return G.outSpeed===0&&Math.abs(G.reelSpeed-unloadedRequest)<1e-9;
})()`);
check('locked resting bream has small visible load fluctuations below crank stall', `(()=>{
 setupFight('bottom',2);G.fish.species='bream';G.target.x=.6;G.energy=.78;S.locked=true;
 const loads=[];
 for(let i=0;i<240&&G.state==='fight';i++){
  fightStep(1/60,i===0,0);
  if(i>=30)loads.push(Math.round(100*G.tension));
 }
 const range=Math.max(...loads)-Math.min(...loads);
 return G.state==='fight'&&range>=3&&range<=10&&Math.max(...loads)<84;
})()`);
check('a locked reel retrieves and tires a resting fish faster but overloads on its next surge', `(()=>{
 function play(locked){
  setupFight('bottom',1.6);G.fish.species='bream';G.gentle=false;G.target.x=.6;
  S.drag=65;S.locked=locked;
  for(let i=0;i<40;i++)fightStep(1/60,i===0,0);
  const rest={distance:G.distance,energy:G.energy,state:G.state};
  G.surgeTime=1;
  for(let i=0;i<65&&G.state==='fight';i++)fightStep(1/60,false,0);
  return {rest,end:G.state};
 }
 const open=play(false),locked=play(true);
 return locked.rest.state==='fight'&&locked.rest.distance<open.rest.distance
 &&locked.rest.energy<open.rest.energy&&locked.end==='idle'&&open.end==='fight';
})()`);
check('hand rod has finite forward travel and can regain it', `(()=>{
 setupFight('float',2);G.gentle=false;G.looseLine=0;G.nextTurn=100;G.position=0;G.walkTarget=0;G.surgeTime=2;moveOnBank(1);moveOnBank(1);moveOnBank(1);
 const start=G.distance;for(let i=0;i<40;i++)fightStep(.04);const front=G.position,far=G.distance;
 if(front!==1.6||G.distance<=start)return false;
 moveOnBank(-1);for(let i=0;i<20;i++)fightStep(.04);
 return G.position<front&&G.distance<far&&G.distance<=start+G.position+G.handGive;
})()`);
check('a hand-rod burst takes bounded reach without paying out fixed line', `(()=>{
 setupFight('float',4.5);G.hold=false;G.surgeTime=1.2;
 G.distance=G.lineOut=G.castLength=5.2;
 const start=G.distance;
 for(let i=0;i<60;i++)fightStep(1/60,false,0);
 if(!(G.distance>start+.45&&G.distance<=start+.85&&G.lineOut===G.castLength&&G.outSpeed===0))return false;
 const far=G.distance;G.surgeTime=1;
 for(let i=0;i<90;i++)fightStep(1/60,false,0);
 if(G.distance>start+.85||G.distance-far>.10||G.position!==0)return false;
 G.hold=true;const gave=G.handGive;
 for(let i=0;i<45;i++)fightStep(1/60,false,Math.PI/3);
 return G.distance<far&&G.handGive<gave&&G.lineOut===G.castLength&&G.outSpeed===0;
})()`);
check('same weight can be blue or ordinary and retains both grade and record on reload', `(()=>{
 const fish={id:'paired',species:'carp',weight:1.2,water:0};
 const blue=validCatch({...fish,rarity:'blue',record:true}),plain=validCatch({...fish,rarity:'normal'});
 return blue.record&&blue.rarity==='blue'&&plain.rarity==='normal'&&blue.value>plain.value&&clean({...defaults(),pending:blue}).pending.record;
})()`);
check('legacy locked reel returns unlocked, stored catches and purchased gear survive', `(()=>{
 const old=defaults();old.gear.line=2;old.locked=true;old.pending={id:'legacy',species:'crucian',weight:1.7,water:0};
 const fresh=clean(old);return fresh.pending.rarity==='blue'&&!fresh.locked&&fresh.gear.line===2;
})()`);
check('small hooks bound starter weights and gear upgrades change actual drag', `(()=>{
 S=defaults();G.gentle=false;G.distance=16;
 for(let i=0;i<200;i++)if(rollFish().weight>.65)return false;
 S.gear.reel=1;S.hook=1;S.water=1;S.spot=1;S.bait='larva';S.time=420;
 return rig().dragMax===4&&hookCapacity()>2&&pool().some(row=>row.f.id==='perch'&&row.w>0)
})()`);
check('two kg bream can be landed with the starter reel after fatigue', `(()=>{
 setupFight('bottom',2);Object.assign(G,{fish:{id:'limit',species:'bream',weight:2,water:0,value:5},nextTurn:5,headingSeed:0,gentle:false,looseLine:0});
 G.target={x:.6,y:.6};S.drag=95;let landedAt=0;
 for(let i=0;i<4500&&G.state==='fight';i++){fightStep(.05);landedAt=i*.05;}
 return G.state==='result'&&landedAt>20;
})()`);
check('rod stroke holds distance until lowered and leaves line for the reel', `(()=>{
 setupFight('bottom',.35);G.hold=false;G.lift=true;
 const start=G.distance;
 for(let i=0;i<15;i++)fightStep(.03);
 if(G.distance>=start||G.reelSpeed!==0||G.raisedLine<=0)return false;
 const gained=G.raisedLine;G.lift=false;fightStep(.02);
 if(!(G.raisedLine>0&&G.raisedLine<gained))return false;
 for(let i=0;i<25&&G.raisedLine>0;i++)fightStep(.02);
 if(!(G.raisedLine===0&&G.looseLine>0&&G.looseLine<=gained))return false;
 G.hold=true;for(let i=0;i<30&&G.looseLine>0;i++)fightStep(.02);
 return G.looseLine===0&&G.raisedLine===0;
})()`);
check('repeated short pumps cannot accumulate lift beyond one rod stroke', `(()=>{
 setupFight('bottom',.3);G.hold=false;
 for(let j=0;j<5;j++){
  G.lift=true;for(let i=0;i<12;i++)fightStep(.025);
  G.lift=false;fightStep(.025);
  if(G.raisedLine>1.95)return false;
 }
 return G.state==='fight'&&G.raisedLine>0;
})()`);
check('exhaustion shortens the run', `(()=>{
 const runs=[1,.1].map(energy=>{setupFight('bottom',2);G.energy=energy;G.surge=0;fightStep(.02);return G.surgeTime;});
 return runs[1]<runs[0]*.5;
})()`);
check('three bay habitats match depth and range, on both banks', `(()=>{
 S=defaults();G.target={x:.31,y:.60};const left=spotContext(14);
 G.target.x=.8;const right=spotContext(14);G.target.x=.60;const mid=spotContext(18),far=spotContext(35);
 return left.hab===right.hab&&left.hab==='grass'&&mid.hab==='silt'&&far.hab==='hole'&&left.depth<mid.depth&&mid.depth<far.depth;
})()`);
check('bay habitat and bait change both its waiting time and its species mix', `(()=>{
 const random=Math.random;
 try{
  Math.random=()=>.5;S=defaults();S.hook=1;S.book.roach={count:3,best:.2};S.time=420;
  const sample=(x,power,bait)=>{
   G.target={x,y:.49};S.power=power;S.bait=bait;
   const {seconds,choices}=scheduleBite();
   const share=choices.find(row=>row.f.id==='bream').w/choices.reduce((sum,row)=>sum+row.w,0);
   return {seconds,share};
  };
  const grass=sample(.34,26,'worm'),deep=sample(.62,85,'worm'),larva=sample(.62,85,'larva');
  return grass.seconds<deep.seconds&&grass.share<.1&&deep.share>.7&&larva.seconds<deep.seconds&&larva.share>deep.share;
 }finally{Math.random=random;}
})()`);
check('the bay preview uses the same fish outlook saved with the cast', `(()=>{
 S=defaults();S.time=420;S.hook=1;S.power=85;G.target={x:.62,y:.49};
 G.practice=null;modalType='';started=true;idle();
 const preview=$('fit').textContent;
 if(!preview.includes('远岸深坎')||!preview.includes('常见 欧鳊'))return false;
 cast();
 const castPreview=$('fit').textContent;
 S.time=12*60;syncLandingHint();
 return castPreview===$('fit').textContent&&G.castNote.outlook.includes('欧鳊')&&G.biteChoices.some(row=>row.f.id==='bream');
})()`);
check('mixed rack preserves bite time, gear and location through reverse landing and reload', `(()=>{
 S=defaults();slot=0;parked.fill(null);modalType='';started=true;
 for(const [i,x,method] of [[0,.32,'bottom'],[1,.6,'bottom'],[2,.8,'float']]){
  idle();S.mode=method;S.hook=i;G.target={x,y:i===1?.44:.64};S.power=i===1?90:45;
  cast();update(.8);if(i<2)switchRod(i+1);
 }
 for(const [i,minute] of [[0,420],[1,424],[2,428]]){
  S.time=minute;if(i<2){parked[i].game.waitLeft=0;tickRack(2);}else{G.floatProbed=true;G.waitLeft=0;advanceFishSignal(2);}
 }
 for(const i of [2,1,0]){
  if(slot!==i)switchRod(i);
  if(G.state!=='bite')return false;strike();land();
  const n=clean(JSON.parse(JSON.stringify(S))).pending.note;
  if(n.rod!==i||n.minute!==420+i*4||n.hook!==i||n.hab!==['grass','hole','grass'][i])return false;
  settle('keep');
 }
 return clean(S).keep.length===3&&clean(S).keep.every(c=>catchNote(c).includes('号钩'));
})()`);
check('same fresh two kg bream yields different net travel on starter and upgraded reels', `(()=>{
 const speeds=[0,1].map(tier=>{
  setupFight('bottom',2);G.fish.species='bream';G.headingSeed=0;G.timer=0;G.steer=0;S.gear.reel=tier;S.drag=95;fightStep(.02,true);
  return G.reelSpeed-G.outSpeed;
 });
 return speeds[0]<0&&speeds[1]>0;
})()`);
check('base sells spare catch and fulfils the saved bream order exactly once', `(()=>{
 S=defaults();G.practice=null;G.state='idle';parked.fill(null);
 S.keep=[['a','crucian',.25],['b','bream',.50],['c','bream',1.2]].map(([id,species,weight])=>validCatch({id,species,weight,water:0,rarity:'normal'}));
 const total=S.keep.reduce((n,c)=>n+c.value,0),cash=S.money;
 menu('base');market('sell');if(S.keep.length!==1||S.keep[0].id!=='b')return false;
 market('deliver');S=clean(JSON.parse(localStorage.getItem(KEY)));market('deliver');
 return S.breamOrderDone&&S.keep.length===0&&S.money===cash+total+90;
})()`);
check('keepnet bulk sale preserves the cheapest eligible order fish and reports other sales', `(()=>{
 S=defaults();S.keep=[
  {id:'order',species:'bream',weight:.47,value:20,water:0},
  {id:'spare',species:'bream',weight:.67,value:35,water:0},
  {id:'roach',species:'roach',weight:.25,value:12,water:0}
 ];
 keeper();const before=$('content').innerHTML;
 if(!before.includes('出售其余 2 条 · ₽ 47')||!before.includes('已预留交货'))return false;
 const receipt=sellMarketFish();keeper();
 return receipt.includes('₽47')&&S.money===197&&S.keep.length===1&&S.keep[0].id==='order'
 &&!$('content').innerHTML.includes('data-sell-all')&&$('content').innerHTML.includes('去基地交货');
})()`);
check('older save can start order and leave base with a bottom rig for the dropoff', `(()=>{
 const old=defaults();delete old.breamOrderDone;old.money=410;S=clean(old);base();depart('bottom');
 return !S.breamOrderDone&&S.money===410&&S.spot===2&&S.hook===1&&S.mode==='bottom'&&!modalType&&spotContext().hab==='hole';
})()`);
check('float probes leave both tips unloaded; bottom probe rings twice then rests', `(()=>{
 const g={state:'nibble',distance:22};startBellMotion(g);
 const hits=[],original=rodBell;rodBell=(rod,strength)=>hits.push(strength);
 try{
  for(let i=0;i<78;i++){advanceBell(g,1/60);if(tipSignal(g,'float')!==0)return false;}
  if(hits.length!==2||tipSignal(g,'bottom')!==0)return false;
  g.state='bite';startBellMotion(g);for(let i=0;i<120;i++)advanceBell(g,1/60);
  return hits.length===6&&hits[2]>hits[0]&&g.distance>22&&tipSignal(g,'float')===0;
 }finally{rodBell=original;}
})()`);
check('hand-rod probe returns to waiting while a direct bite opens the strike window', `(()=>{
 const random=Math.random;
 try{
  S=defaults();S.mode='float';G.state='idle';G.target={x:.38,y:.60};cast();
  Math.random=()=>.1;G.state='wait';G.waitLeft=0;
  advanceFishSignal(.1);
  if(G.state!=='nibble'||floatPose(G,0).dip<=0)return false;
  advanceFishSignal(1);
  if(G.state!=='wait'||G.fish||G.waitLeft<=0)return false;
  advanceFishSignal(G.waitLeft+.01);
  if(G.state!=='bite'||G.timer!==floatWindow(G))return false;
  idle();cast();Math.random=()=>.8;G.state='wait';G.waitLeft=0;
  advanceFishSignal(.1);
  return G.state==='bite'&&G.timer===floatWindow(G)&&!G.floatProbed;
 }finally{Math.random=random;}
})()`);
check('black float submerges and a walking float carries the line sideways into the strike', `(()=>{
 const timer=floatWindow({})-1.3;
 const black=floatPose({state:'bite',timer},0);
 const walking=floatPose({state:'bite',timer,floatDrift:1},0);
 const lifted=floatPose({state:'bite',timer,floatStyle:floatStyle('bream')},0);
 if(!(black.dip>=18&&black.offset===0&&walking.dip<18&&walking.offset>0&&lifted.dip<0&&lifted.offset===0))return false;
 if(floatStyle('carp')!=='black'||floatStyle('roach')!=='drift')return false;
 setupFight('float',1);G.state='bite';G.gentle=false;G.timer=timer;G.floatDrift=1;
 strike();
 return G.state==='fight'&&Math.abs(G.side*W*.2-walking.offset)<1;
})()`);
check('first rest on starter reel still pays out under an energetic bream', `(()=>{
 setupFight('bottom',2);G.fish.species='bream';G.energy=.85;G.surgeTime=.01;G.surge=5;G.runPressure=1;G.headingSeed=0;G.lineOut=G.distance/(1+1.9/400);
 fightStep(.02);return G.surgeTime===0&&G.runPressure>.9&&G.outSpeed>G.reelSpeed;
})()`);
check('fresh fish generates equal thrust with hand and bottom rigs', `(()=>{
 const values=['float','bottom'].map(mode=>{
  setupFight(mode,2);G.fish.species='bream';G.headingSeed=0;G.hold=false;
  fightStep(.02,true);return G.swimForce;
 });
 return values[0]>0&&Math.abs(values[0]-values[1])<1e-8;
})()`);
check('a sideways swim moves the entry point and loads the line less than an outward swim', `(()=>{
 const samples=[-Math.PI/2,0,Math.PI/2].map(heading=>{
  setupFight('bottom',2);G.fish.species='bream';G.hold=false;G.swimHeading=heading;
  fightStep(.05,true,heading);
  return {thrust:G.swimForce,load:G.load,side:G.side};
 });
 const [left,out,right]=samples;
 return left.thrust===out.thrust&&out.thrust===right.thrust&&out.load>left.load+.5
  &&left.side<0&&right.side>0&&Math.abs(left.side+right.side)<1e-9;
})()`);
check('changing sides or dropping the tip eases into a new pose at different frame rates', `(()=>{
 for(const hz of [30,60,120]){
  setupFight('bottom',1);G.hold=false;G.steer=1;G.lift=true;
  for(let i=0;i<hz/2;i++)fightStep(1/hz);
  if(G.steerPose<.98||G.liftPose<.98)return false;
  G.steer=-1;G.lift=false;fightStep(1/hz);
  if(!(G.steerPose>0&&G.liftPose>0&&G.steerPose<1&&G.liftPose<1))return false;
  for(let i=0;i<hz/2;i++)fightStep(1/hz);
  if(G.steerPose>-.98||G.liftPose>.02)return false;
 }
 return true;
})()`);
check('hand-rod footwork and a loose line do not carry the old lift into retension', `(()=>{
 setupFight('float',4.5);G.castLength=5.2;G.distance=4.2;G.looseLine=.8;G.liftTime=1;G.swimHeading=Math.PI/2;
 G.hold=false;G.walkTarget=.8;
 fightStep(.05,false,Math.PI/2);
 if(!(G.looseLine>.8&&G.position>0&&G.liftTime===0&&G.lineOut===5.2))return false;
 G.walkTarget=G.position;G.hold=true;
 G.looseLine=.04;fightStep(.05,false,Math.PI/2);
 return G.looseLine===0&&G.reelSpeed<1.5&&G.liftTime===0&&G.lineOut===5.2&&G.outSpeed===0;
})()`);
check('a fixed line goes slack on an inward swim and tightens when the fish swims back out', `(()=>{
 setupFight('float',1);G.hold=false;G.swimHeading=2.08;
 const before=G.distance;for(let i=0;i<8;i++)fightStep(.05,false,2.08);
 if(!(G.distance<before&&G.looseLine>.1&&G.lineOut===G.castLength&&G.outSpeed===0))return false;
 for(let i=0;i<40;i++)fightStep(.05,false,0);
 return G.looseLine===0&&G.load>0&&G.lineOut===G.castLength&&G.outSpeed===0;
})()`);
check('a new hand-rod angler sees matching advice and a next step on the first catch', `(()=>{
 S=defaults();G.practice=null;G.fish=null;start();
 if(S.mode!=='float'||!$('log').innerHTML.includes('漂尖轻颤'))return false;
 S.book.crucian={count:1,best:.24};
 S.pending={species:'crucian',weight:.24,value:8,water:0};
 showResult();
 return $('content').innerHTML.includes('带回基地出售并查看鱼市收购单');
})()`);
check('shop previews the equipped and next gear stats and the rack uses the cast habitat name', `(()=>{
 setupFight('bottom',1);G.state='idle';S.water=0;S.spot=0;shop();
 const shown=$('content').innerHTML;
 if(!shown.includes('最大泄力 2 → 4 kgf')||!shown.includes('轮机构承载 3.5 → 4.73 kgf')||S.gear.reel!==0)return false;
 closeModal();G.state='wait';G.castNote={hab:'silt',depth:2.2,spot:0};rigHUD();rackLabels();
 return $('telemetry').textContent.includes('开阔泥底')&&$('slot'+slot).textContent.includes('开阔泥底');
})()`);
if(process.argv.includes('--fish-trace')){
 const rows=run(`(()=>{
  const rows=[];
  for(const [tier,weight] of [[0,2],[1,2],[0,1]]){
   setupFight('bottom',weight);G.fish.species='bream';G.target={x:.6,y:.6};
   G.distance=G.lineOut=G.castLength=14;G.timer=0;G.steer=0;G.turnSign=1;
   G.gentle=true;G.practice=null;S.gear.reel=tier;S.drag=95;G.surge=100;
   for(let i=0;i<=600&&G.state==='fight';i++){
    const t=i/60;
    const heading=t<3?0:t<6?Math.PI/2:t<6.85?2.08:0;
    G.surgeTime=t<3?1:0;
    fightStep(1/60,i===0,heading);
    if(i%6===0)rows.push([tier,t,G.swimForce,G.load,G.distance,G.energy,weight,G.swimHeading,G.swimAlong,G.side*2.8,G.reelSpeed,G.outSpeed,G.outSpeed-G.reelSpeed,G.looseLine]);
   }
  }
  return rows;
 })()`);
 console.log('TRACE '+JSON.stringify(rows));
}
console.log(count+' checks passed.');

if(process.argv.includes('--pace'))for(const rods of [2,3]){
const result=run(`(()=>{
 let seed=79181;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 slot=0;parked.fill(null);modalType='';started=true;S=defaults();S.time=420;G.target={x:.35,y:.6};idle();
 let caught=0,handling=0;const seconds=7200,dt=.1;
 for(let i=0;i<seconds/dt;i++){
   S.time=420;S.baitStock.worm=999;
   if(handling>0){handling-=dt;continue;}
   if(G.state==='result'){caught++;settle('sell');handling=2;continue;}
   if(G.state==='idle'){S.mode='bottom';cast();}
   if(G.state==='bite')strike();
   if(G.state==='fight')G.hold=true;
   tickRack(dt);update(dt);
   if(G.state==='wait'||G.state==='nibble'){
    let next=parked.findIndex((e,j)=>j<${rods}&&j!==slot&&e?.game.state==='bite');
    if(next<0)next=Array.from({length:${rods}},(_,j)=>j).find(j=>j!==slot&&(!parked[j]||parked[j].game.state==='idle'));
    if(next>=0)switchRod(next);
   }
 }
 return {caught,secondsPerFish:seconds/caught};
})()`);console.log('pace',rods,result);}

if(process.argv.includes('--bay'))for(const [hab,x,power,hook,bait] of [
 ['grass',.34,26,0,'worm'],['grass',.34,26,1,'worm'],['grass',.34,26,0,'bread'],
 ['silt',.58,36,0,'worm'],['silt',.58,36,1,'worm'],
 ['hole',.62,85,0,'worm'],['hole',.62,85,1,'worm'],['hole',.62,85,1,'larva']
]){
 const result=run(`(()=>{
  let seed=14239;Math.random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  S=defaults();S.book.roach={count:3,best:.2};S.hook=${hook};S.power=${power};S.bait='${bait}';S.baitStock[S.bait]=999;
  slot=0;parked.fill(null);G.practice=null;G.target={x:${x},y:.49};modalType='';started=true;idle();
  let caught=0,bream=0,weight=0,wait=0,bites=0,castAt=0,handling=0;
  for(let i=0;i<72000;i++){
   if(handling>0){handling--;continue;}
   S.time=420;
   if(G.state==='result'){const c=S.pending;caught++;bream+=Number(c.species==='bream');weight+=c.weight;settle('sell');handling=20;continue;}
   if(G.state==='idle'){cast();castAt=i;}
   if(G.state==='bite'){bites++;wait+=(i-castAt)*.1;strike();}
   if(G.state==='fight')G.hold=true;
   update(.1);
  }
  return {hab:spotContext(castDistance()).hab,biteSeconds:+(wait/bites).toFixed(1),per10min:+(caught/12).toFixed(1),breamPct:Math.round(100*bream/caught),meanKg:+(weight/caught).toFixed(3)};
 })()`);assert.equal(result.hab,hab);console.log('bay',hab,[16,10][hook],bait,JSON.stringify(result));
}
