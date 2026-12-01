// Solve in the plane spanned by the grip axis and the line anchor, in metres.
function solveRod(length, rootEI, axial, lateral, tension, action='medium', hanging=false, warm=null){
 const count=18,ds=length/count,angles=new Float64Array(count);
 if(warm&&tension>0)angles.set(warm);
 const x=new Float64Array(count+1),y=new Float64Array(count+1);
 // Limit the fixed-point gain as tension increases relative to flexural stiffness.
 const relaxation=Math.min(.35,.62/(1+tension*length*length/rootEI));
 let residual=0,iterations=0;
 for(;;){
  for(let i=0;i<count;i++){
   x[i+1]=x[i]+ds*Math.cos(angles[i]);
   y[i+1]=y[i]+ds*Math.sin(angles[i]);
  }
  const dx=axial-x[count],dy=lateral-y[count],d=Math.hypot(dx,dy);
  const fx=hanging?0:d>1e-8?tension*dx/d:0,fy=hanging?tension:d>1e-8?tension*dy/d:0;
  let angle=0;residual=0;
  for(let i=0;i<count;i++){
   const u=(i+.5)/count,ei=rootEI*(action==='medium'?.22+.78*(1-u):action==='fast'?.08+.92*(1-u)**2:1);
   const mx=x[count]-(x[i]+x[i+1])/2,my=y[count]-(y[i]+y[i+1])/2;
   const turn=(mx*fy-my*fx)*ds/ei;
   const delta=angle+.5*turn-angles[i];
   residual=Math.max(residual,Math.abs(delta));angle+=turn;
   angles[i]+=relaxation*delta;
  }
  if(residual<.00008||++iterations>=320)break;
 }
 return {x,y,residual,iterations,angles};
}

// At fixed action and geometry, doubling both hanging force and EI leaves the shape unchanged.
const hangCache=new Map();
function calibratedEI(length,fixed,reference,action){
 const key=[length,fixed,action].join('/');
 if(!hangCache.has(key)){
  const span=length-fixed,force=9.80665;
  let high=force*span**2*8,low=high;
  do{high=low;low*=.8;}while(solveRod(span,low,0,0,force,action,true).y[18]<length/3);
  for(let i=0;i<24;i++){
   const mid=(low+high)/2;
   if(solveRod(span,mid,0,0,force,action,true).y[18]>length/3)low=mid;
   else high=mid;
  }
  hangCache.set(key,(low+high)/2);
 }
 return reference*hangCache.get(key);
}
