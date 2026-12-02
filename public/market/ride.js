import * as T from './three.module.min.js';
import { GLTFLoader } from './GLTFLoader.js';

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
  ctx.fillStyle=ivory;ctx.font='bold 89px Georgia';ctx.textAlign='center';ctx.fillText('MART',384,93);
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
  // Each planter gets a simple built tree; a real tree model replaces the crown once it loads.
  const trees=[];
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
    const crown=new T.Group();scene.add(crown);
    // Tapered, slightly leaning trunk with a root flare and forked branches.
    const trunk=drum(crown,x,1.38,z,.085,.15,1.42,'#8a5b3a');trunk.rotation.z=.05;
    drum(crown,x,.76,z,.2,.12,.12,'#8a5b3a');
    for(const [dx,dz,tilt,len] of [[.28,.02,-.78,.78],[-.26,-.1,.72,.7],[.04,.26,-.6,.6]]){
      const b=drum(crown,x+dx*.5,2.05,z+dz*.5,.035,.06,len,'#8a5b3a');
      if(dz>.2)b.rotation.x=tilt;else b.rotation.z=tilt;
    }
    // Layered canopy: clustered lobes in several greens, with lighter tips on top.
    const greens=['#3f6d46','#548454','#5f8f55','#729664','#86a96b'];
    const lobes=[[0,2.15,0,.66],[.5,2.0,.12,.46],[-.5,2.02,-.1,.48],[.12,2.0,.5,.44],[-.1,2.1,-.5,.46],[.3,2.62,.1,.46],[-.28,2.6,-.12,.42],[0,2.95,0,.34]];
    lobes.forEach(([dx,dy,dz,rad],k)=>{
      const lobe=orb(crown,x+dx,dy,z+dz,rad,greens[(k+Math.floor(seed))%greens.length]);
      lobe.scale.set(1,.82+rand()*.12,1);
    });
    for(let i=0;i<(blossom?16:7);i++){
      const a=rand()*Math.PI*2,h=2.05+rand()*.95,rad=.5+rand()*.25;
      orb(crown,x+Math.cos(a)*rad,h,z+Math.sin(a)*rad,blossom?.05:.07,blossom?(i%3?'#e9a3b5':'#f6d3da'):'#9bbb7c');
    }
    trees.push({crown,x,z,blossom});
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
  cafeContext.fillText('RESTAURANT',384,88);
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
  // Shop checkout: counter with a scanner bed, POS touchscreen, card terminal, receipt
  // printer, hand scanner and a cash drawer. The screen, receipt and drawer follow the sale.
  box(scene,.73,.52,1.28,1.17,.86,.53,wood);
  box(scene,.73,.98,1.28,1.25,.09,.64,ivory);
  box(scene,.73,.938,1.6,1.25,.014,.02,'#d9c7a6');
  box(scene,.68,1.04,1.33,.32,.045,.40,dark);
  box(scene,.68,1.064,1.33,.27,.004,.34,'#5c5a60');
  const scanLight=box(scene,.68,1.067,1.33,.045,.014,.36,'#ee4b53');
  // Produce waiting on the counter, then bagged after scanning.
  const produce=[];
  [['#d9533b',.2],['#789545',.09],['#e9a436',.15]].forEach(([c,dz],i)=>{
    const item=orb(scene,.3+i*.08,1.1,1.42-dz,.065,c);item.userData.home=item.position.clone();produce.push(item);
  });
  const bag=new T.Group();bag.position.set(1.18,1.03,1.43);scene.add(bag);
  box(bag,0,.1,0,.2,.22,.14,'#e7d2a8');box(bag,0,.215,0,.2,.012,.14,'#cdb488');
  // POS terminal: weighted base, neck and a tilted touchscreen showing the live sale.
  box(scene,1.12,1.05,1.08,.4,.03,.3,dark);
  box(scene,1.12,1.18,1.07,.07,.25,.06,dark);
  const posCanvas=document.createElement('canvas');
  posCanvas.width=512;posCanvas.height=352;
  const pc=posCanvas.getContext('2d');
  const SALE=[['Tomatoes','1 kg',240],['Fresh greens','2',180],['Seasonal fruit','1.5 kg',420]];
  function drawPos(lines,paid){
    pc.fillStyle='#f7f3f4';pc.fillRect(0,0,512,352);
    pc.fillStyle='#580b23';pc.fillRect(0,0,512,54);
    pc.fillStyle='#fff';pc.font='bold 28px sans-serif';pc.textAlign='left';pc.fillText(paid?'Paid':'New sale',20,37);
    pc.font='22px sans-serif';pc.textAlign='right';pc.fillText('Counter 1 · 18:42',492,36);
    pc.fillStyle='#2a2326';
    let total=0;
    SALE.slice(0,lines).forEach(([n,q,a],i)=>{
      const y=96+i*46;total+=a;
      pc.textAlign='left';pc.font='24px sans-serif';pc.fillText(`${n}  ${q}`,20,y);
      pc.textAlign='right';pc.fillText(`Rs ${a}`,492,y);
      pc.fillStyle='#ddd2d6';pc.fillRect(20,y+14,472,2);pc.fillStyle='#2a2326';
    });
    if(!lines){pc.fillStyle='#9a8d91';pc.textAlign='center';pc.font='italic 24px sans-serif';pc.fillText('Scan an item to start',256,150);pc.fillStyle='#2a2326';}
    pc.textAlign='left';pc.font='bold 30px sans-serif';pc.fillText('Total',20,258);
    pc.textAlign='right';pc.fillText(`Rs ${total}`,492,258);
    pc.fillStyle=paid?'#2f8f5b':lines?'#580b23':'#c9bcc0';pc.beginPath();pc.roundRect(20,280,472,54,10);pc.fill();
    pc.fillStyle='#fff';pc.textAlign='center';pc.font='bold 28px sans-serif';pc.fillText(paid?'✓ Card approved':`Charge Rs ${total}`,256,317);
    posMap.needsUpdate=true;
  }
  const posMap=new T.CanvasTexture(posCanvas);
  posMap.colorSpace=T.SRGBColorSpace;posMap.anisotropy=4;
  drawPos(0,false);
  const posUnit=new T.Group();posUnit.position.set(1.12,1.48,1.06);posUnit.rotation.x=-.22;scene.add(posUnit);
  box(posUnit,0,0,0,.62,.45,.04,dark);
  box(posUnit,0,-.215,.012,.6,.02,.03,'#2c2b2e');
  const posScreen=new T.Mesh(new T.PlaneGeometry(.55,.378),new T.MeshBasicMaterial({map:posMap}));
  posScreen.position.z=.022;posUnit.add(posScreen);
  // Card terminal with a keypad and a small screen that turns green when the card is approved.
  const cardUnit=new T.Group();cardUnit.position.set(1.0,1.04,1.43);cardUnit.rotation.set(-.35,-.35,0);scene.add(cardUnit);
  box(cardUnit,0,.05,0,.12,.1,.2,'#2e2d31');
  for(let r=0;r<3;r++)for(let c=0;c<3;c++)box(cardUnit,-.03+c*.03,.103,.0+r*.03,.022,.006,.022,'#cfcfd4');
  const cardScreen=box(cardUnit,0,.103,-.06,.09,.006,.05,'#3a5a7a');
  box(cardUnit,0,.06,.105,.06,.02,.01,'#6b6a70');
  // Corded hand scanner resting in its cradle.
  const gun=new T.Group();gun.position.set(.27,1.1,1.16);gun.rotation.set(0,.5,-.5);scene.add(gun);
  box(gun,0,0,0,.06,.16,.05,'#3b3a3e');box(gun,.04,.08,0,.12,.05,.06,'#3b3a3e');box(gun,.1,.08,0,.01,.035,.045,'#e53b44');
  // Receipt printer: the paper grows while it prints and is torn off after the sale.
  box(scene,.38,1.1,1.0,.26,.12,.2,dark);
  box(scene,.38,1.16,.97,.18,.01,.05,'#1c1b1e');
  const paper=box(scene,.38,1.2,1.0,.16,.14,.012,'#fffdf4');paper.rotation.x=-.25;
  paper.geometry.translate(0,.07,0);paper.position.y=1.13;paper.scale.y=.15;
  // Cash drawer slides out of the counter front when the sale completes.
  const drawer=new T.Group();drawer.position.set(.73,.78,1.552);scene.add(drawer);
  box(drawer,0,0,0,.82,.13,.02,'#3b3a3d');
  box(drawer,0,0,.016,.22,.03,.014,'#d8a673');
  box(drawer,0,.02,-.2,.78,.06,.38,'#2d2c30');
  for(let i=0;i<4;i++)box(drawer,-.27+i*.18,.06,-.2,.14,.02,.3,['#7fa66c','#c9a46a','#8bb0c9','#b78ca6'][i]);
  const pos={draw:drawPos,paper,drawer,cardScreen,produce,bag,state:''};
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
  // Built rider (fallback until the character model loads).
  const riderParts=new T.Group();scooter.add(riderParts);
  function limb(from,to,r,color){
    const start=new T.Vector3(...from), end=new T.Vector3(...to);
    const center=start.clone().lerp(end,.5);
    const segment=drum(riderParts,center.x,center.y,center.z,r,r,start.distanceTo(end),color);
    segment.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
  }
  // Rider: relaxed seated posture, hands on the grips, feet on the floorboard.
  const skin='#b77f61', jacket='#73334a', denim='#39474d';
  orb(riderParts,.26,.86,0,.14,denim).scale.set(1.05,.8,1.3);
  const torso=orb(riderParts,.17,1.08,0,.2,jacket);torso.scale.set(.62,1.15,.95);torso.rotation.z=.12;
  limb([.07,1.3,0],[.06,1.37,0],.045,skin);
  orb(riderParts,.05,1.46,0,.1,skin);
  const helmet=mesh(riderParts,new T.SphereGeometry(.14,24,14,0,Math.PI*2,0,Math.PI*.63),wine,.06,1.48,0);
  helmet.rotation.z=.12;
  // Face (the bike faces -x): eyes, brows, nose and mouth under the helmet peak.
  for(const side of [-1,1]){
    orb(riderParts,-.042,1.475,side*.036,.014,'#1d1513');
    box(riderParts,-.05,1.502,side*.036,.012,.008,.03,'#3a241c');
    orb(riderParts,.03,1.46,side*.098,.022,skin).scale.set(.6,1,.5);
  }
  orb(riderParts,-.1,1.455,0,.02,skin).scale.set(1,.9,.8);
  box(riderParts,-.088,1.422,0,.008,.009,.045,'#7c3a30');
  box(riderParts,-.085,1.545,0,.07,.016,.22,seatDark).rotation.z=-.18;
  for(const side of [-1,1]){
    const z=side*.11;
    limb([.26,.84,z],[-.1,.8,z*1.25],.07,denim);
    limb([-.1,.8,z*1.25],[-.2,.42,z*1.25],.058,denim);
    box(riderParts,-.24,.345,z*1.25,.25,.08,.11,seatDark);
    const sz=side*.18;
    limb([.07,1.24,sz],[-.12,1.0,side*.24],.052,jacket);
    limb([-.12,1.0,side*.24],[-.36,.92,side*.28],.045,jacket);
    orb(riderParts,-.37,.92,side*.28,.05,seatDark);
  }
  return {scooter,riderParts,wheels,shopper,dish,scanLight,trees,pos,textures:[label,cafeSign,logo,ticketMap,posMap]};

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
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.localClippingEnabled=true;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    const {scooter,riderParts,wheels,shopper,dish,scanLight,trees,pos,textures}=buildMarket(scene);
    this.append(renderer.domElement);
    // Hold the canvas back until the logo and walking men are loaded; no placeholder image is shown.
    const pending=new Set(['logo','model','trees']);
    const walkers=[], extras=[], sways=[];
    // People: CC0 "Scitizia" characters (kayquer/scitizia-pessoas-64) with painted faces and
    // clothes and their own clips (andar = walk, parado = idle, acenar = wave, sentar = sit).
    // Shoppers stroll the whole pavement, fade in and out at the street ends and stop once: one
    // to pay at the till, one at the café. Both share one cycle, half a cycle apart.
    // People and the scooter are cut cleanly at the ends of the street (like a cutaway model), so
    // they walk in from beyond the board instead of fading, which flickered with transparency.
    const BOARD=6.08, EDGE=6.75, CYCLE=22;
    const CLIP=[new T.Plane(new T.Vector3(1,0,0),BOARD),new T.Plane(new T.Vector3(-1,0,0),BOARD)];
    const loader=new GLTFLoader();
    const person=(file,height)=>new Promise(resolve=>loader.load(file,gltf=>{
      const model=gltf.scene;
      // Skinned bounds are unreliable before the first pose; the bind-pose geometry is in metres.
      let tall=0;
      model.traverse(o=>{if(o.isMesh){o.geometry.computeBoundingBox();tall=Math.max(tall,o.geometry.boundingBox.max.y-o.geometry.boundingBox.min.y);}});
      model.scale.setScalar(height/(tall>.5&&tall<3?tall:1.7));
      const mats=[];
      model.traverse(o=>{
        if(!o.isMesh)return;
        o.castShadow=true;o.frustumCulled=false;
        o.material=o.material.clone();o.material.clippingPlanes=CLIP;o.material.clipShadows=true;
        if(o.material.map){o.material.map.magFilter=T.NearestFilter;o.material.map.colorSpace=T.SRGBColorSpace;}
        mats.push(o.material);
      });
      const root=new T.Group();root.add(model);scene.add(root);
      const mixer=new T.AnimationMixer(model);
      const clip=name=>{const c=gltf.animations.find(a=>a.name===name);return c?mixer.clipAction(c):null;};
      resolve({root,mixer,mats,clip,yaw:Math.PI/2});
    },undefined,()=>resolve(null)));
    const people=Promise.all([
      person('/market/people/lucia.glb',1.5),
      person('/market/people/ines.glb',1.48),
      person('/market/people/bento.glb',1.52),
      person('/market/people/guest.glb',1.5),
      person('/market/people/rider.glb',1.5),
    ]).then(([a,b,cashier,guest,rider])=>{
      const lanes=[
        {who:a,z:1.63,speed:.8,stopAt:.66,pause:5.2,face:Math.PI,offset:0,till:true},
        {who:b,z:1.68,speed:.8,stopAt:3.05,pause:2.6,face:Math.PI,offset:CYCLE/2},
      ];
      for(const l of lanes){
        if(!l.who)continue;
        const walk=l.who.clip('andar'),idle=l.who.clip('parado');
        walk?.play();idle?.play();if(idle)idle.weight=0;
        l.who.root.position.set(-EDGE,.085,l.z);
        walkers.push({...l,...l.who,walk,idle});
      }
      if(cashier){
        cashier.root.position.set(.62,.085,.8);cashier.root.rotation.y=0;
        const idle=cashier.clip('parado'),wave=cashier.clip('acenar');
        idle?.play();wave?.play();if(wave)wave.weight=0;
        extras.push({...cashier,idle,wave,role:'cashier'});
      }
      if(guest){
        guest.root.position.set(1.7,.085,1.17);guest.root.rotation.y=Math.PI/2;
        guest.clip('sentar')?.play();
        extras.push({...guest,role:'guest'});
      }
      if(rider){
        // Seated on the scooter, facing its front (-x); hips on the saddle.
        scene.remove(rider.root);scooter.add(rider.root);
        rider.root.position.set(.08,.3,0);rider.root.rotation.y=-Math.PI/2;
        rider.clip('sentar')?.play();
        riderParts.visible=false;
        extras.push({...rider,role:'rider'});
      }
      if(walkers.length)shopper.visible=false;
    });
    people.finally(()=>scene.dispatchEvent({type:'assetready',name:'model'}));
    // Trees: CC0 Quaternius "Ultimate Nature" models replace the built crowns in the planters.
    const treeFiles=['/market/trees/common.glb','/market/trees/leafy.glb'];
    const TINT=[new T.Color('#5f9a4f'),new T.Color('#7aa85a')];
    Promise.all(trees.map((t,i)=>new Promise(resolve=>loader.load(treeFiles[i%treeFiles.length],gltf=>{
      const model=gltf.scene;
      const b3=new T.Box3().setFromObject(model);
      const h=b3.max.y-b3.min.y;model.scale.setScalar(2.4/Math.max(.01,h));
      const b4=new T.Box3().setFromObject(model);
      model.position.set(t.x-(b4.max.x+b4.min.x)/2,.7-b4.min.y,t.z-(b4.max.z+b4.min.z)/2);
      model.rotation.y=i*1.3;
      model.traverse(o=>{if(!o.isMesh)return;o.castShadow=o.receiveShadow=true;
        const leaf=/green/i.test(o.material?.name??'');
        o.material=new T.MeshStandardMaterial({color:leaf?TINT[i%2]:new T.Color('#7a5236'),roughness:.85,flatShading:true});});
      // Sway around the trunk base: wrap in a pivot at the planter.
      const pivot=new T.Group();pivot.position.set(t.x,.7,t.z);model.position.sub(pivot.position);pivot.add(model);
      scene.remove(t.crown);scene.add(pivot);sways.push({pivot,phase:i*2.1});resolve();
    },undefined,()=>resolve())))).finally(()=>scene.dispatchEvent({type:'assetready',name:'trees'}));
    const failSafe=setTimeout(()=>{pending.clear();refresh();},6000);
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,elapsed=0,last=0,visible=false;
    const focus=new T.Vector3(0,1.15,.75);
    const target=new T.Vector3();
    const cameraOffset=new T.Vector3(5.2,4.55,13.25);
    const offset=new T.Vector3();
    const UP=new T.Vector3(0,1,0);
    // Pointer orbit: the camera swings gently around the street as the pointer moves.
    let yaw=0,yawTarget=0,lift=0,liftTarget=0;
    const onPointer=e=>{
      if(e.pointerType==='touch')return;
      const r=this.getBoundingClientRect();
      yawTarget=((e.clientX-r.left)/r.width-.5)*-.55;
      liftTarget=((e.clientY-r.top)/r.height-.5)*-1.6;
      refresh();
    };
    const onLeave=()=>{yawTarget=0;liftTarget=0;refresh();};
    this.addEventListener('pointermove',onPointer);this.addEventListener('pointerleave',onLeave);
    // Scooter materials are shared with the street, so give it its own copies to fade.
    const scooterMats=[];
    scooter.traverse(o=>{if(o.isMesh){o.material=o.material.clone();o.material.clippingPlanes=CLIP;o.material.clipShadows=true;scooterMats.push(o.material);}});
    // Delivery run: enters from the right, brakes at the café for a pickup, pulls away to the left.
    const RIDE={from:7.2,stop:3.1,to:-7.2,lane:2.42,cruise:1.7,brake:2.2,wait:1.8,gap:2.5};
    const approach=(RIDE.from-RIDE.stop-RIDE.brake)/RIDE.cruise, brakeT=2*RIDE.brake/RIDE.cruise;
    const leave=(RIDE.stop-RIDE.to)/RIDE.cruise+1.2;
    const rideCycle=approach+brakeT+RIDE.wait+leave+RIDE.gap;
    const rideAt=t=>{
      if(t<approach)return RIDE.from-RIDE.cruise*t;
      t-=approach;
      if(t<brakeT){const u=t/brakeT;return RIDE.from-RIDE.cruise*approach-RIDE.brake*(2*u-u*u);}
      t-=brakeT;
      if(t<RIDE.wait)return RIDE.stop;
      t-=RIDE.wait;
      const accel=1.2;
      if(t<accel)return RIDE.stop-RIDE.cruise*t*t/(2*accel);
      return RIDE.stop-RIDE.cruise*accel/2-RIDE.cruise*(t-accel);
    };
    const onBoard=(x,half)=>Math.abs(x)-half<BOARD;
    let travelled=0,prevX=RIDE.from;
    const draw=(now)=>{
      frame=0;
      const delta=last ? Math.min(now-last,64)*.001 : 1/60;
      elapsed+=delta;
      last=now;
      const still=motion.matches;
      const rt=still ? approach+brakeT+.5 : elapsed%rideCycle;
      const x=Math.max(RIDE.to,rideAt(rt)),z=RIDE.lane;
      travelled+=Math.abs(x-prevX);prevX=x;
      scooter.position.set(x,.05,z);
      scooter.rotation.y=0;
      wheels.forEach(w=>w.rotation.z=travelled/.2);
      const sf=onBoard(x,1)?1:0;scooter.visible=sf>0;
      const phase=still ? .5 : (elapsed%4)/4;
      let nearCounter=false;
      let sale=-1;
      if(walkers.length){
        walkers.forEach((w)=>{
          const walk1=(w.stopAt+EDGE)/w.speed;
          const t=still ? walk1+w.pause*.7 : (elapsed+w.offset)%CYCLE;
          let px,want=Math.PI/2,moving=true;
          if(t<walk1)px=-EDGE+w.speed*t;
          else if(t<walk1+w.pause){px=w.stopAt;moving=false;want=w.face;if(w.till)sale=(t-walk1)/w.pause;}
          else px=Math.min(EDGE,w.stopAt+w.speed*(t-walk1-w.pause));
          w.root.position.x=px;
          // Turn toward the counter while stopped, then back along the street.
          w.yaw+=Math.atan2(Math.sin(want-w.yaw),Math.cos(want-w.yaw))*Math.min(1,delta*5);
          w.root.rotation.y=w.yaw;
          w.root.visible=onBoard(px,.4);
          // Blend walk and idle so stopping and starting look natural.
          const k=Math.min(1,delta*6),goal=moving?1:0;
          if(w.walk){w.walk.weight+=(goal-w.walk.weight)*k;w.walk.timeScale=w.speed/(1.37*w.root.children[0].scale.x);}
          if(w.idle)w.idle.weight+=((1-goal)-w.idle.weight)*k;
          if(!still)w.mixer.update(delta);
          if(w.till&&!moving)nearCounter=true;
        });
      }else{
        shopper.position.x=-.22-.22*Math.cos(phase*Math.PI*2);
        shopper.position.y=.085+.012*Math.abs(Math.sin(phase*Math.PI*8));
        nearCounter=shopper.position.x>-.06;
      }
      // The scanner flashes while a shopper is at the till.
      const blink=nearCounter&&Math.sin(elapsed*14)>0;
      scanLight.material.emissive.setHex(blink ? 0xff2436 : nearCounter ? 0x8a0b18 : 0x25090b);
      // The sale at the till: items scan onto the screen, the card is approved, the receipt
      // prints, the drawer opens and the cashier waves goodbye.
      const lines=sale<0?0:sale<.12?0:sale<.28?1:sale<.44?2:3, paid=sale>=.58;
      const state=`${lines}${paid}`;
      if(state!==pos.state){pos.state=state;pos.draw(lines,paid);}
      pos.produce.forEach((item,i)=>{item.visible=lines<=i;});
      pos.cardScreen.material.emissive?.setHex(paid?0x2f8f5b:0x10202c);
      pos.paper.scale.y=paid?T.MathUtils.clamp(.15+(sale-.58)*4,.15,1):.15;
      const drawerOpen=paid&&sale<.9;
      pos.drawer.position.z+=((drawerOpen?1.84:1.552)-pos.drawer.position.z)*Math.min(1,delta*6);
      extras.forEach(x=>{
        if(x.role==='cashier'&&x.wave&&x.idle){
          const waving=paid&&sale>.7?1:0;
          x.wave.weight+=(waving-x.wave.weight)*Math.min(1,delta*5);x.idle.weight=1-x.wave.weight;
        }
        if(!still)x.mixer.update(delta);
      });
      if(!still)sways.forEach(s=>{s.pivot.rotation.z=Math.sin(elapsed*.9+s.phase)*.018;s.pivot.rotation.x=Math.sin(elapsed*.7+s.phase*1.3)*.012;});
      // The plate travels between the kitchen opening and the service edge.
      dish.position.set(3.13,1.215,.86+.64*(.5-.5*Math.cos(phase*Math.PI*2)));
      const view=this.dataset.view;
      let zoom=1;
      if(view==='market'){
        target.set(.8,1.22,1.2);zoom=3.2;
      }else if(view==='cafe'){
        target.set(3.13,1.40,.96);zoom=2.55;
      }else if(view==='rider'){
        // Follow the scooter while it is on the street; between runs wait at the café pickup.
        target.set(Math.abs(x)<5.4?T.MathUtils.clamp(x,-4.6,4.6):RIDE.stop,.85,z);zoom=2.6;
      }else{
        target.set(0,1.15,.75);
      }
      const blend=still ? 1 : 1-Math.exp(-5*delta);
      focus.lerp(target,blend);
      yaw+=(yawTarget-yaw)*Math.min(1,delta*4);lift+=(liftTarget-lift)*Math.min(1,delta*4);
      camera.zoom=T.MathUtils.lerp(camera.zoom,zoom,blend);
      offset.copy(cameraOffset).applyAxisAngle(UP,yaw);offset.y+=lift;
      camera.position.copy(focus).add(offset);
      camera.lookAt(focus);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
      if(!pending.size)this.classList.add('ready');
      const settling=Math.abs(yawTarget-yaw)>.002||Math.abs(liftTarget-lift)>.002;
      if(visible&&(!still||settling))frame=requestAnimationFrame(draw);
    };
    // Click a building (or the scooter) to fly the camera there.
    const anchors=[['market',new T.Vector3(-.65,1.4,.6)],['cafe',new T.Vector3(3.03,1.6,.6)]];
    const probe=new T.Vector3();
    const onClick=e=>{
      const r=this.getBoundingClientRect();
      const px=e.clientX-r.left,py=e.clientY-r.top;
      const spots=[...anchors,['rider',scooter.visible?scooter.position.clone().setY(.8):null]].filter(a=>a[1]);
      let best=null,bestD=Infinity;
      for(const [name,at] of spots){
        probe.copy(at).project(camera);
        const sx=(probe.x+1)/2*r.width,sy=(1-probe.y)/2*r.height;
        const d=Math.hypot(sx-px,sy-py);
        if(d<bestD){bestD=d;best=name;}
      }
      const next=bestD<Math.max(90,r.width*.12)&&best!==this.dataset.view?best:'street';
      this.dispatchEvent(new CustomEvent('tourpick',{detail:next,bubbles:true}));
    };
    this.addEventListener('click',onClick);
    const refresh=()=>{cancelAnimationFrame(frame);last=0;if(visible)frame=requestAnimationFrame(draw);};
    const resize=new ResizeObserver(()=>{
      const {width,height}=this.getBoundingClientRect();
      if(!height||!width)return;
      const aspect=width/height,half=Math.max(3.65,7.35/aspect);
      Object.assign(camera,{left:-half*aspect,right:half*aspect,top:half,bottom:-half});
      camera.updateProjectionMatrix();renderer.setSize(width,height,false);refresh();
    });
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;refresh();});
    const viewChanges=new MutationObserver(()=>{
      const rt=elapsed%rideCycle;
      if(this.dataset.view==='rider'&&rt>approach+brakeT+RIDE.wait+leave-.5)elapsed+=rideCycle-rt+approach*.55;
      refresh();
    });
    viewChanges.observe(this,{attributes:true,attributeFilter:['data-view']});
    const onAsset=e=>{if(e.name)pending.delete(e.name);refresh();};scene.addEventListener('assetready',onAsset);observer.observe(this);resize.observe(this);motion.addEventListener('change',refresh);
    this.cleanup=()=>{cancelAnimationFrame(frame);this.removeEventListener('pointermove',onPointer);this.removeEventListener('pointerleave',onLeave);this.removeEventListener('click',onClick);observer.disconnect();resize.disconnect();viewChanges.disconnect();motion.removeEventListener('change',refresh);
      const materials=new Set();scene.traverse(obj=>{obj.geometry?.dispose();if(obj.material)materials.add(obj.material);});
      materials.forEach(material=>{material.map?.dispose();material.dispose();});textures.forEach(texture=>texture.dispose());scene.removeEventListener('assetready',onAsset);clearTimeout(failSafe);sun.shadow.dispose();renderer.dispose();renderer.domElement.remove();this.classList.remove('ready');};
  }
  disconnectedCallback(){this.cleanup?.();}
}
if(!customElements.get('soqive-market'))customElements.define('soqive-market',MarketScene);
