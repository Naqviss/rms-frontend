import * as T from './three.module.min.js';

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
  function tree(x,z){
    drum(scene,x,.4,z,.42,.31,.62,'#b96745');
    drum(scene,x,1.14,z,.11,.13,1.22,wood);
    orb(scene,x,2,z,.7,green);
    orb(scene,x+.31,2.33,z,.45,'#729664');
  }
  tree(-4.28,-1);tree(5.4,-1.75);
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
  // Add a curbside chalkboard and a chalk rail outside the market.
  const chalk=box(scene,1.09,.66,1.24,.55,.81,.075,'#34443d');
  chalk.rotation.z=-.06;
  for(const dx of [-.3,.3]) box(scene,1.09+dx,.59,1.24,.055,1.02,.09,wood);
  box(scene,1.09,1.08,1.24,.66,.055,.095,wood);
  for(let i=0;i<4;i++) box(scene,1.09,.89-i*.12,1.288,.34-i*.041,.018,.005,ivory);
  const scooter=new T.Group();scene.add(scooter);
  const wheels=[];
  for(const x of [-.66,.68]){
    const wheel=new T.Group();scooter.add(wheel);wheel.position.set(x,.39,0);
    const tire=drum(wheel,0,0,0,.31,.31,.19,dark);tire.rotation.x=Math.PI/2;
    const rim=drum(wheel,0,0,.105,.18,.18,.04,'#e2c5a2');rim.rotation.x=Math.PI/2;
    box(wheel,0,0,.135,.28,.035,.018,wood);wheels.push(wheel);
  }
  box(scooter,.02,.54,0,1.34,.15,.43,wine);
  orb(scooter,.42,.76,0,.41,wine).scale.set(1.25,.78,.7);
  box(scooter,.24,1,0,.76,.14,.44,dark);
  const fork=box(scooter,-.59,.9,0,.15,.99,.18,wine);fork.rotation.z=-.18;
  box(scooter,-.51,1.36,0,.16,.09,.61,dark);
  orb(scooter,-.62,1.29,.01,.14,ivory);
  box(scooter,.91,1.36,0,.85,.74,.72,ivory);
  box(scooter,.91,1.75,0,.9,.09,.77,wine);
  box(scooter,.91,1.02,0,.87,.09,.75,wine);
  // One shared, transparent brand texture for both box faces and the road.
  const logo=new T.TextureLoader().load('/market/soqive-decal.png',()=>scene.dispatchEvent({type:'assetready'}));
  logo.colorSpace=T.SRGBColorSpace;
  const decal=new T.MeshBasicMaterial({map:logo,transparent:true,depthWrite:false});
  for(const side of [-1,1]){
    const face=new T.Mesh(new T.PlaneGeometry(.79,.30),decal);
    face.position.set(.91,1.39,side*.366);face.rotation.y=side<0?Math.PI:0;
    scooter.add(face);
  }
  box(scene,2.15,.06,3.36,2.08,.012,.79,'#e7ded0');
  const stencil=new T.Mesh(new T.PlaneGeometry(1.92,.72),decal);
  stencil.rotation.x=-Math.PI/2;stencil.position.set(2.15,.073,3.36);scene.add(stencil);
  function limb(from,to,r,color){
    const start=new T.Vector3(...from), end=new T.Vector3(...to);
    const center=start.clone().lerp(end,.5);
    const segment=drum(scooter,center.x,center.y,center.z,r,r,start.distanceTo(end),color);
    segment.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());
  }
  const skin='#b77f61', uniform='#73334a', denim='#39474d';
  orb(scooter,.09,1.36,0,.35,uniform).scale.set(.82,1.2,.79);
  orb(scooter,-.025,1.88,0,.22,skin);
  const helmet=mesh(scooter,new T.SphereGeometry(.264,24,14,0,Math.PI*2,0,Math.PI*.63),wine,-.02,1.92,0);
  helmet.rotation.z=.13;
  box(scooter,-.21,1.97,0,.25,.05,.38,dark);
  for(const side of [-1,1]){
    const z=side*.19;
    limb([.11,1.15,z],[-.26,.94,z],.115,denim);
    limb([-.26,.94,z],[-.18,.64,z],.09,denim);
    box(scooter,-.23,.62,z,.29,.11,.15,dark);
    limb([.02,1.58,z],[-.19,1.34,z*1.24],.088,uniform);
    limb([-.19,1.34,z*1.24],[-.46,1.38,z*1.32],.066,skin);
    orb(scooter,-.46,1.38,z*1.32,.08,skin);
  }
  return {scooter,wheels,textures:[label,cafeSign,logo]};

}

class MarketScene extends HTMLElement {
  connectedCallback(){
    let renderer;
    try {renderer=new T.WebGLRenderer({alpha:true,antialias:true});} catch {return;}
    const scene=new T.Scene();
    const camera=new T.OrthographicCamera();
    camera.position.set(5.2,5.7,14);camera.lookAt(0,1.15,.75);
    scene.add(new T.HemisphereLight(0xfff6e4,0xf1cab7,2.4));
    const sun=new T.DirectionalLight(0xfff0d5,3);
    sun.position.set(-4,9,6);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);sun.shadow.normalBias=.025;scene.add(sun);
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));
    const {scooter,wheels,textures}=buildMarket(scene);
    this.append(renderer.domElement);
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
      scooter.position.set(x,-.028,z);
      scooter.rotation.y=-heading;
      wheels.forEach(w=>w.rotation.z=distance/.31);
      const view=this.dataset.view;
      let zoom=1;
      if(view==='market'){
        target.set(-.7,1.58,.33);zoom=1.65;
      }else if(view==='cafe'){
        target.set(3.03,1.74,.10);zoom=1.85;
      }else if(view==='rider'){
        target.set(x,1.03,z);zoom=2.45;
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
      this.classList.add('ready');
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
    scene.addEventListener('assetready',refresh);observer.observe(this);resize.observe(this);motion.addEventListener('change',refresh);
    this.cleanup=()=>{cancelAnimationFrame(frame);observer.disconnect();resize.disconnect();viewChanges.disconnect();motion.removeEventListener('change',refresh);
      const materials=new Set();scene.traverse(obj=>{obj.geometry?.dispose();if(obj.material)materials.add(obj.material);});
      materials.forEach(material=>material.dispose());textures.forEach(texture=>texture.dispose());scene.removeEventListener('assetready',refresh);sun.shadow.dispose();renderer.dispose();renderer.domElement.remove();this.classList.remove('ready');};
  }
  disconnectedCallback(){this.cleanup?.();}
}
if(!customElements.get('soqive-market'))customElements.define('soqive-market',MarketScene);
