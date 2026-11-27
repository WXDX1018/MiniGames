// Deterministic rules tests, with DOM/canvas stand-ins. Does not certify browser rendering.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(__dirname+'/stillwater.html','utf8');
const script=html.match(/<script>\s*([\s\S]*?)<\/script>/)[1];
const noop=()=>{},elements={},store={};
function element(id){return elements[id]??={textContent:'',innerHTML:'',style:{},dataset:{},classList:{toggle:noop},addEventListener:noop,focus:noop,click:noop,setPointerCapture:noop,getBoundingClientRect:()=>({width:1200,height:800}),getContext:()=>({setTransform:noop}),tagName:'DIV'};}
const doc={getElementById:element,querySelectorAll:()=>[],addEventListener:noop,hidden:false,activeElement:{tagName:'BODY'}};
const sandbox={document:doc,window:{addEventListener:noop},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},ResizeObserver:class{observe(){}},devicePixelRatio:1,requestAnimationFrame:noop,setInterval:noop,setTimeout:noop,clearTimeout:noop,console,Blob,URL,confirm:()=>true};
vm.createContext(sandbox);vm.runInContext(script,sandbox);
const run=s=>vm.runInContext(s,sandbox);let count=0;
function check(name,code){try{assert.equal(run(code),true);console.log('PASS',name);count++;}catch(e){console.error('FAIL',name);throw e;}}
check('12 unique species; all references legal',`FISH.length===12&&new Set(FISH.map(f=>f.id)).size===12&&FISH.every(f=>f.waters.every(w=>WATERS[w])&&f.baits.every(b=>BAITS[b])&&f.modes.every(m=>MODES[m]))`);
check('all waters have targets for all three methods',`WATERS.every((w,i)=>Object.keys(MODES).every(m=>FISH.some(f=>f.waters.includes(i)&&f.modes.includes(m))))`);
check('save roundtrip and independent key',`S.money=432;save();S=clean(JSON.parse(localStorage.getItem(KEY)));S.money===432&&KEY==='mg_stillwater_v1'`);
check('malformed version rejected',`(()=>{try{clean({v:99});return false}catch{return true}})()`);
check('invalid values sanitized',`(()=>{const d=clean({...defaults(),money:-50,depth:Infinity,gear:{rod:99},keep:[{species:'bad'}]});return d.money===0&&d.depth===1.5&&d.gear.rod===2&&d.keep.length===0})()`);
check('all three methods reach bite with real time updates',`(()=>{started=true;for(const m of Object.keys(MODES)){S=defaults();S.mode=m;normalizeBait();idle();cast();for(let i=0;i<3000&&!['bite','idle'].includes(G.state);i++){if(G.state==='retrieve')G.hold=true;update(1/60);}if(G.state!=='bite')return false;strike();if(G.state!=='fight')return false;}return true})()`);
check('opening travel during fight is blocked',`(()=>{modalType='';G.state='fight';menu('travel');return modalType===''})()`);
check('background pauses fight and clock',`(()=>{document.hidden=true;const t=S.time,d=G.distance;update(10);document.hidden=false;return t===S.time&&d===G.distance})()`);
check('guide pauses gameplay',`(()=>{guide();const t=S.time;update(10);const ok=t===S.time;closeModal();return ok})()`);
check('one landing creates one fish and one XP award',`(()=>{S=defaults();G.fish={id:'one',species:'crucian',weight:.5,value:12,water:0};land();const xp=S.xp;land();return S.xp===xp&&S.book.crucian.count===1&&S.pending.id==='one'})()`);
check('pending fish restored on save load',`(()=>{save();S=clean(JSON.parse(localStorage.getItem(KEY)));return S.pending.id==='one'&&S.pending.value===12})()`);
check('repeated sell cannot duplicate money',`(()=>{const m=S.money;settle('sell');settle('sell');return S.money===m+12&&!S.pending})()`);
check('full keep rejects fish without losing pending catch',`(()=>{S.keep=Array.from({length:12},(_,i)=>({id:'k'+i,species:'crucian',weight:.5,value:12,water:0}));S.pending={id:'full',species:'crucian',weight:.5,value:12,water:0};settle('keep');return S.keep.length===12&&S.pending.id==='full'})()`);
check('duplicate fish IDs removed on import',`(()=>{const d=clean({...defaults(),keep:[S.keep[0],S.keep[0]],pending:S.keep[0]});return d.keep.length===1&&d.pending===null})()`);
check('gear purchase charges once and equips',`(()=>{S=defaults();S.money=1000;buyGear('line');return S.money===860&&S.gear.line===1})()`);
check('travel checks level and charges fee, home is free',`(()=>{S=defaults();S.money=300;doTravel(1);if(S.water!==0)return false;S.xp=100;doTravel(1);if(S.water!==1||S.money!==240)return false;S.money=0;doTravel(0);return S.water===0&&S.money===0})()`);
check('holding with starter line against a large fish breaks line',`(()=>{S=defaults();modalType='';G={...G,state:'fight',fish:{species:'carp',weight:7},hold:true,tension:.3,distance:35,energy:1,timer:0,over:0,slack:0,surge:8,surgeTime:0};for(let i=0;i<600&&G.state==='fight';i++)update(1/60);return G.state==='idle'})()`);
check('controlled reeling can land starter fish',`(()=>{S=defaults();G={...G,state:'fight',fish:{id:'small',species:'crucian',weight:.3,value:7,water:0},hold:true,tension:.3,distance:35,energy:1,timer:0,over:0,slack:0,surge:6,surgeTime:0};for(let i=0;i<3600&&G.state==='fight';i++){G.hold=G.tension<.65&&G.surgeTime<=0;update(1/60);}return G.state==='result'&&S.pending.id==='small'})()`);
check('save denial returns explicit failure',`(()=>{const original=localStorage.setItem;localStorage.setItem=()=>{throw Error('denied')};const ok=save()===false&&!storageOK;localStorage.setItem=original;return ok})()`);
console.log(count+' checks passed.');
