// Authoring source, embedded in stillwater.html. No runtime fetch required.
const HABNAMES={grass:'水草边缘',silt:'软泥浅湾',hole:'深槽',wood:'沉木',rock:'岩底',current:'流水'};
function castDistance(){
 const power=S.power/100;
 if(S.mode==='float'){
  const length=rodDimensions.float.length;
  return +(power<=.5?2*power*length:length+(2*power-1)*(length-1)).toFixed(1);
 }
 const near=clamp((.72-G.target.y)/.29,0,1);
 return +(8+(S.mode==='spin'?32:48)*power*(.35+.65*near)).toFixed(1);
}
function spotContext(distance=castDistance()){
 const x=G.target.x,base=WATERS[S.water].depth[S.spot],reach=S.mode==='float'?distance/18:distance/40;
 if(S.water===0&&S.spot===0){
  const reeds=distance<25&&(x<.43||x>.76);
  const drop=clamp((distance-22)/10,0,1)*clamp(1-Math.abs(x-.61)/.24,0,1);
  const depth=.65+.052*distance+2.8*drop-(reeds?.24:0);
  return {depth,hab:reeds?'grass':drop>.35?'hole':'silt',distance};
 }
 const pit=Math.exp(-((x-.63)**2)/.009)*Math.min(1,reach)*2.5;
 const depth=clamp(.55+base*(.2+reach*.85)+pit,.6,13);
 const hab=S.spot===0?(x<.46?'grass':S.water===2?'current':'silt'):S.spot===1?(x<.55?'wood':'rock'):(x<.4?'rock':'hole');
 return {depth,hab,distance};
}
function fishWeight(f,c=spotContext()){
 const hour=S.time%1440/60,active=(hour>=f.hours[0]&&hour<f.hours[1])||(hour>=f.hours[2]&&hour<f.hours[3]);
 const habitat=f.hab.includes(c.hab)?1:.18,depthFit=c.depth>=f.depth[0]&&c.depth<=f.depth[1]?1:.08;
 const z=S.mode==='bottom'?c.depth:S.mode==='float'?Math.min(S.depth,c.depth):clamp(c.depth*.6+(3-S.speed)*.5-(G.hold?.3:-.5),.3,c.depth);
 const layer=Math.exp(-Math.abs(z/c.depth-f.layer)*3);
 return (f.max>4?.48:1)*habitat*depthFit*(active?1:.14)*layer;
}
const bayBaitFit={
 crucian:{bread:1.5,corn:1.15},roach:{bread:1.65,larva:1.2},
 bream:{larva:1.35,corn:1.05},carp:{corn:2,bread:1.3,worm:.75},
 perch:{larva:1.8},tench:{corn:1.3}
};
const bayDensity={grass:.74,silt:.72,hole:.76};
function bayFishing(){return S.water===0&&S.spot===0&&S.mode!=='spin';}
function pool(c=spotContext(G.state==='idle'?castDistance():G.distance)){
 const bay=bayFishing(),cap=hookCapacity();
 return compatible().filter(f=>f.min<cap).map(f=>{
  let w=fishWeight(f,c);
  if(bay){
   const hookFit=S.hook===0?1:S.hook===1&&f.max<1?.55:S.hook===2&&f.max<3?.23:1;
   w*=hookFit*(bayBaitFit[f.id]?.[S.bait]??1);
  }
  return {f,w};
 });
}
function biteRate(){return S.mode==='float'?.078:.018;}
function caughtSoFar(){return Object.values(S.book).reduce((sum,row)=>sum+row.count,0);}
function bayOutlook(context){
 const choices=pool(context),total=choices.reduce((sum,row)=>sum+row.w,0);
 const activity=clamp(.57+total*.55,.57,1.8)*bayDensity[context.hab];
 const lead=choices.reduce((best,row)=>!best||row.w>best.w?row:best,null);
 const note=!lead?'当前钩饵无目标鱼':(activity>=1.15?'鱼口较密':activity>=.8?'鱼口一般':'鱼口较稀')+
  ' · '+(lead.w/total>=.55?'常见 '+lead.f.name:'鱼种较杂');
 return {choices,activity,note};
}
function landingHint(context){
 const where=habitatName(context.hab,S.water,context.spot??S.spot)+' · '+context.depth.toFixed(1)+' m';
 return where+' · '+(bayFishing()?bayOutlook(context).note:compatible().length?'当前钩饵可吸引 '+compatible().length+' 种鱼':'当前钩饵无目标鱼');
}
function syncLandingHint(){
 const info=G.state!=='idle'&&G.castNote;
 $('fit').textContent=info?'本竿 · '+habitatName(info.hab,S.water,info.spot)+' · '+info.depth.toFixed(1)+' m'+(info.outlook?' · '+info.outlook:''):'预计落点 · '+landingHint(spotContext());
 $('fit').dataset.hour=String(Math.floor(S.time/60));
}
function scheduleBite(){
 const gentle=caughtSoFar()<3;
 const outlook=bayFishing()?bayOutlook(spotContext()):null;
 const choices=outlook?.choices??null;
 const rate=biteRate()*(outlook?.activity??1);
 const seconds=gentle?3+Math.random()*3:Math.min(choices?125:85,3-Math.log(Math.max(.0001,1-Math.random()))/rate);
 return {gentle,seconds,choices,note:outlook?.note??''};
}
function rollFish(choices=pool()){
 const cap=hookCapacity();
 if(!choices.length)return null;
 const targetPerch=S.water===1 && S.spot===1 && S.bait==='larva' && S.hook>0;
 const weightFor=row=>targetPerch&&row.f.id==='perch'?row.w*15:row.w;
 let ticket=Math.random()*choices.reduce((total,row)=>total+weightFor(row),0);
 const f=(choices.find(row=>(ticket-=weightFor(row))<=0)||choices.at(-1)).f;
 const roll=Math.random();
 const rarity=G.gentle?'normal':roll<.035?'blue':roll<.19?'star':'normal';
 const deepBream=f.id==='bream' && S.water===0 && S.spot===0 && spotContext(G.distance).hab==='hole';
 const size=G.gentle?.08:Math.random()**(deepBream?1.05:1.8);
 const weight=+(f.min+(Math.min(f.max,cap)-f.min)*(targetPerch && f.id==='perch' && !G.gentle ? .45+.55*size : size)).toFixed(3);
 return {id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),species:f.id,weight,rarity,value:fishValue(f,weight,rarity),water:S.water};
}
function hookCapacity(){return [.65,2.4,8][S.hook||0];}
function rig(gear=S.gear){
 const reel=GEAR.reel[gear.reel][2];
 return {rod:7*GEAR.rod[gear.rod][2],line:GEAR.line[gear.line][2],mechanism:3.5*reel,dragMax:[2,4,7][gear.reel],speed:(S.mode==='bottom'?6.5:5)*reel,torque:3.6*reel,length:rodDimensions[S.mode].length};
}
function syncRig(){const r=rig();$('lock').textContent=S.locked?'解锁泄力':'锁轮';$('quickLock').textContent=S.locked?'解锁 · L':'锁轮 · L';$('quickLock').hidden=S.mode==='float';$('quickLock').setAttribute('aria-pressed',String(S.locked));$('drag').disabled=!!S.locked;$('dragPanel').hidden=S.mode==='float';$('power').value=S.power;$('power').disabled=G.state!=='idle';$('powerLabel').textContent=S.power+'% · '+castDistance()+' m';$('drag').value=S.drag;$('dragLabel').textContent=(r.dragMax*S.drag/100).toFixed(2)+' kgf';}
function reelMotion(g,locked){
 const wind=g.reelSpeed||0,slip=g.outSpeed||0,net=slip-wind;
 const travel=net>.025?'净出线':net<-.025?'净回线':'线长持平';
 if(locked)return '已锁轮 · '+(g.hold&&wind<=.025?'摇不动':travel);
 return slip>.025?'泄力滑出 · '+travel:travel;
}
function weakestPart(r,hand){
 const limit=Math.min(r.rod,r.line,hand?Infinity:r.mechanism);
 return {limit,name:limit===r.line?'鱼线':limit===r.rod?'鱼竿':'轮机构'};
}
// Water coordinates are lateral position (metres) and distance from the bank.
function lineContact(){
 const obstacle=bankObstacle();
 if(!obstacle||G.distance<=obstacle.z)return null;
 const rodX=(G.steerPose||0)*1.7;
 const fishX=(G.target.x-.5)*14+(G.side||0)*2.8;
 const lineX=rodX+(fishX-rodX)*obstacle.z/Math.max(.1,G.distance);
 return Math.abs(lineX-obstacle.x)<obstacle.radius?{avoid:lineX>=obstacle.x?1:-1}:null;
}
function bankObstacle(){
 if(S.spot===0)return {x:-2.9,z:2.6,radius:.52};
 if(S.spot===1)return {x:-.95,z:4.4,radius:.42};
 return null;
}
// Swim along the line and across it in local, cast-relative coordinates.
function fishHeading(dt,run,command){
 const side=G.side||0;
 if(G.nextTurn!==undefined&&G.timer>=G.nextTurn&&!run&&G.looseLine<=.02){
  G.inwardTime=.86;
  G.nextTurn=G.timer+4+fightRandom()*4;
 }
 const inward=G.inwardTime>0;
 const turn=G.turnSign||1;
 const sweep=.24+.42*(.5+.5*Math.sin(G.timer*.95+(G.headingSeed||0)));
 const target=command??(run?turn*.16:inward?turn*2.08:turn*sweep);
 const heading=G.swimHeading??0;
 G.swimHeading=heading+clamp(target-heading,-dt*7,dt*7);
 if(inward){
  G.inwardTime=Math.max(0,G.inwardTime-dt);
  if(!G.inwardTime)G.turnSign=-turn;
 }else if(!run&&side*turn>.72){
  G.turnSign=-turn;
 }
 const steering=G.steerPose||0;
 const bearing=Math.atan2(side*2.8-steering*1.7,Math.max(.7,G.distance));
 const lateralSpeed=Math.min(2.1,.35+.42*G.swimForce);
 const lateralDrive=Math.sin(G.swimHeading)*lateralSpeed;
 // A shallow pull toward the rod keeps steering effective during a run.
 const sidewaysPull=Math.sin(bearing)*Math.min(2,(G.load||0)*.55);
 G.side=clamp(side+(lateralDrive-sidewaysPull)*dt/2.8,-1,1);
 return G.swimForce*Math.cos(G.swimHeading-bearing);
}
// Overdamped line-axis motion. Only a taut line can pull the fish back.
function reelFightStep(dt,instant,r,along,run){
 const limit=S.locked?Infinity:r.dragMax*S.drag/100;
 const force=Math.max(0,along);
 const demand=along*(G.lift?1.07:.89);
 const mobility=.45+.4*G.runPressure+8/(1+G.swimForce**3);
 // EA in kgf for compatibility with the equipment HUD (400 kgf ~ 3923 N).
 const ea=400;
 let previous=G.lineOut||G.distance;
 if(instant)previous=G.distance/(1+Math.min(Math.max(0,demand),limit)/ea);
 const oldLift=G.raisedLine||0;
 G.liftTime=G.lift?(G.liftTime||0)+dt:0;
 const stroke=G.lift?Math.min(dt,Math.max(0,.65-G.liftTime+dt)):0;
 G.raisedLine=G.lift?Math.min(1.95,oldLift+stroke*3/(1+force/r.rod)*(run?.15:1)):Math.max(0,oldLift-4.5*dt);
 const resistance=force/r.torque;
 let wind=G.hold?r.speed/(1+resistance**2*3.5):0;
 const free=Math.max(.15,G.distance+dt*Math.max(-1.9,mobility*demand));
 const path=free+G.raisedLine;
 if(wind>0){
  const ceiling=S.locked?r.torque*.82:limit;
  const lengthAtCeiling=(path-dt*mobility*ceiling)/(1+ceiling/ea);
  if(S.locked){
   // Cranking slows as the load approaches the stall point. Passive fish
   // and rod motion can still push the tackle above it.
   const headroom=Math.max(0,(previous-lengthAtCeiling)/dt);
   wind*=(headroom/(wind+headroom))**2;
  }else{
   // Ease the handle as drag slip takes back more of the requested retrieve.
   const predictedSlip=Math.max(0,(lengthAtCeiling-previous)/dt+wind);
   wind*=1-.58*clamp(predictedSlip/(wind+.3),0,1);
  }
 }
 const trial=Math.max(.2,previous-wind*dt);
 // Solve T = EA * max(0,(free + lift - mobility*dt*T)/trial - 1).
 const tension=Math.min(limit,Math.max(0,(path-trial)/(trial/ea+dt*mobility)));
 G.distance=Math.max(.15,free-dt*mobility*tension);
 const actual=G.distance+G.raisedLine;
 G.lineOut=Math.max(trial,actual/(1+limit/ea));
 G.outSpeed=(G.lineOut-trial)/dt;
 G.reelSpeed=(previous-trial)/dt;
 G.looseLine=Math.max(0,G.lineOut-actual);
 G.load=ea*Math.max(0,actual/G.lineOut-1);
 G.looseAge=G.looseLine>.02?(G.looseAge||0)+dt:0;
}
function fightStep(dt,instant=false,headingCommand){
 const r=rig(),hand=S.mode==='float',f=FISH.find(f=>f.id===G.fish.species);
 if(G.onRack){G.hold=false;G.lift=false;G.steer=0;}
 G.timer+=dt;
 G.surge-=dt;
 if(G.surge<=0){
  G.surgeTime=.40+.85*G.energy;
  G.surge=4.5+fightRandom()*5+4*(1-G.energy);
  if(G.distance<14)waterSound(G.distance<6?'splash':'swish');
 }
 G.surgeTime=Math.max(0,G.surgeTime-dt);
 const run=G.surgeTime>0;
 const lift=hand?G.hold:G.lift;
 const poseBlend=1-Math.exp(-dt*12);
 G.steerPose=(G.steerPose||0)+((G.steer||0)-(G.steerPose||0))*poseBlend;
 G.liftPose=(G.liftPose||0)+((lift?1:0)-(G.liftPose||0))*poseBlend;
 // A loaded bottom rig keeps paying out as the fish settles after a run.
 const impulse=run?1:0;
 G.runPressure=impulse+((G.runPressure||0)-impulse)*Math.exp(-dt*(run?8:1.4));
 // Sustained thrust and the short burst reserve belong to the fish.
 const reserve=G.burstReserve??1;
 const effort=G.runPressure*reserve;
 const phase=G.headingSeed||0;
 const cruise=1+.055*Math.sin(G.timer*3.7+phase)+.025*Math.sin(G.timer*2.03-phase*.6);
 G.swimForce=G.fish.weight*2*(f.force/.8)*(.12+.88*G.energy)*cruise*(1+.32*effort);
 const along=fishHeading(dt,run,headingCommand);
 const force=Math.max(0,along);
 G.burstReserve=clamp(reserve+dt*(run?-.22:.11*(1-reserve)),0,1);
 // Work against transmitted load costs stamina; gear only enters through actual load.
 const exertion=clamp((G.load||0)/Math.max(.1,G.swimForce),0,1);
 G.energy=Math.max(.06,G.energy-dt*(.009+.018*exertion+.018*effort));
 // Shore position is bounded. Moving forward gives the fixed-line rig extra reach.
 const oldPosition=G.position||0;
 const desiredPosition=hand?(G.walkTarget||0):0;
 G.position=oldPosition+clamp(desiredPosition-oldPosition,-dt*1.5,dt*1.5);
 const step=G.position-oldPosition;
 G.swimAlong=along;
 G.fishForce=force;

 if(!hand){
  reelFightStep(dt,instant,r,along,run);
  G.flexLoad=instant?G.load:G.load+((G.flexLoad??G.load)-G.load)*Math.exp(-dt*8);
 }else{
  const previousSlack=G.looseLine||0;
  const slack=previousSlack>.001?Math.max(0,previousSlack+step*(step>0?.6:1)):0;
  // First use the slack. Even a large fish only takes it up at swimming speed.
  const change=clamp(clamp(along,-1.9,2.5)*dt,-G.distance,slack);
  G.distance+=change;
  G.looseLine=slack-change;
  if(G.looseLine>.001){
   G.load=(G.load||0)*Math.exp(-dt*22);G.tension=G.load/Math.min(r.rod,r.line);
   G.over=0;G.outSpeed=0;G.liftTime=0;
   const recovered=lift?Math.min(G.looseLine,1.5*dt):0;
   G.reelSpeed=recovered/dt;G.looseLine-=recovered;
   G.looseAge=(G.looseAge||0)+dt;G.lineOut=G.castLength;
   if(G.looseLine>.001&&G.looseAge>4&&!G.gentle)return idle('余线持续未收，鱼吐钩了。');
  }else{
   G.looseAge=0;
   const liftDemand=lift?G.fish.weight*(.12+.88*G.energy):0;
   const demand=(force+liftDemand)*(1-.33*G.position/1.6)*(lift?1.08:.54);
   const flex=G.fish.weight>2?.54+.46*Math.min(1,G.liftTime||0):1;
   const target=demand*flex;
   G.load=instant?target:(G.load||0)+(target-(G.load||0))*(1-Math.exp(-dt*(G.fish.weight>2?2.7:22)));
   G.outSpeed=0;G.liftTime=lift?(G.liftTime||0)+dt:0;
   const efficiency=1/(1+(force/(r.rod*.92))**2*3.5);
   G.reelSpeed=G.hold?2.65*efficiency:0;
   // A fixed line does not pay out. During a burst the rod can yield a
   // short stroke, which the angler recovers by bringing the fish back in.
   const give=G.handGive||0,giveLimit=.85;
   const giveSpeed=Math.min(2.2,force*.25,(giveLimit-give)/.18)*G.runPressure*(lift?.64:1);
   const travel=(giveSpeed-G.reelSpeed)*dt+(lift?Math.min(0,step)*efficiency:0);
   G.handGive=clamp(give+travel,0,giveLimit);
   const forward=!lift&&force>0?Math.max(0,step)*.6*G.runPressure:0;
   G.distance=Math.max(0,G.distance+travel+forward);
   G.lineOut=G.castLength;
  }
  G.distance=Math.min(G.distance,(G.castLength||6)+G.position+(G.handGive||0));
 }
 G.fishDepth=Math.max(.1,Math.min(spotContext(G.distance).depth*.50,G.distance*.081)*(run?.48:1));
 G.wakeClock=(G.wakeClock||0)+dt;
 if(G.wakeClock>.2&&G.fishDepth<.65){
  G.wakeClock=0;G.wake=G.wake||[];
  G.wake.push({x:G.target.x+(G.side||0)*.2,z:G.distance,at:G.timer});
 }
 if(G.wake)G.wake=G.wake.filter(point=>G.timer-point.at<2);
 const contact=lineContact();
 G.rub=contact?Math.min(4,(G.rub||0)+dt):Math.max(0,(G.rub||0)-dt*2);
 G.avoid=contact?.avoid||0;
 if(!G.gentle&&G.rub>3.5)return idle('钓线在障碍物上持续摩擦，鱼逃脱了。');
 const {limit,name}=weakestPart(r,hand);
 G.tension=G.load/limit;
 const lineFail=G.load>r.line,rodFail=G.load>r.rod,mechFail=!hand&&G.load>r.mechanism;
 G.over=lineFail||rodFail||mechFail?(G.over||0)+dt:0;
 G.slack=(hand?G.load<.025:G.looseLine>.2&&!run)?(G.slack||0)+dt:0;
 if(G.over>(hand?.52:.23)){
  return idle(name==='鱼线'?'鱼线超载断裂。':name==='鱼竿'?'竿体承载超限，钓竿受损。':'卷线器机构超载受损。');
 }
 if(!G.gentle&&G.slack>6)return idle('鱼线持续失去张力，鱼脱钩了。');
 if(!hand&&G.distance>120)return idle('线杯被拉空，鱼逃走了。');
 if(!G.onRack&&G.distance<=(hand?1.1:1.8))land();

}
function rigHUD(){const c=G.state!=='idle'&&G.castNote?G.castNote:spotContext(),fighting=G.state==='fight';
 const style=S.mode==='spin'?(G.lift?'抽停':G.hold?'匀速收饵':'停顿下沉'):'';
 const equipment=rig(),hand=S.mode==='float';
 const net=(G.outSpeed||0)-(G.reelSpeed||0);
 const movement=Math.abs(net)<.025?'线长持平':(net>0?'净出线 ':'净回线 ')+Math.abs(net).toFixed(1)+' m/s';
 const lineState=hand?'固定线':movement+' · '+(S.locked?'锁轮':'泄力 '+(equipment.dragMax*S.drag/100).toFixed(2)+' kgf');
 $('telemetry').textContent=fighting?'鱼力 '+(G.fishForce||0).toFixed(2)+' kgf · 实载 '+(G.load||0).toFixed(2)+' kgf\n'+lineState:habitatName(c.hab,S.water,c.spot??S.spot)+' · 水深 '+c.depth.toFixed(1)+' m · 投距 '+(G.state==='idle'?castDistance():G.castLength)+' m'+(style?' · '+style:'');
 $('telemetry').textContent+='\n竿 '+rig().rod+' kgf · 线 '+rig().line+' kgf'+(S.mode==='float'?'':' · 轮机构 '+(+rig().mechanism.toFixed(2))+' kgf · 最大泄力 '+rig().dragMax+' kgf');
 if(fighting){
  const percent=limit=>Math.round(100*G.load/limit)+'%';
  $('telemetry').textContent+='\n当前负载　竿 '+percent(equipment.rod)+'　线 '+percent(equipment.line)+(S.mode==='float'?'':'　轮 '+percent(equipment.mechanism));
  if(S.mode!=='float')$('telemetry').textContent+='\n摇回 '+G.reelSpeed.toFixed(1)+' / 滑出 '+G.outSpeed.toFixed(1)+' m/s';
 }
 if(fighting&&S.mode==='float')$('telemetry').textContent+='\n向水边前移 '+(G.position||0).toFixed(1)+' / 1.6 m';
 if(fighting&&G.looseLine>.001)$('telemetry').textContent+=' · 余线 '+G.looseLine.toFixed(2)+' m';
 if(G.state==='fight'&&G.rub>.1)$('telemetry').textContent+=' · 磨线！点击水面'+(G.avoid<0?'左':'右')+'侧压竿';
 $('telemetry').style.whiteSpace='pre-line';
}
function prizeSound(g,record=false){const notes=g==='blue'?[523,659,784,1047,1319,1568]:g==='star'?[523,659,784,1047]:record?[523,698,880]:[580,740];notes.forEach((n,i)=>setTimeout(()=>sound(n,.32),i*150));}
function toggleReelLock(){
 if(!started||modalType||G.onRack||S.mode==='float')return;
 S.locked=!S.locked;syncRig();renderHUD();
}
$('lock').onclick=$('quickLock').onclick=toggleReelLock;
document.addEventListener('keydown',e=>{
 if(e.code!=='KeyL'||e.repeat||e.altKey||e.ctrlKey||e.metaKey||['INPUT','SELECT','TEXTAREA'].includes(document.activeElement?.tagName))return;
 toggleReelLock();
});
$('drag').oninput=e=>{S.drag=+e.target.value;syncRig();};$('power').oninput=e=>{S.power=+e.target.value;sync();};
$('lift').addEventListener('pointerdown',e=>{e.preventDefault();$('lift').setPointerCapture(e.pointerId);if(['fight','retrieve'].includes(G.state))G.lift=true;});
canvas.addEventListener('wheel',e=>{if(S.mode==='float'||modalType)return;e.preventDefault();S.drag=clamp(S.drag+(e.deltaY<0?3:-3),5,100);syncRig();},{passive:false});
document.addEventListener('keydown',e=>{if(e.key==='Shift'&&!modalType)G.lift=true;});document.addEventListener('keyup',e=>{if(e.key==='Shift')G.lift=false;});
