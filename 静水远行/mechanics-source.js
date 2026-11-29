// Authoring source, embedded in stillwater.html. No runtime fetch required.
const HABNAMES={grass:'水草边缘',silt:'软泥浅湾',hole:'深槽',wood:'沉木',rock:'岩底',current:'流水'};
function castDistance(){const near=clamp((.72-G.target.y)/.29,0,1),p=S.power/100;if(S.mode==='float')return +(2.5+(2+S.gear.rod)*p+near*1.5).toFixed(1);return +(8+(S.mode==='spin'?32:48)*p*(.35+.65*near)).toFixed(1);}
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
function pool(){const c=spotContext(G.state==='idle'?castDistance():G.distance);return compatible().map(f=>({f,w:fishWeight(f,c)}));}
function biteRate(){return S.mode==='float'?.078:.018;}
function caughtSoFar(){return Object.values(S.book).reduce((sum,row)=>sum+row.count,0);}
function scheduleBite(){
 const gentle=caughtSoFar()<3;
 const seconds=gentle?3+Math.random()*3:Math.min(85,3-Math.log(Math.max(.0001,1-Math.random()))/biteRate());
 return {gentle,seconds};
}
function rollFish(){
 const available=compatible();
 if(!available.length)return null;
 const cap=hookCapacity();
 const choices=pool().filter(({f})=>f.min<cap);
 if(!choices.length)return null;
 const targetPerch=S.water===1 && S.spot===1 && S.bait==='larva' && S.hook>0;
 for(const row of choices)if(targetPerch && row.f.id==='perch')row.w*=15;
 let ticket=Math.random()*choices.reduce((total,row)=>total+row.w,0);
 const f=(choices.find(row=>(ticket-=row.w)<=0)||choices.at(-1)).f;
 const roll=Math.random();
 const rarity=G.gentle?'normal':roll<.035?'blue':roll<.19?'star':'normal';
 const deepBream=f.id==='bream' && S.water===0 && S.spot===0 && spotContext(G.distance).hab==='hole';
 const size=G.gentle?.08:Math.random()**(deepBream?1.05:1.8);
 const weight=+(f.min+(Math.min(f.max,cap)-f.min)*(targetPerch && f.id==='perch' && !G.gentle ? .45+.55*size : size)).toFixed(3);
 return {id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),species:f.id,weight,rarity,value:fishValue(f,weight,rarity),water:S.water};
}
function hookCapacity(){return [.65,2.4,8][S.hook||0];}
function rig(){
 const reel=GEAR.reel[S.gear.reel][2];
 return {rod:7*GEAR.rod[S.gear.rod][2],line:GEAR.line[S.gear.line][2],mechanism:3.5*reel,dragMax:[2,4,7][S.gear.reel],speed:(S.mode==='bottom'?6.5:5)*reel,torque:3.6*reel,length:rodDimensions[S.mode].length};
}
function syncRig(){const r=rig();$('lock').textContent=S.locked?'解锁泄力':'锁轮';$('drag').disabled=!!S.locked;$('dragPanel').hidden=S.mode==='float';$('power').value=S.power;$('power').disabled=G.state!=='idle';$('powerLabel').textContent=S.power+'% · '+castDistance()+' m';$('drag').value=S.drag;$('dragLabel').textContent=(r.dragMax*S.drag/100).toFixed(2)+' kgf';}
// Water coordinates are lateral position (metres) and distance from the bank.
function lineContact(){
 const obstacle=bankObstacle();
 if(!obstacle||G.distance<=obstacle.z)return null;
 const rodX=(G.steer||0)*1.7;
 const fishX=(G.target.x-.5)*14+(G.side||0)*2.8;
 const lineX=rodX+(fishX-rodX)*obstacle.z/Math.max(.1,G.distance);
 return Math.abs(lineX-obstacle.x)<obstacle.radius?{avoid:lineX>=obstacle.x?1:-1}:null;
}
function bankObstacle(){
 if(S.spot===0)return {x:-2.9,z:2.6,radius:.52};
 if(S.spot===1)return {x:-.95,z:4.4,radius:.42};
 return null;
}
// Radial fish motion is overdamped: swim force drives it outward, line tension pulls it in.
function reelFightStep(dt,instant,r,force,run){
 const limit=S.locked?Infinity:r.dragMax*S.drag/100;
 const demand=force*(G.lift?1.07:.89);
 const mobility=.45+.4*G.runPressure+8/(1+force**3);
 // EA in kgf for compatibility with the equipment HUD (400 kgf ~ 3923 N).
 const ea=400;
 let previous=G.lineOut||G.distance;
 if(instant)previous=G.distance/(1+Math.min(demand,limit)/ea);
 const oldLift=G.raisedLine||0;
 G.liftTime=G.lift?(G.liftTime||0)+dt:0;
 const stroke=G.lift?Math.min(dt,Math.max(0,.65-G.liftTime+dt)):0;
 G.raisedLine=G.lift?oldLift+stroke*3/(1+force/r.rod)*(run?.15:1):0;
 const resistance=force/r.torque;
 G.reelSpeed=G.hold?r.speed/(1+resistance**2*3.5):0;
 const trial=Math.max(.2,previous-G.reelSpeed*dt);
 // Short inward swim after a head turn; the fish keeps swimming even with slack.
 const inward=Math.min(dt,G.inwardTime||0);
 G.inwardTime=Math.max(0,(G.inwardTime||0)-dt);
 const free=Math.max(.15,G.distance+(dt-inward)*mobility*demand-inward*1.9);
 // Solve T = EA * max(0,(free + lift - mobility*dt*T)/trial - 1).
 const path=free+G.raisedLine;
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
function fightStep(dt,instant=false){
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
 const steering=G.steer||0;
 // Positive side is to the right of the cast. The fish turns gradually after the wrist moves.
 const heading=(G.turnSign||1)*Math.sin(G.timer*1.35+(G.headingSeed||0));
 const desired=clamp(heading*(run?.95:.48)+steering*.55,-1,1);
 G.side=(G.side||0)+(desired-(G.side||0))*(1-Math.exp(-dt*(run?2.4:1.4)));
 const lift=hand?G.hold:G.lift;
 const direction=1-.22*Math.abs(heading)-.2*Math.max(0,-steering*heading);
 // A loaded bottom rig keeps paying out as the fish settles after a run.
 const impulse=run?1:0;
 G.runPressure=hand?impulse:impulse+((G.runPressure||0)-impulse)*Math.exp(-dt*(run?8:1.4));
 const force=G.fish.weight*(hand?3:2)*(f.force/.8)*(.12+.88*G.energy)*direction*(1+.28*G.energy*G.runPressure);
 
 // Shore position is bounded. Moving forward gives the fixed-line rig extra reach.
 const oldPosition=G.position||0;
 const desiredPosition=hand?(G.walkTarget||0):0;
 G.position=oldPosition+clamp(desiredPosition-oldPosition,-dt*1.5,dt*1.5);
 const step=G.position-oldPosition;
 if(hand&&run&&!G.hold&&step>0)G.distance+=step*.6;
 // A turn towards shore shortens the taut path, leaving actual slack on the water.
 if(G.nextTurn!==undefined && G.timer>=G.nextTurn && !run && !(G.looseLine>0)){
  G.turnSign=-(G.turnSign||1);
  const inward=Math.min(.95,Math.max(0,G.distance-1.9));
  if(hand){G.distance-=inward;G.looseLine=inward;G.looseAge=0;}
  else G.inwardTime=Math.min(.5,inward/1.9);
  G.nextTurn=G.timer+4+fightRandom()*4;
 }
 G.fishForce=force;
 const limitFight=hand?0:clamp((G.fish.weight/r.dragMax-.55)/.45,0,1);
 if(!hand){
  reelFightStep(dt,instant,r,force,run);
  G.flexLoad=instant?G.load:G.load+((G.flexLoad??G.load)-G.load)*Math.exp(-dt*8);
 }else{
  if(G.looseLine>.001){
   G.load=(G.load||0)*Math.exp(-dt*22);G.tension=G.load/Math.min(r.rod,r.line);
   G.over=0;G.outSpeed=0;G.reelSpeed=G.hold?1.5:0;
   G.looseLine=Math.max(0,G.looseLine-G.reelSpeed*dt+Math.min(0,step));
   G.looseAge=(G.looseAge||0)+dt;G.lineOut=G.castLength;
   if(G.looseLine>.001&&G.looseAge>4&&!G.gentle)return idle('余线持续未收，鱼吐钩了。');
   return;
  }
  const demand=force*(1-.33*G.position/1.6)*(lift?1.08:.38);
  const flex=G.fish.weight>2?.54+.46*Math.min(1,G.liftTime||0):1;
  const target=demand*flex;
  G.load=instant?target:(G.load||0)+(target-(G.load||0))*(1-Math.exp(-dt*(G.fish.weight>2?2.7:22)));
  G.outSpeed=0;G.liftTime=lift?(G.liftTime||0)+dt:0;
  const efficiency=1/(1+(force/(r.rod*.92))**2*3.5);
  G.reelSpeed=G.hold?2.65*efficiency:0;
  G.distance=Math.max(0,G.distance-G.reelSpeed*dt+(G.hold?Math.min(0,step)*efficiency:0));
  G.lineOut=G.castLength;
 }
 G.energy=Math.max(.06,G.energy-dt*(S.mode==='bottom'?4-2.8*limitFight:1)*(.009+.018*Math.min(1,G.load/Math.max(.2,force)))*(lift?1.2:1));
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
 G.tension=G.load/Math.min(r.rod,r.line,hand?Infinity:r.mechanism);
 const lineFail=G.load>r.line,rodFail=G.load>r.rod,mechFail=!hand&&G.load>r.mechanism;
 G.over=lineFail||rodFail||mechFail?(G.over||0)+dt:0;
 G.slack=(hand?G.load<.025:G.looseLine>.2&&!run)?(G.slack||0)+dt:0;
 if(G.over>(hand?.52:.23)){
  const weakest=Math.min(r.line,r.rod,hand?Infinity:r.mechanism);
  return idle(weakest===r.line?'鱼线超载断裂。':weakest===r.rod?'竿体承载超限，钓竿受损。':'锁轮后机构超载，卷线器受损。');
 }
 if(!G.gentle&&G.slack>6)return idle('鱼线持续失去张力，鱼脱钩了。');
 if(!hand&&G.distance>120)return idle('线杯被拉空，鱼逃走了。');
 if(hand&&G.distance>(G.castLength||6)+G.position+.05)G.distance=G.castLength+G.position;
 if(!G.onRack&&G.distance<=(hand?1.1:1.8))land();

}
function rigHUD(){const c=spotContext(G.state==='idle'?castDistance():G.distance),fighting=G.state==='fight';
 const style=S.mode==='spin'?(G.lift?'抽停':G.hold?'匀速收饵':'停顿下沉'):'';
 $('telemetry').textContent=fighting?'鱼力 '+(G.fishForce||0).toFixed(2)+' kgf · 实载 '+(G.load||0).toFixed(2)+' kgf\n'+((G.outSpeed||0)>.05?'出线 '+G.outSpeed.toFixed(1):'回线 '+(G.reelSpeed||0).toFixed(1))+' m/s · '+(S.mode==='float'?'固定线':S.locked?'锁轮':('泄力 '+(rig().dragMax*S.drag/100).toFixed(2)+' kgf')):HABNAMES[c.hab]+' · 水深 '+c.depth.toFixed(1)+' m · 投距 '+castDistance()+' m'+(style?' · '+style:'');
 $('telemetry').textContent+='\n竿 '+rig().rod+' kgf · 线 '+rig().line+' kgf'+(S.mode==='float'?'':' · 轮机构 '+rig().mechanism+' kgf · 最大泄力 '+rig().dragMax+' kgf');
 if(fighting){
  const equipment=rig(), percent=limit=>Math.round(100*G.load/limit)+'%';
  $('telemetry').textContent+='\n当前负载　竿 '+percent(equipment.rod)+'　线 '+percent(equipment.line)+(S.mode==='float'?'':'　轮 '+percent(equipment.mechanism));
  if(S.mode!=='float')$('telemetry').textContent+='\n摇回 '+G.reelSpeed.toFixed(1)+' / 滑出 '+G.outSpeed.toFixed(1)+' m/s';
 }
 if(fighting&&S.mode==='float')$('telemetry').textContent+='\n向水边前移 '+(G.position||0).toFixed(1)+' / 1.6 m';
 if(fighting&&G.looseLine>.001)$('telemetry').textContent+=' · 余线 '+G.looseLine.toFixed(2)+' m';
 if(G.state==='fight'&&G.rub>.1)$('telemetry').textContent+=' · 磨线！点击水面'+(G.avoid<0?'左':'右')+'侧压竿';
 $('telemetry').style.whiteSpace='pre-line';
}
function prizeSound(g,record=false){const notes=g==='blue'?[523,659,784,1047,1319,1568]:g==='star'?[523,659,784,1047]:record?[523,698,880]:[580,740];notes.forEach((n,i)=>setTimeout(()=>sound(n,.32),i*150));}
$('lock').onclick=()=>{if(S.mode==='float')return;S.locked=!S.locked;syncRig();renderHUD();};
$('drag').oninput=e=>{S.drag=+e.target.value;syncRig();};$('power').oninput=e=>{S.power=+e.target.value;sync();};
$('lift').addEventListener('pointerdown',e=>{e.preventDefault();$('lift').setPointerCapture(e.pointerId);if(['fight','retrieve'].includes(G.state))G.lift=true;});
canvas.addEventListener('wheel',e=>{if(S.mode==='float'||modalType)return;e.preventDefault();S.drag=clamp(S.drag+(e.deltaY<0?3:-3),5,100);syncRig();},{passive:false});
document.addEventListener('keydown',e=>{if(e.key==='Shift'&&!modalType)G.lift=true;});document.addEventListener('keyup',e=>{if(e.key==='Shift')G.lift=false;});
