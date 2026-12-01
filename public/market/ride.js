import * as T from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';
import { clone as cloneSkinned } from './SkeletonUtils.js';

function buildMarket(scene) {
  const paints = new Map();
  function mesh(parent, geometry, color, x, y, z) {
    if (!paints.has(color)) paints.set(color, new T.MeshStandardMaterial({color, roughness:.72}));
    const part = new T.Mesh(geometry, paints.get(color));
    part.position.set(x,y,z);
    part.castShadow = part.receiveShadow = true;
    parent.add(part);
    return part;
  }
  const box = (p,x,y,z,w,h,d,c) => mesh(p,new T.BoxGeometry(w,h,d),c,x,y,z);
  const orb = (p,x,y,z,r,c) => mesh(p,new T.SphereGeometry(r,16,12),c,x,y,z);
  const drum = (p,x,y,z,top,bottom,h,c) => mesh(p,new T.CylinderGeometry(top,bottom,h,24),c,x,y,z);
  const wine='#580b23', ivory='#fff0cf', wood='#b77a50', dark='#49474a', green='#548454';
  box(scene,0,-.30,.7,12.2,.5,8.4,'#b2a190');
  box(scene,0,-.015,-.77,12.2,.2,5.46,'#e8dcc6');
  box(scene,0,-.03,3.36,12.2,.16,3.08,'#50565b');
  for(let i=-6;i<6;i++){
    box(scene,i+.5,.095,1.87,.98,.18,.16,'#d5c8b4');
    if(i%2===0) box(scene,i+.7,.058,3.35,.67,.012,.05,ivory);
  }
  for(let i=0;i<7;i++) box(scene,-4.8,.059,2.08+i*.42,.65,.014,.20,'#ece5d4');
  box(scene,0,.06,4.74,12,.012,.04,ivory);
  box(scene,-.65,1.54,-.89,4.6,2.88,2.75,'#e7bc87');
  box(scene,-.65,3.03,-.89,4.9,.22,3.02,wine);
  box(scene,-.65,3.19,-.89,4.55,.12,2.7,ivory);
  box(scene,-.65,2.65,.52,4.3,.48,.13,wine);
  const sign=document.createElement('canvas');
  sign.width=768;sign.height=128;
  const ctx=sign.getContext('2d');
  ctx.fillStyle=wine;ctx.fillRect(0,0,768,128);
  ctx.fillStyle=ivory;ctx.font='bold 89px Georgia';ctx.textAlign='center';ctx.fillText('Soqive Market',384,93);
  const label=new T.CanvasTexture(sign);
  label.colorSpace=T.SRGBColorSpace;
  const board=new T.Mesh(new T.PlaneGeometry(3.05,.51),new T.MeshBasicMaterial({map:label}));
  board.position.set(-.65,2.68,.595);scene.add(board);
  box(scene,-.65,1.21,.52,4.22,1.92,.1,wood);
  for(const x of [-2.12,-1.16,-.2,.8]) {
    box(scene,x,1.28,.6,.82,1.62,.08,'#415e59');
    box(scene,x,1.28,.66,.04,1.65,.06,ivory);
  }
  for(let i=0;i<12;i++){
    const x=-2.85+i*.4, color=i%2?ivory:wine;
    const stripe=box(scene,x,2.23,.88,.402,.12,.96,color);
    stripe.rotation.x=.24;
    box(scene,x,2.02,1.32,.402,.24,.08,color);
  }
  for(let i=0;i<3;i++){
    const x=-2.32+i*.99;
    box(scene,x,.45,1.02,.92,.48,.58,wood);
    for(let j=0;j<8;j++) orb(scene,x-.32+(j%4)*.21,.72, .88+Math.floor(j/4)*.22,.126,['#d9533b','#e9a436','#789545'][i]);
  }
  function tree(x,z,seed,blossom){
    let r=seed;const rand=()=>(r=(r*16807)%2147483647)/2147483647;
    // Terracotta planter with a rolled rim, soil and a few fallen leaves.
    drum(scene,x,.34,z,.42,.3,.58,'#b96745');
    drum(scene,x,.66,z,.47,.45,.1,'#c9754f');
    drum(scene,x,.7,z,.37,.37,.03,'#4a3426');
    for(let i=0;i<6;i++){
      const leaf=box(scene,x+(rand()-.5)*1.5,.086,z+(rand()-.3)*1.1,.09,.012,.06,i%2?'#a8b06a':'#7a9a55');
      leaf.rotation.y=rand()*6;
    }
    // Tapered, slightly leaning trunk with a root flare and forked branches.
    const trunk=drum(scene,x,1.38,z,.085,.15,1.42,'#8a5b3a');trunk.rotation.z=.05;
    drum(scene,x,.76,z,.2,.12,.12,'#8a5b3a');
    for(const [dx,dz,tilt,len] of [[.28,.02,-.78,.78],[-.26,-.1,.72,.7],[.04,.26,-.6,.6]]){
      const b=drum(scene,x+dx*.5,2.05,z+dz*.5,.035,.06,len,'#8a5b3a');
      if(dz>.2)b.rotation.x=tilt;else b.rotation.z=tilt;
    }
    // Layered canopy: clustered lobes in several greens, with lighter tips on top.
    const greens=['#3f6d46','#548454','#5f8f55','#729664','#86a96b'];
    const lobes=[[0,2.15,0,.66],[.5,2.0,.12,.46],[-.5,2.02,-.1,.48],[.12,2.0,.5,.44],[-.1,2.1,-.5,.46],[.3,2.62,.1,.46],[-.28,2.6,-.12,.42],[0,2.95,0,.34]];
    lobes.forEach(([dx,dy,dz,rad],k)=>{
      const lobe=orb(scene,x+dx,dy,z+dz,rad,greens[(k+Math.floor(seed))%greens.length]);
      lobe.scale.set(1,.82+rand()*.12,1);
    });
    for(let i=0;i<(blossom?16:7);i++){
      const a=rand()*Math.PI*2,h=2.05+rand()*.95,rad=.5+rand()*.25;
      orb(scene,x+Math.cos(a)*rad,h,z+Math.sin(a)*rad,blossom?.05:.07,blossom?(i%3?'#e9a3b5':'#f6d3da'):'#9bbb7c');
    }
  }
  tree(-4.28,-1,7,false);tree(5.4,-1.75,13,true);
  // The cafe has a taller facade, enclosed display windows and a terrace.
  const sage='#526a60', glass='#394a46';
  box(scene,3.03,1.91,-1.35,3.05,3.65,3.15,'#d8bf9e');
  box(scene,3.03,3.77,-1.35,3.23,.18,3.33,sage);
  for(const x of [2.35,3.66]){
    box(scene,x,3.08,.24,1,.89,.1,ivory);
    box(scene,x,3.08,.31,.84,.72,.06,glass);
    box(scene,x,3.08,.35,.055,.72,.05,ivory);
    box(scene,x,2.62,.34,1.06,.09,.25,wood);
  }
  box(scene,3.03,1.15,.25,2.8,1.95,.13,sage);
  for(const x of [2.13,3.03,3.94]){
    box(scene,x,1.22,.34,.77,1.47,.07,glass);
    box(scene,x,1.20,.39,.76,.04,.035,'#d2b17f');
  }
  box(scene,3.03,2.18,.48,3.2,.5,.49,sage);
  const cafeCanvas=sign.cloneNode();
  const cafeContext=cafeCanvas.getContext('2d');
  cafeContext.fillStyle=sage;cafeContext.fillRect(0,0,768,128);
  cafeContext.fillStyle=ivory;cafeContext.textAlign='center';cafeContext.font='70px Georgia';
  cafeContext.fillText('CORNER CAFÉ',384,88);
  const cafeSign=new T.CanvasTexture(cafeCanvas);
  cafeSign.colorSpace=T.SRGBColorSpace;
  const fascia=new T.Mesh(new T.PlaneGeometry(2.55,.43),new T.MeshBasicMaterial({map:cafeSign}));
  fascia.position.set(3.03,2.18,.733);scene.add(fascia);
  for(const x of [2.24,4.02]){
    drum(scene,x,.48,1.08,.065,.12,.78,dark);
    drum(scene,x,.88,1.08,.38,.36,.075,wood);
    for(const dx of [-.52,.52]){
      drum(scene,x+dx,.32,1.17,.045,.09,.45,dark);
      drum(scene,x+dx,.55,1.17,.18,.18,.07,sage);
    }
  }
  for(const x of [-5.57,5.65]){
    drum(scene,x,1.3,1.42,.047,.067,2.45,dark);
    drum(scene,x,.23,1.42,.14,.2,.32,dark);
    orb(scene,x,2.65,1.42,.19,'#fff4cf');
    drum(scene,x,2.85,1.42,.055,.22,.105,dark);
  }
  // Roof coping, ventilation and a downpipe give the block a working roofline.
  for(const x of [-2.84,1.53]) box(scene,x,3.31,-.9,.12,.19,2.75,ivory);
  for(const z of [-2.22,.44]) box(scene,-.65,3.31,z,4.48,.19,.12,ivory);
  box(scene,-1.25,3.4,-1,.88,.38,.64,'#a7aaa1');
  for(let i=0;i<6;i++) box(scene,-1.58+i*.13,3.6,-1,.055,.035,.48,dark);
  drum(scene,4.61,1.83,-.15,.05,.05,3.43,'#8d877b');
  // Bread in the cafe window, ceramic cups on the terrace, and planted window boxes.
  for(const x of [2.13,3.03,3.94]){
    box(scene,x,.91,.44,.75,.06,.22,wood);
    for(const offset of [-.2,.13]) orb(scene,x+offset,1.02,.44,.115,'#d99851').scale.set(1.22,.76,.8);
  }
  for(const x of [2.24,4.02]){
    drum(scene,x,.934,1.08,.119,.119,.016,ivory);
    drum(scene,x,.996,1.08,.083,.062,.113,ivory);
    drum(scene,x,1.055,1.08,.064,.064,.006,'#553525');
  }
  for(const x of [2.35,3.66]){
    box(scene,x,2.64,.48,.9,.18,.23,'#ae704f');
    for(let i=0;i<5;i++) orb(scene,x-.33+i*.165,2.79,.48,.115,i%2?green:'#93a477');
  }
  for(const x of [-2.32,-1.33,-.34]){
    for(const y of [.31,.48,.61]) box(scene,x,y,1.323,.94,.047,.027,'#d8a673');
  }
  // Compact shop checkout with an illuminated scanner bed.
  box(scene,.73,.52,1.28,1.17,.86,.53,wood);
  box(scene,.73,.98,1.28,1.25,.09,.64,ivory);
  box(scene,.68,1.04,1.33,.32,.045,.40,dark);
  const scanLight=box(scene,.68,1.067,1.33,.045,.014,.36,'#ee4b53');
  // POS terminal: weighted base, neck and a tilted touchscreen showing a live order.
  box(scene,1.12,1.05,1.08,.4,.03,.3,dark);
  box(scene,1.12,1.18,1.07,.07,.25,.06,dark);
  const posCanvas=document.createElement('canvas');
  posCanvas.width=512;posCanvas.height=352;
  const pc=posCanvas.getContext('2d');
  pc.fillStyle='#f7f3f4';pc.fillRect(0,0,512,352);
  pc.fillStyle='#580b23';pc.fillRect(0,0,512,54);
  pc.fillStyle='#fff';pc.font='bold 28px sans-serif';pc.textAlign='left';pc.fillText('New sale',20,37);
  pc.font='22px sans-serif';pc.textAlign='right';pc.fillText('Counter 1',492,36);
  pc.fillStyle='#2a2326';
  [['Tomatoes  1 kg','Rs 240'],['Fresh greens  2','Rs 180'],['Seasonal fruit  1.5 kg','Rs 420']].forEach(([n,a],i)=>{
    const y=96+i*46;
    pc.textAlign='left';pc.font='24px sans-serif';pc.fillText(n,20,y);
    pc.textAlign='right';pc.fillText(a,492,y);
    pc.fillStyle='#ddd2d6';pc.fillRect(20,y+14,472,2);pc.fillStyle='#2a2326';
  });
  pc.textAlign='left';pc.font='bold 30px sans-serif';pc.fillText('Total',20,258);
  pc.textAlign='right';pc.fillText('Rs 840',492,258);
  pc.fillStyle='#2f8f5b';pc.beginPath();pc.roundRect(20,280,472,54,10);pc.fill();
  pc.fillStyle='#fff';pc.textAlign='center';pc.font='bold 28px sans-serif';pc.fillText('Charge Rs 840',256,317);
  const posMap=new T.CanvasTexture(posCanvas);
  posMap.colorSpace=T.SRGBColorSpace;posMap.anisotropy=4;
  const posUnit=new T.Group();posUnit.position.set(1.12,1.48,1.06);posUnit.rotation.x=-.22;scene.add(posUnit);
  box(posUnit,0,0,0,.62,.45,.04,dark);
  const posScreen=new T.Mesh(new T.PlaneGeometry(.55,.378),new T.MeshBasicMaterial({map:posMap}));
  posScreen.position.z=.022;posUnit.add(posScreen);
  // Receipt printer with a paper strip, and a cash drawer in the counter front.
  box(scene,.38,1.1,1.0,.26,.12,.2,dark);
  const paper=box(scene,.38,1.2,1.0,.16,.14,.012,'#fffdf4');paper.rotation.x=-.25;
  box(scene,.73,.78,1.552,.82,.13,.02,'#3b3a3d');
  box(scene,.73,.78,1.568,.22,.03,.014,'#d8a673');
  // A shopper steps up to the checkout with a basket of produce, then pays.
  const shopper=new T.Group();shopper.position.set(-.22,.085,1.78);shopper.rotation.y=.5;shopper.scale.setScalar(.86);scene.add(shopper);
  const shirt='#2f7f76', trousers='#3f4660', skinTone='#a9724f';
  for(const side of [-1,1]) box(shopper,side*.1,.38,0,.15,.76,.17,trousers);
  box(shopper,0,1.02,0,.46,.62,.26,shirt);
  for(const side of [-1,1]) box(shopper,side*.3,.98,0,.12,.52,.15,shirt);
  orb(shopper,0,1.49,0,.2,skinTone);
  orb(shopper,0,1.55,-.03,.205,'#2b1d1a').scale.set(1,.7,1);
  const basket=new T.Group();basket.position.set(.34,.72,.1);shopper.add(basket);
  box(basket,0,0,0,.36,.2,.26,'#d69754');
  orb(basket,-.08,.12,0,.08,'#e5543c');orb(basket,.07,.12,.03,.08,'#93a477');orb(basket,0,.13,-.06,.07,'#f0a23b');
  box(basket,0,.25,0,.3,.03,.03,'#9c6a3f');
  // A restaurant pass between the terrace tables, with a printed kitchen ticket.
  box(scene,3.13,.58,1.35,.87,1,.45,sage);
  box(scene,3.13,1.11,1.35,1.0,.09,.53,ivory);
  const dish=new T.Group();
  scene.add(dish);
  drum(dish,0,0,0,.19,.14,.05,ivory);
  orb(dish,0,.055,0,.105,'#bc643b').scale.set(1,.54,.83);
  const ticketCanvas=document.createElement('canvas');
  ticketCanvas.width=256;ticketCanvas.height=192;
  const ticketCtx=ticketCanvas.getContext('2d');
  ticketCtx.fillStyle='#fff8df';ticketCtx.fillRect(0,0,256,192);
  ticketCtx.fillStyle='#432e33';ticketCtx.font='bold 45px sans-serif';ticketCtx.fillText('TABLE 4',24,70);
  ticketCtx.font='30px sans-serif';ticketCtx.fillText('1 × lunch',24,132);
  const ticketMap=new T.CanvasTexture(ticketCanvas);
  ticketMap.colorSpace=T.SRGBColorSpace;
  const ticket=new T.Mesh(new T.PlaneGeometry(.53,.4),new T.MeshBasicMaterial({map:ticketMap}));
  ticket.position.set(3.13,1.62,.69);scene.add(ticket);
  box(scene,3.13,1.84,.68,.67,.06,.09,dark);
  // Scooter and rider share the pedestrians' scale: a 1.5-unit adult, 0.4-unit wheels, a seat 0.76 up.
  // The bike faces -x (front wheel at -x), the delivery box sits over the rear wheel.
  const scooter=new T.Group();scene.add(scooter);
  const wheels=[];
  const chrome='#cfd0d6', rubber='#26262a', seatDark='#2a2a2e';
  for(const x of [-.6,.6]){
    const wheel=new T.Group();scooter.add(wheel);wheel.position.set(x,.2,0);
    const tire=drum(wheel,0,0,0,.2,.2,.13,rubber);tire.rotation.x=Math.PI/2;
    const rim=drum(wheel,0,0,0,.128,.128,.135,'#b9bcc4');rim.rotation.x=Math.PI/2;
    for(const side of [-1,1]){
      const cap=drum(wheel,0,0,side*.07,.04,.04,.02,'#6e7078');cap.rotation.x=Math.PI/2;
      for(let i=0;i<5;i++) box(wheel,0,0,side*.069,.23,.018,.008,'#8c8f98').rotation.z=i*Math.PI/5;
    }
    wheels.push(wheel);
  }
  // Floorboard, tapered rear cowl, leg shield and mudguards.
  box(scooter,-.04,.27,0,.66,.05,.36,'#3a393d');
  orb(scooter,.5,.5,0,.3,wine).scale.set(1.2,.85,.62);
  box(scooter,.36,.46,0,.3,.34,.3,wine);
  const shield=box(scooter,-.36,.62,0,.08,.66,.4,wine);shield.rotation.z=.2;
  box(scooter,-.6,.45,0,.4,.04,.17,wine).rotation.z=.04;
  box(scooter,.6,.44,0,.42,.04,.2,wine);
  // Seat, rack, exhaust and rear lights.
  box(scooter,.3,.72,0,.64,.09,.3,seatDark);
  box(scooter,.62,.805,0,.54,.03,.44,'#3a393d');
  drum(scooter,.5,.3,.2,.04,.04,.44,chrome).rotation.z=Math.PI/2;
  box(scooter,.9,.54,0,.04,.07,.16,'#d4243a');
  box(scooter,.9,.4,0,.02,.1,.2,'#f1efe7');
  // Front fork, headlight, handlebar with grips and mirrors.
  for(const side of [-1,1]){
    const fork=box(scooter,-.5,.525,side*.09,.035,.68,.035,chrome);fork.rotation.z=-.3;
    box(scooter,-.36,.95,side*.31,.1,.05,.05,seatDark);
    box(scooter,-.34,1.05,side*.27,.015,.2,.015,chrome).rotation.z=.2;
    orb(scooter,-.31,1.17,side*.29,.05,chrome).scale.set(.5,1,1.2);
  }
  box(scooter,-.37,.93,0,.05,.05,.62,seatDark);
  box(scooter,-.42,.88,0,.14,.14,.26,wine);
  orb(scooter,-.5,.84,0,.075,'#fff3c4');
  // Delivery box with the brand on both faces.
  box(scooter,.62,1.05,0,.5,.44,.48,ivory);
  box(scooter,.62,1.29,0,.54,.05,.52,wine);
  box(scooter,.62,.85,0,.54,.04,.52,wine);
  const logo=new T.TextureLoader().load('/market/soqive-decal.png',()=>scene.dispatchEvent({type:'assetready',name:'logo'}),undefined,()=>scene.dispatchEvent({type:'assetready',name:'logo'}));
  logo.colorSpace=T.SRGBColorSpace;
  const decal=new T.MeshBasicMaterial({map:logo,transparent:true,depthWrite:false});
  for(const side of [-1,1]){
    const face=new T.Mesh(new T.PlaneGeometry(.42,.16),decal);
    face.position.set(.62,1.05,side*.242);face.rotation.y=side<0?Math.PI:0;
    scooter.add(face);
  }
  function limb(from,to,r,color){
    const start=new T.Vector3(...from), end=new T.Vector3(...to);
    const center=start.clone().lerp(end,.5);
    const segment=drum(scooter,center.x,center.y,center.z,r,r,start.distanceTo(end),color);
    segment.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
  }
  // Rider: relaxed seated posture, hands on the grips, feet on the floorboard.
  const skin='#b77f61', jacket='#73334a', denim='#39474d';
  orb(scooter,.26,.86,0,.14,denim).scale.set(1.05,.8,1.3);
  const torso=orb(scooter,.17,1.08,0,.2,jacket);torso.scale.set(.62,1.15,.95);torso.rotation.z=.12;
  limb([.07,1.3,0],[.06,1.37,0],.045,skin);
  orb(scooter,.05,1.46,0,.1,skin);
  const helmet=mesh(scooter,new T.SphereGeometry(.14,24,14,0,Math.PI*2,0,Math.PI*.63),wine,.06,1.48,0);
  helmet.rotation.z=.12;
  box(scooter,-.06,1.46,0,.05,.06,.19,seatDark);
  for(const side of [-1,1]){
    const z=side*.11;
    limb([.26,.84,z],[-.1,.8,z*1.25],.07,denim);
    limb([-.1,.8,z*1.25],[-.2,.42,z*1.25],.058,denim);
    box(scooter,-.24,.345,z*1.25,.25,.08,.11,seatDark);
    const sz=side*.18;
    limb([.07,1.24,sz],[-.12,1.0,side*.24],.052,jacket);
    limb([-.12,1.0,side*.24],[-.36,.92,side*.28],.045,jacket);
    orb(scooter,-.37,.92,side*.28,.05,seatDark);
  }
  return {scooter,wheels,shopper,dish,scanLight,textures:[label,cafeSign,logo,ticketMap,posMap]};

}

// Cesium Man's source texture is an abstract logo pattern, so paint him by body region instead.
function dress(model,outfit){
  model.traverse(o=>{
    if(!o.isMesh)return;
    const g=o.geometry=o.geometry.clone(), pos=g.attributes.position, colors=new Float32Array(pos.count*3);
    const c={};for(const k in outfit)c[k]=new T.Color(outfit[k]);
    const shoe=new T.Color('#25252a');
    for(let i=0;i<pos.count;i++){
      const h=pos.getZ(i)/1.5065, side=Math.abs(pos.getY(i));
      let col;
      if(h<.07)col=shoe;
      else if(h<.5)col=c.trousers;
      else if(h<.8)col=side>.42?c.skin:c.shirt;
      else if(h<.84)col=c.skin;
      else col=h>.935?c.hair:c.skin;
      colors.set([col.r,col.g,col.b],i*3);
    }
    g.setAttribute('color',new T.BufferAttribute(colors,3));
    o.material=new T.MeshStandardMaterial({vertexColors:true,roughness:.85});
  });
}

// The source head is a flat-faced box, so cut it away and fit a rounded head with hair and a face.
// Everything is built in the mesh's bind space, then moved into the neck bone's space so it animates.
function addFace(model,outfit){
  model.updateMatrixWorld(true);
  model.traverse(o=>{
    if(!o.isSkinnedMesh)return;
    const g=o.geometry, pos=g.attributes.position, H=1.5065, HEAD=.845;
    const min=new T.Vector3(1e9,1e9,1e9), max=new T.Vector3(-1e9,-1e9,-1e9), v=new T.Vector3();
    let foot=0,fn=0,shin=0,sn=0,neckTop=0;
    for(let i=0;i<pos.count;i++){
      v.fromBufferAttribute(pos,i);const h=v.z/H;
      if(h>HEAD){min.min(v);max.max(v);}
      else{if(h>.7)neckTop=Math.max(neckTop,v.z);if(h<.07){foot+=v.x;fn++;}else if(h>.2&&h<.3){shin+=v.x;sn++;}}
    }
    const f=(foot/fn-shin/sn)>=0?1:-1;
    const k=o.skeleton.bones.findIndex(b=>b.name==='Skeleton_neck_joint_2');
    if(k<0)return;
    const kept=[], idx=g.index.array;
    for(let i=0;i<idx.length;i+=3){
      const hs=[0,1,2].map(n=>pos.getZ(idx[i+n])/H);
      if(!(Math.max(...hs)>HEAD||Math.min(...hs)>.79))kept.push(idx[i],idx[i+1],idx[i+2]);
    }
    g.setIndex(kept);
    const bone=o.skeleton.bones[k], inv=o.skeleton.boneInverses[k];
    const cx=(min.x+max.x)/2, cy=(min.y+max.y)/2;
    const rx=.092, ry=.078, rz=.1, cz=neckTop+.07;
    const blob=(x,y,z,sx,sy,sz,color,polar)=>{
      const geo=polar?new T.SphereGeometry(1,20,14,0,Math.PI*2,0,polar):new T.SphereGeometry(1,14,10);
      if(polar)geo.rotateX(Math.PI/2);          // polar axis along the model's up (Z)
      geo.scale(sx,sy,sz);geo.translate(x,y,z);geo.applyMatrix4(inv);
      const m=new T.Mesh(geo,new T.MeshStandardMaterial({color,roughness:.85}));
      m.castShadow=true;bone.add(m);
    };
    const front=(dy,dz)=>cx+f*rx*Math.sqrt(Math.max(0,1-(dy/ry)**2-(dz/rz)**2));
    blob(cx,cy,cz,rx,ry,rz,outfit.skin);                                        // head
    blob(cx,cy,neckTop-.02,.045,.045,.07,outfit.skin);                          // neck
    blob(cx-f*.008,cy,cz+.008,rx*1.07,ry*1.07,rz*1.04,outfit.hair,Math.PI*.44);  // hair
    for(const side of [-1,1]){
      const y=side*.032;
      blob(front(y,.012)+f*.002,cy+y,cz+.012,.01,.011,.011,'#171211');          // eye
      blob(front(y,.034)+f*.002,cy+y,cz+.034,.007,.022,.005,outfit.hair);       // brow
      blob(cx,cy+side*ry*.98,cz-.005,.012,.007,.024,outfit.skin);                // ear
    }
    blob(front(0,-.012)+f*.012,cy,cz-.012,.018,.013,.022,outfit.skin);          // nose
    blob(front(0,-.05)+f*.002,cy,cz-.05,.006,.024,.006,'#6e342c');              // mouth
  });
}

class MarketScene extends HTMLElement {
  connectedCallback(){
    let renderer;
    try {renderer=new T.WebGLRenderer({alpha:true,antialias:true});} catch {this.classList.add('nogl');return;}
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera();
    camera.position.set(5.2,5.7,14);camera.lookAt(0,1.15,.75);
    scene.add(new T.HemisphereLight(0xfff6e4,0xf1cab7,2.4));
    const sun=new T.DirectionalLight(0xfff0d5,3);
    sun.position.set(-4,9,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.025;scene.add(sun);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    const {scooter,wheels,shopper,dish,scanLight,textures}=buildMarket(scene);
    this.append(renderer.domElement);
    // Hold the canvas back until the logo and walking men are loaded; no placeholder image is shown.
    const pending=new Set(['logo','model']);
    const walkers=[];
    new GLTFLoader().load('/market/cesium-man.glb',gltf=>{
      const lanes=[
        {x0:-2.2,x1:-.02,z:1.8,speed:.5,offset:0,height:1.55,outfit:{shirt:'#3f6f8f',trousers:'#38404f',skin:'#b98466',hair:'#2a1c16'}},
        {x0:3.55,x1:5.05,z:1.76,speed:.42,offset:1.7,height:1.5,outfit:{shirt:'#b4543c',trousers:'#6b5a46',skin:'#8f5f45',hair:'#14100f'}}
      ];
      for(const lane of lanes){
        const model=cloneSkinned(gltf.scene);
        model.traverse(o=>{if(o.isMesh){o.castShadow=true;o.frustumCulled=false;}});
        dress(model,lane.outfit);addFace(model,lane.outfit);
        // Cesium Man stands about 1.7 units tall in its source file; skinned bounds are unreliable, so scale from that.
        const k=lane.height/1.5065;
        model.scale.setScalar(k);
        const root=new T.Group();root.add(model);root.position.set(lane.x0,.085,lane.z);scene.add(root);
        const mixer=new T.AnimationMixer(model);
        const action=mixer.clipAction(gltf.animations[0]);action.play();action.time=lane.offset;
        walkers.push({...lane,root,mixer,yaw:Math.PI/2});
      }
      shopper.visible=false;
      scene.dispatchEvent({type:'assetready',name:'model'});
    },undefined,()=>scene.dispatchEvent({type:'assetready',name:'model'}));
    const failSafe=setTimeout(()=>{pending.clear();refresh();},6000);
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,elapsed=0,last=0,visible=false;
    const focus=new T.Vector3(0,1.15,.75);
    const target=new T.Vector3();
    const cameraOffset=new T.Vector3(5.2,4.55,13.25);
    const draw=(now)=>{
      frame=0;
      const delta=last ? Math.min(now-last,64)*.001 : 1/60;
      elapsed+=delta;
      last=now;
      // Constant-speed circuit with two straight lanes and rounded U-turns.
      const radius=.69, straight=8.0, arc=Math.PI*radius;
      const distance=motion.matches ? 3.45 : elapsed*1.05+3.45;
      const along=distance%(2*(straight+arc));
      let x,z,heading;
      if(along<straight){
        x=4-along;z=4.04;heading=0;
      }else if(along<straight+arc){
        heading=(along-straight)/radius;
        x=-4-radius*Math.sin(heading);z=3.35+radius*Math.cos(heading);
      }else if(along<2*straight+arc){
        x=-4+along-straight-arc;z=2.66;heading=Math.PI;
      }else{
        heading=Math.PI+(along-2*straight-arc)/radius;
        x=4-radius*Math.sin(heading);z=3.35+radius*Math.cos(heading);
      }
      scooter.position.set(x,.05,z);
      scooter.rotation.y=-heading;
      wheels.forEach(w=>w.rotation.z=distance/.2);
      const phase=motion.matches ? .5 : (elapsed%4)/4;
      let nearCounter=false;
      if(walkers.length){
        walkers.forEach((w,i)=>{
          const len=w.x1-w.x0,period=2*len/w.speed;
          const u=motion.matches ? .5 : ((elapsed+w.offset*2)%period)/period*2;
          const dir=u<1?1:-1,t=u<1?u:2-u;
          w.root.position.x=w.x0+len*t;
          const want=dir>0?Math.PI/2:-Math.PI/2;
          w.yaw+=Math.atan2(Math.sin(want-w.yaw),Math.cos(want-w.yaw))*Math.min(1,delta*7);
          w.root.rotation.y=w.yaw;
          if(!motion.matches)w.mixer.update(delta*(w.speed/.5));
          if(i===0&&w.root.position.x>w.x1-.12)nearCounter=true;
        });
      }else{
        shopper.position.x=-.22-.22*Math.cos(phase*Math.PI*2);
        shopper.position.y=.085+.012*Math.abs(Math.sin(phase*Math.PI*8));
        nearCounter=shopper.position.x>-.06;
      }
      scanLight.material.emissive.setHex(nearCounter ? 0xc91324 : 0x25090b);
      // The plate travels between the kitchen opening and the service edge.
      dish.position.set(3.13,1.215,.86+.64*(.5-.5*Math.cos(phase*Math.PI*2)));
      const view=this.dataset.view;
      let zoom=1;
      scooter.visible=view!=='market'&&view!=='cafe';
      if(view==='market'){
        target.set(.8,1.22,1.2);zoom=3.5;
      }else if(view==='cafe'){
        target.set(3.13,1.40,.96);zoom=2.55;
      }else if(view==='rider'){
        target.set(x,.85,z);zoom=3;
      }else{
        target.set(0,1.15,.75);
      }
      const blend=motion.matches ? 1 : 1-Math.exp(-5*delta);
      focus.lerp(target,blend);
      camera.zoom=T.MathUtils.lerp(camera.zoom,zoom,blend);
      camera.position.copy(focus).add(cameraOffset);
      camera.lookAt(focus);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
      if(!pending.size)this.classList.add('ready');
      if(visible&&!motion.matches)frame=requestAnimationFrame(draw);
    };
    const refresh=()=>{cancelAnimationFrame(frame);last=0;if(visible)frame=requestAnimationFrame(draw);};
    const resize=new ResizeObserver(()=>{
      const {width,height}=this.getBoundingClientRect();
      if(!height||!width)return;
      const aspect=width/height,half=Math.max(3.65,7.35/aspect);
      Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
      camera.updateProjectionMatrix();renderer.setSize(width,height,false);refresh();
    });
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
    const viewChanges=new MutationObserver(refresh);
    viewChanges.observe(this,{attributes:true,attributeFilter:['data-view']});
    const onAsset=e=>{if(e.name)pending.delete(e.name);refresh();};scene.addEventListener('assetready',onAsset);observer.observe(this);resize.observe(this);motion.addEventListener('change',refresh);
    this.cleanup=()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();viewChanges.disconnect();motion.removeEventListener('change',refresh);
      const materials=new Set();scene.traverse(obj=>{obj.geometry?.dispose();if(obj.material)materials.add(obj.material);});
      materials.forEach(material=>{material.map?.dispose();material.dispose();});textures.forEach(texture=>texture.dispose());scene.removeEventListener('assetready',onAsset);clearTimeout(failSafe);sun.shadow.dispose();renderer.dispose();renderer.domElement.remove();this.classList.remove('ready');};
  }
  disconnectedCallback(){this.cleanup?.();}
}
if(!customElements.get('soqive-market'))customElements.define('soqive-market',MarketScene);
