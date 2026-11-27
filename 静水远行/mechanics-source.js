// Authoring source, embedded in stillwater.html. No runtime fetch required.
const HABNAMES={grass:'水草边缘',silt:'软泥浅湾',hole:'深槽',wood:'沉木',rock:'岩底',current:'流水'};
function castDistance(){const near=clamp((.72-G.target.y)/.29,0,1),p=S.power/100;if(S.mode==='float')return +(2.5+(2+S.gear.rod)*p+near*1.5).toFixed(1);return +(8+(S.mode==='spin'?32:48)*p*(.35+.65*near)).toFixed(1);}
function spotContext(distance=castDistance()){
 const x=G.target.x,base=WATERS[S.water].depth[S.spot],reach=S.mode==='float'?distance/18:distance/40;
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
function biteRate(){const p=pool(),total=p.reduce((a,e)=>a+e.w,0);return S.mode==='spin'?.09+Math.min(.50,total*.22):(S.mode==='bottom'?.75:1)*1.32*(.006+Math.min(.016,total*.0075));}
function rollFish(){const p=pool();let r=Math.random()*p.reduce((a,e)=>a+e.w,0);const f=p.find(e=>(r-=e.w)<=0)?.f||p.at(-1)?.f;if(!f)return null;
 const c=spotContext(G.distance),fit=fishWeight(f,c),rare=Math.random();
 const w=rare<(fit>.25?.006:.001)?f.blue+(f.max-f.blue)*Math.random():rare<(fit>.25?.055:.009)?f.trophy+(f.blue-f.trophy)*Math.random():f.min+(f.trophy-f.min)*Math.pow(Math.random(),2.1);
 const weight=+Math.min(f.max,w).toFixed(3);return {id:globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random(),species:f.id,weight,value:fishValue(f,weight),water:S.water};
}
function rig(){const r=S.gear.rod,q=S.gear.reel;return {rod:[7,11,20][r],line:GEAR.line[S.gear.line][2],mechanism:[3.5,11,24][q],dragMax:[2,5.5,12][q],speed:[5,7,10][q],torque:[3.6,7,13][q],length:[5,6,7][r]};}
function syncRig(){const r=rig();$('dragPanel').hidden=S.mode==='float';$('power').value=S.power;$('power').disabled=G.state!=='idle';$('powerLabel').textContent=S.power+'% · '+castDistance()+' m';$('drag').value=S.drag;$('dragLabel').textContent=S.locked?'已锁轮':(r.dragMax*S.drag/100).toFixed(2)+' kgf';$('lock').classList.toggle('active',S.locked);$('lock').textContent=S.locked?'解锁 · 恢复泄力':'锁轮 · 关闭泄力保护';}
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
function fightStep(dt,instant=false){
 const r=rig(),hand=S.mode==='float',f=FISH.find(f=>f.id===G.fish.species);
 G.timer+=dt;G.surge-=dt;if(G.surge<0){G.surgeTime=1.25;if(G.distance<6)waterSound('splash');else if(G.distance<14)waterSound('swish');G.surge=4.5+Math.random()*5;sound(150,.16);}G.surgeTime=Math.max(0,G.surgeTime-dt);
 const run=G.surgeTime>0;
 const steering=G.steer||0;
 // Positive side is to the right of the cast. The fish turns gradually after the wrist moves.
 const heading=Math.sin(G.timer*1.35+(G.headingSeed||0));
 const desired=clamp(heading*(run?.95:.48)+steering*.55,-1,1);
 G.side=(G.side||0)+(desired-(G.side||0))*(1-Math.exp(-dt*(run?2.4:1.4)));
 const lift=hand?G.hold:G.lift;
 const direction=1-.22*Math.abs(heading)-.2*Math.max(0,-steering*heading);
 const force=G.fish.weight*(hand?3:2)*(f.force/.8)*(.12+.88*G.energy)*direction*(run?1.28:1);
 const threshold=r.dragMax*S.drag/100, open=!hand&&!S.locked;
 const demand=force*(hand?(lift?1.08:.38):lift?1.07:.96);
 const flex=hand&&G.fish.weight>2?(.54+.46*Math.min(1,G.liftTime||0)):1;
 const target=open?Math.min(demand,threshold):demand*flex;
 G.load=instant?target:(G.load||0)+(target-(G.load||0))*(1-Math.exp(-dt*(hand&&G.fish.weight>2?3:22)));
 G.fishForce=force;
 G.outSpeed=open?Math.min(9,Math.max(0,demand-threshold)*(run?.70:.30)):0;
 const resistance=force/(hand?r.rod*.92:r.torque);
 const efficiency=1/(1+resistance**2*3.5);
 const stroke=lift?Math.min(dt,Math.max(0,.65-(G.liftTime||0))):0;
 G.liftTime=lift?(G.liftTime||0)+dt:0;
 const pump=!hand&&lift&&!G.hold?1.8*efficiency*stroke/dt:0;
 G.reelSpeed=(G.hold?(hand?2.65:r.speed)*efficiency:0)+pump;
 G.distance=Math.max(0,G.distance+(G.outSpeed-G.reelSpeed)*dt);
 G.lineOut=hand?G.castLength:G.distance;
 G.energy=Math.max(.06,G.energy-dt*(.009+.018*Math.min(1,G.load/Math.max(.2,force)))*(lift?1.2:1));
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
 if(G.rub>3.5)return idle('钓线在障碍物上持续摩擦，鱼逃脱了。');
 G.tension=G.load/Math.min(r.rod,r.line,hand?Infinity:r.mechanism);
 const lineFail=G.load>r.line,rodFail=G.load>r.rod,mechFail=!hand&&G.load>r.mechanism;
 G.over=lineFail||rodFail||mechFail?(G.over||0)+dt:0;
 G.slack=G.load<.025?(G.slack||0)+dt:0;
 if(G.over>(hand?.52:.23)){
  const weakest=Math.min(r.line,r.rod,hand?Infinity:r.mechanism);
  return idle(weakest===r.line?'鱼线超载断裂。':weakest===r.rod?'竿体承载超限，钓竿受损。':'锁轮后机构超载，卷线器受损。');
 }
 if(G.slack>6)return idle('鱼线持续失去张力，鱼脱钩了。');
 if(!hand&&G.distance>120)return idle('线杯被拉空，鱼逃走了。');
 if(hand&&G.distance>(G.castLength||6)+.05)G.distance=G.castLength;
 if(G.distance<=(hand?1.1:1.8))land();
 if(G.outSpeed>.1&&Math.floor(G.timer*12)!==G.clickAt){G.clickAt=Math.floor(G.timer*12);sound(220+G.outSpeed*30,.025);}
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
 if(G.state==='fight'&&G.rub>.1)$('telemetry').textContent+=' · 磨线！点击水面'+(G.avoid<0?'左':'右')+'侧压竿';
 $('telemetry').style.whiteSpace='pre-line';
}
function prizeSound(g){const notes=g==='blue'?[523,659,784,1047,1319,1568]:g==='star'?[523,659,784,1047]:[580,740];notes.forEach((n,i)=>setTimeout(()=>sound(n,.32),i*150));}
$('drag').oninput=e=>{S.drag=+e.target.value;syncRig();};$('lock').onclick=()=>{S.locked=!S.locked;syncRig();save();};$('power').oninput=e=>{S.power=+e.target.value;sync();};
$('lift').addEventListener('pointerdown',e=>{e.preventDefault();$('lift').setPointerCapture(e.pointerId);if(['fight','retrieve'].includes(G.state))G.lift=true;});
canvas.addEventListener('wheel',e=>{if(S.mode==='float'||modalType)return;e.preventDefault();S.drag=clamp(S.drag+(e.deltaY<0?3:-3),5,100);syncRig();},{passive:false});
document.addEventListener('keydown',e=>{if(e.key==='Shift'&&!modalType)G.lift=true;});document.addEventListener('keyup',e=>{if(e.key==='Shift')G.lift=false;});
