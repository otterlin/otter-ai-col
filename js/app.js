import { attachPapercraftMode } from './papercraft-3d.js?v=20261228-3';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
let data,THREE,OrbitControls, scene3d, camera, renderer, controls, islandGroups=[], reduced=localStorage.getItem('otter-motion')==='reduced', visited=new Set(JSON.parse(localStorage.getItem('otter-visited')||'[]')), filter='全部', activeId=null, sky='day';
let animHandles={waterMesh:null,foamRings:[],clouds:[],boat:null,birds:[],smokePuffs:[],atomRings:[],dataNodes:[],birdWings:[],printHead:null,obsDome:null,waterfalls:[],flagMesh:null,glowMats:[],lights:{},hoveredId:null};
const theme=localStorage.getItem('otter-theme')||'mint'; document.documentElement.dataset.theme=theme; $$('.theme-dot').forEach(b=>b.classList.toggle('active',b.dataset.themeChoice===theme));

async function init(){
  data=await (await fetch('./data/content.json?v=20261228-2')).json();
  renderList(); renderFilters(); updateProgress(); renderSources(); bindUI(); enhanceToolbar();
  try{await init3D()}catch(e){console.warn('WebGL fallback',e); $('#fallback').hidden=false}
  setMotion(reduced); tickClock(); setInterval(tickClock,1000);
}
function renderFilters(){const cats=['全部',...new Set(data.islands.map(x=>x.category))]; $('#filter-tabs').innerHTML=cats.map(c=>`<button class="${c===filter?'active':''}" data-filter="${c}">${c}</button>`).join(''); $$('#filter-tabs button').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;renderFilters();renderList()})}
function card(item,center=false){return `<article class="island-card ${center?'center-card':''}" tabindex="0" data-open-id="${item.id}"><span class="card-icon">${center?'◒':item.icon}</span><span class="card-number">${center?'中央':'0'+item.order}</span><h3>${item.name}</h3><p class="card-intro">${item.intro}</p><span class="card-meta">${center?`探索 ${data.islands.length} 座島嶼`:item.extra}</span><button class="card-open" aria-label="開啟${item.name}">→</button></article>`}
function renderList(){const q=($('#search-input')?.value||'').trim().toLowerCase(); const items=data.islands.filter(x=>(filter==='全部'||x.category===filter)&&(!q||JSON.stringify(x).toLowerCase().includes(q))); $('#island-list').innerHTML=card(data.center,true)+(items.length?items.map(x=>card(x)).join(''):`<p>找不到相關島嶼，換個關鍵字試試。</p>`); $$('[data-open-id]').forEach(el=>{el.onclick=()=>openPanel(el.dataset.openId);el.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openPanel(el.dataset.openId)}}})}

/* ---------- Deterministic Pseudo-Random Helper for Natural Sculpted Geometry ---------- */
function seededRand(seed){let s=seed%2147483647;if(s<=0)s+=2147483646;return()=>{s=(s*16807)%2147483647;return(s-1)/2147483646}}

function matStd(color,opts={}){return new THREE.MeshStandardMaterial({color,roughness:opts.roughness??0.82,metalness:opts.metalness??0.05,...opts})}
function makeMesh(geo,mat,cast=true,recv=true){const m=new THREE.Mesh(geo,mat);m.castShadow=cast;m.receiveShadow=recv;return m}
function box(color,w,h,d,opts={}){return makeMesh(new THREE.BoxGeometry(w,h,d),matStd(color,opts))}
function cone(color,r,h,radial=7,opts={}){return makeMesh(new THREE.ConeGeometry(r,h,radial),matStd(color,opts))}
function cyl(color,rt,rb,h,seg=12,opts={}){return makeMesh(new THREE.CylinderGeometry(rt,rb,h,seg),matStd(color,opts))}
function sphere(color,r,w=12,h=9,opts={}){return makeMesh(new THREE.SphereGeometry(r,w,h),matStd(color,opts))}

function glowWindowMat(hex=0xfff0b3){
  const m=new THREE.MeshStandardMaterial({color:hex,emissive:0xffb84d,emissiveIntensity:0.28,roughness:0.25,metalness:0.1});
  animHandles.glowMats.push(m);
  return m;
}

/* ---------- Organic Trees, Bushes, Rocks & Flowers ---------- */
function addPineTree(g,x,z,scale=1,seed=1){
  const r=seededRand(seed);
  const tg=new THREE.Group(); tg.position.set(x,0,z); tg.scale.setScalar(scale);
  const trunk=cyl(0x6e4a35,.045,.075,.38,6); trunk.position.y=.18; tg.add(trunk);
  const greens=[0x2c6e58,0x368368,0x439977];
  for(let k=0;k<3;k++){
    const c=cone(greens[k],.28-k*.065,.42-k*.05,7,{roughness:.9,flatShading:true});
    c.position.y=.42+k*.23; c.rotation.y=r()*Math.PI; tg.add(c);
  }
  g.add(tg);
}

function addBroadTree(g,x,z,scale=1,hue=0x4a9b68,seed=1){
  const r=seededRand(seed);
  const tg=new THREE.Group(); tg.position.set(x,0,z); tg.scale.setScalar(scale);
  const trunk=cyl(0x74503a,.05,.085,.42,6); trunk.position.y=.2; tg.add(trunk);
  const offsets=[[0,.56,0,.28],[.15,.48,.08,.2],[-.15,.5,-.06,.21],[.04,.64,-.11,.19]];
  offsets.forEach(([ox,oy,oz,rad],idx)=>{
    const puff=makeMesh(new THREE.DodecahedronGeometry(rad,1),matStd(idx%2?hue:0x5fb076,{roughness:.92,flatShading:true}));
    puff.position.set(ox,oy,oz); puff.scale.set(1+r()*.15,.88+r()*.15,1+r()*.15); tg.add(puff);
  });
  g.add(tg);
}

function addRock(g,x,y,z,s=.18,color=0x828f94,seed=1){
  const r=seededRand(seed);
  const m=makeMesh(new THREE.DodecahedronGeometry(s,0),matStd(color,{roughness:.95,flatShading:true}));
  m.position.set(x,y,z); m.scale.set(1+r()*.5,.65+r()*.4,1+r()*.45); m.rotation.set(r()*3,r()*3,r()*3);
  g.add(m);
}

function addFlowers(g,x,z,count=5,seed=7){
  const r=seededRand(seed);
  const palette=[0xf9a8d4,0xfde047,0xfb923c,0xe9d5ff,0xffffff];
  for(let k=0;k<count;k++){
    const f=sphere(palette[k%palette.length],.038,6,5,{roughness:.7});
    f.position.set(x+(r()-.5)*.38,.055,z+(r()-.5)*.38); f.castShadow=false; g.add(f);
  }
}

/* ---------- Sculpted Multi-Tiered Realistic Island Terrain ---------- */
function createIslandTerrain(g,size,grassColor,sandColor,cliffColor,seed){
  const r=seededRand(seed*97+13);

  // 1. Underwater translucent turquoise shoal shelf
  const shoal=makeMesh(new THREE.CylinderGeometry(size*1.26,size*1.4,.12,24),new THREE.MeshStandardMaterial({color:0x63d2c6,transparent:true,opacity:.38,roughness:.4}),false,true);
  shoal.position.y=-.43; g.add(shoal);

  // 2. Animated white seafoam shoreline rings
  const foamMat=new THREE.MeshBasicMaterial({color:0xf0fffc,transparent:true,opacity:.55,side:THREE.DoubleSide});
  const foam=new THREE.Mesh(new THREE.RingGeometry(size*1.04,size*1.16,32),foamMat);
  foam.rotation.x=-Math.PI/2; foam.position.y=-.34; g.add(foam);
  animHandles.foamRings.push({mesh:foam,mat:foamMat,phase:seed*1.1});

  // 3. Sculpted rocky cliff base (irregular vertex jitter for organic cliff facets)
  const cliffGeo=new THREE.CylinderGeometry(size*.99,size*.76,.62,14,2);
  const cp=cliffGeo.attributes.position;
  for(let k=0;k<cp.count;k++){
    const vx=cp.getX(k), vy=cp.getY(k), vz=cp.getZ(k);
    const rad=Math.hypot(vx,vz);
    if(rad>0.2){
      const jitter=1+(r()-.5)*.16*(vy<0?1.2:0.7);
      cp.setX(k,vx*jitter); cp.setZ(k,vz*jitter);
    }
  }
  cliffGeo.computeVertexNormals();
  const cliff=makeMesh(cliffGeo,matStd(cliffColor,{roughness:.94,flatShading:true}));
  cliff.position.y=-.36; g.add(cliff);

  // 4. Warm sandy shore rim
  const sandGeo=new THREE.CylinderGeometry(size*1.02,size*1.06,.14,18);
  const sp=sandGeo.attributes.position;
  for(let k=0;k<sp.count;k++){
    const vx=sp.getX(k), vz=sp.getZ(k);
    if(Math.hypot(vx,vz)>0.2){const j=1+(r()-.5)*.08; sp.setX(k,vx*j); sp.setZ(k,vz*j);}
  }
  sandGeo.computeVertexNormals();
  const sand=makeMesh(sandGeo,matStd(sandColor,{roughness:.92,flatShading:true}));
  sand.position.y=-.12; g.add(sand);

  // 5. Lush rolling meadow cap (slightly domed top)
  const topGeo=new THREE.CylinderGeometry(size*.93,size*.98,.18,18,2);
  const tp=topGeo.attributes.position;
  for(let k=0;k<tp.count;k++){
    const vx=tp.getX(k), vy=tp.getY(k), vz=tp.getZ(k);
    const dist=Math.hypot(vx,vz);
    if(vy>0.02){
      const dome=Math.max(0,(1-(dist/(size*.95))**2))*.09;
      tp.setY(k,vy+dome+(r()-.5)*.025);
    }
    if(dist>0.2){const j=1+(r()-.5)*.07; tp.setX(k,vx*j); tp.setZ(k,vz*j);}
  }
  topGeo.computeVertexNormals();
  const grass=makeMesh(topGeo,matStd(grassColor,{roughness:.88,flatShading:true}));
  grass.position.y=-.03; g.add(grass);

  // 6. Coastal boulders around perimeter
  for(let k=0;k<5;k++){
    const ang=k*(Math.PI*2/5)+r()*.7;
    addRock(g,Math.cos(ang)*size*.92,-.18,Math.sin(ang)*size*.92,.13+r()*.09,k%2?0x7d8a8e:0x978d7e,seed*10+k);
  }
}

/* ---------- Realistic Ocean, Clouds, Sailing Boat & Seabirds ---------- */
function buildEnvironment(){
  // Large animated ocean disc
  const oceanGeo=new THREE.CircleGeometry(22,64,0,Math.PI*2);
  oceanGeo.rotateX(-Math.PI/2);
  const pos=oceanGeo.attributes.position;
  const baseY=[];
  for(let k=0;k<pos.count;k++) baseY.push(pos.getY(k));
  const oceanMat=new THREE.MeshStandardMaterial({
    color:0x2f8f9d,roughness:0.22,metalness:0.18,flatShading:true
  });
  const ocean=new THREE.Mesh(oceanGeo,oceanMat);
  ocean.position.y=-.42; ocean.receiveShadow=true;
  scene3d.add(ocean);
  animHandles.waterMesh={mesh:ocean,baseY};

  // Deep seabed shadow disc beneath ocean for rich color depth
  const deep=new THREE.Mesh(new THREE.CircleGeometry(22.5,48),new THREE.MeshBasicMaterial({color:0x144957}));
  deep.rotation.x=-Math.PI/2; deep.position.y=-.65; scene3d.add(deep);

  // Floating sculpted clouds around the sky horizon
  const cloudMat=new THREE.MeshStandardMaterial({color:0xffffff,roughness:.95,transparent:true,opacity:.9});
  for(let c=0;c<7;c++){
    const cg=new THREE.Group();
    const ang=c*(Math.PI*2/7)+.4, rad=9.5+(c%3)*1.6, h=3.6+(c%2)*.9;
    [[0,0,0,.62],[.52,-.08,.12,.45],[-.48,-.06,-.08,.48],[.12,.22,-.1,.38]].forEach(([x,y,z,s])=>{
      const p=new THREE.Mesh(new THREE.DodecahedronGeometry(s,1),cloudMat);
      p.position.set(x,y,z); p.scale.set(1.2,.75,1); cg.add(p);
    });
    cg.position.set(Math.cos(ang)*rad,h,Math.sin(ang)*rad);
    scene3d.add(cg);
    animHandles.clouds.push({group:cg,ang,rad,h,speed:0.015+(c%3)*0.005});
  }

  // Cute sailing wooden boat cruising around the archipelago
  const boat=new THREE.Group();
  const hull=box(0x8c5332,.36,.14,.76,{roughness:.85}); hull.position.y=.04; boat.add(hull);
  const bow=cone(0x8c5332,.22,.28,4); bow.rotation.x=Math.PI/2; bow.position.set(0,.05,.48); boat.add(bow);
  const mast=cyl(0x5c3824,.02,.025,.72,6); mast.position.set(0,.42,.02); boat.add(mast);
  const sailGeo=new THREE.ConeGeometry(.32,.56,3);
  const sail=makeMesh(sailGeo,matStd(0xfff9eb,{roughness:.85}));
  sail.position.set(.04,.46,.12); sail.scale.set(.15,1,1); boat.add(sail);
  const flag=box(0xe46a5e,.03,.08,.16); flag.position.set(0,.76,-.06); boat.add(flag);
  boat.position.set(6.5,-.38,0);
  scene3d.add(boat);
  animHandles.boat=boat;

  // Soaring coastal seabirds
  const birdMat=matStd(0xffffff,{roughness:.7});
  for(let b=0;b<4;b++){
    const bg=new THREE.Group();
    const lw=box(0xffffff,.22,.025,.08); lw.position.x=-.11;
    const rw=box(0xffffff,.22,.025,.08); rw.position.x=.11;
    bg.add(lw,rw);
    scene3d.add(bg);
    animHandles.birds.push({group:bg,lw,rw,ang:b*1.6,rad:4.8+(b%2)*2.1,h:2.9+b*.28,speed:0.22+b*.04});
  }
}

/* ---------- Dynamic Day / Dusk / Night Atmospheric Lighting ---------- */
function applySkyLighting(mode){
  if(!scene3d||!animHandles.lights.sun)return;
  const {hemi,sun,rim}=animHandles.lights;
  const presets={
    day:  {hemiSky:0xeefaff,hemiGnd:0x3f6e68,hemiInt:1.35,sunCol:0xfff6e0,sunInt:2.35,sunPos:[-7,12,8],rimCol:0x7dd3fc,rimInt:.55,fog:0x9ad8cf,ocean:0x2f8f9d,glow:.22},
    dusk: {hemiSky:0xffcba4,hemiGnd:0x4b384c,hemiInt:1.15,sunCol:0xff8f4d,sunInt:2.1,sunPos:[-12,4.5,6],rimCol:0xf472b6,rimInt:.65,fog:0xd99b7c,ocean:0x2a5f78,glow:1.15},
    night:{hemiSky:0x334e7d,hemiGnd:0x101c2b,hemiInt:.85,sunCol:0x93c5fd,sunInt:1.15,sunPos:[6,11,-8],rimCol:0x38bdf8,rimInt:.6,fog:0x0f2035,ocean:0x12344d,glow:2.1}
  };
  const p=presets[mode]||presets.day;
  hemi.color.setHex(p.hemiSky); hemi.groundColor.setHex(p.hemiGnd); hemi.intensity=p.hemiInt;
  sun.color.setHex(p.sunCol); sun.intensity=p.sunInt; sun.position.set(...p.sunPos);
  rim.color.setHex(p.rimCol); rim.intensity=p.rimInt;
  if(scene3d.fog) scene3d.fog.color.setHex(p.fog);
  if(animHandles.waterMesh) animHandles.waterMesh.mesh.material.color.setHex(p.ocean);
  animHandles.glowMats.forEach(m=>{m.emissiveIntensity=p.glow});
}

async function init3D(){
  THREE=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js');
  ({OrbitControls}=await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js'));
  const host=$('#scene');
  scene3d=new THREE.Scene();
  scene3d.fog=new THREE.FogExp2(0x9ad8cf,0.022);

  const w=host.clientWidth, h=host.clientHeight;
  camera=new THREE.PerspectiveCamera(35,w/h,.1,120);
  camera.position.set(0,9.2,17.2);

  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.setSize(w,h);
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.08;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  host.appendChild(renderer.domElement);

  controls=new OrbitControls(camera,renderer.domElement);
  controls.enableDamping=true; controls.dampingFactor=.06;
  controls.minDistance=7.5; controls.maxDistance=26;
  controls.maxPolarAngle=Math.PI/2.18;
  controls.target.set(0,.2,0);

  // Studio-grade 3-point atmospheric lighting with crisp shadows
  const hemi=new THREE.HemisphereLight(0xeefaff,0x3f6e68,1.35);
  scene3d.add(hemi);
  const sun=new THREE.DirectionalLight(0xfff6e0,2.35);
  sun.position.set(-7,12,8);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  sun.shadow.camera.near=2; sun.shadow.camera.far=35;
  const d=10.5;
  sun.shadow.camera.left=-d; sun.shadow.camera.right=d; sun.shadow.camera.top=d; sun.shadow.camera.bottom=-d;
  sun.shadow.bias=-0.0005;
  scene3d.add(sun);
  const rim=new THREE.DirectionalLight(0x7dd3fc,.55);
  rim.position.set(9,5,-8);
  scene3d.add(rim);
  animHandles.lights={hemi,sun,rim};

  buildEnvironment();

  // 1 Center + 6 Outer Islands in balanced hexagonal archipelago
  const positions=[[0,0],[0,4.1],[-3.85,2.05],[3.85,2.05],[-3.85,-2.15],[3.85,-2.15],[0,-4.25]];
  const palettes=[
    {grass:0x6ab578,sand:0xeed39d,cliff:0x8e725c}, // 00 Center
    {grass:0x76bc73,sand:0xf0d7a2,cliff:0x967c62}, // 01 My Intro (Campus)
    {grass:0x58aa68,sand:0xe5cd95,cliff:0x7a6f64}, // 02 Nature Bio (Greenhouse)
    {grass:0x89b369,sand:0xeac98d,cliff:0x8a6d56}, // 03 Maker (Workshop)
    {grass:0x689e85,sand:0xe4cfa0,cliff:0x757688}, // 04 Gifted (Observatory)
    {grass:0x59a99d,sand:0xdfd6b0,cliff:0x677c85}, // 05 Digital SRL (AI Base)
    {grass:0x47b28f,sand:0xf2d99d,cliff:0x647a7d}  // 06 Science SRL Flagship Island
  ];

  const all=[data.center,...data.islands];
  all.forEach((item,i)=>{
    const g=new THREE.Group();
    const pos=positions[i]||[0,-4.25];
    g.position.set(pos[0],0,pos[1]);
    g.userData.id=item.id;
    const size=i===0?2.15:1.58;
    const pal=palettes[i]||palettes[6];
    createIslandTerrain(g,size,pal.grass,pal.sand,pal.cliff,i+1);
    addLandmark(g,i,size,item);
    addLabel(g,item,i===0?'中央':String(i).padStart(2,'0'));
    g.traverse(o=>{o.userData.id=item.id});
    scene3d.add(g);
    islandGroups.push(g);
  });

  applySkyLighting(sky);
  window.addEventListener('resize',resize);
  renderer.domElement.addEventListener('click',pick);
  renderer.domElement.addEventListener('pointermove',onHover);
  animate();
}

/* ---------- Bespoke Realistic 3D Landmarks for All 7 Islands ---------- */
function addLandmark(g,i,s,item){
  const winMat=glowWindowMat(0xfff0b5);

  if(i===0){
    // 00 中央廣場：水獺木屋工作室 + 石板廣場 + 冒煙煙囪 + 3D 水獺雕像
    const plaza=cyl(0xdccfb8,1.25,1.28,.045,20,{roughness:.95}); plaza.position.y=.07; plaza.castShadow=false; g.add(plaza);
    // Cabin timber body
    const cabin=box(0xf5e8cf,1.08,.76,.88,{roughness:.85}); cabin.position.set(0,.46,-.12); g.add(cabin);
    const beamMat=matStd(0x6d4731,{roughness:.85});
    [[-.54,.46,.32],[.54,.46,.32],[-.54,.46,-.56],[.54,.46,-.56]].forEach(([x,y,z])=>{
      const b=makeMesh(new THREE.BoxGeometry(.07,.78,.07),beamMat); b.position.set(x,y,z); g.add(b);
    });
    // Pitched terracotta roof
    const roof=cone(0xd9604d,.96,.58,4,{roughness:.78}); roof.rotation.y=Math.PI/4; roof.position.set(0,1.12,-.12); g.add(roof);
    // Warm brick chimney + rising smoke puffs
    const chim=box(0xa45444,.18,.52,.18); chim.position.set(.32,1.18,-.28); g.add(chim);
    for(let k=0;k<3;k++){
      const puff=makeMesh(new THREE.DodecahedronGeometry(.08+k*.02,1),new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.68,roughness:1}),false,false);
      puff.position.set(.32,1.52+k*.22,-.28); g.add(puff);
      animHandles.smokePuffs.push({mesh:puff,baseY:1.5,phase:k*2.1});
    }
    // Recessed glowing windows & door
    const door=box(0x7c4f35,.26,.44,.06); door.position.set(0,.3,.33); g.add(door);
    [-.34,.34].forEach(wx=>{const w=makeMesh(new THREE.BoxGeometry(.22,.22,.05),winMat,false,false); w.position.set(wx,.52,.33); g.add(w);});
    // Outdoor timber deck & sign
    const deck=box(0xc99c6b,.95,.07,.45); deck.position.set(0,.12,.54); g.add(deck);
    const lantern=makeMesh(new THREE.SphereGeometry(.065,8,6),glowWindowMat(0xffe082),false,false); lantern.position.set(.22,.6,.38); g.add(lantern);
    // Cute 3D Sculpted Otter Mascot Statue beside plaza
    const ot=new THREE.Group(); ot.position.set(-.68,.12,.68);
    const oBase=cyl(0xbdb4a4,.2,.24,.12,8); oBase.position.y=.06; ot.add(oBase);
    const oBody=cyl(0x2a8a74,.11,.15,.26,8); oBody.position.y=.24; ot.add(oBody);
    const oHead=sphere(0x9a694c,.13,10,8); oHead.position.y=.44; ot.add(oHead);
    [-.09,.09].forEach(ex=>{const ear=sphere(0x7a4d3b,.04,6,5); ear.position.set(ex,.54,0); ot.add(ear);});
    g.add(ot);
    addBroadTree(g,-1.28,-.45,.92,0x499b66,11); addPineTree(g,1.25,-.52,.88,12); addBroadTree(g,1.15,.58,.75,0x61b271,13);
    addFlowers(g,.65,.78,6,14); addFlowers(g,-1.05,.55,5,15);
    return;
  }

  if(i===1){
    // 01 我的介紹：大雅國中兩層樓紅瓦校園 + 飄揚校旗 + 錦鯉池與小紅橋
    const school=box(0xf9eed7,1.18,.78,.68,{roughness:.85}); school.position.set(-.12,.45,-.18); g.add(school);
    const roof=box(0xc95a49,1.28,.14,.78,{roughness:.8}); roof.position.set(-.12,.88,-.18); g.add(roof);
    const ridge=cone(0xd46755,.78,.32,4); ridge.rotation.y=Math.PI/4; ridge.scale.set(1.25,1,.85); ridge.position.set(-.12,1.1,-.18); g.add(ridge);
    // Classroom windows (2 stories × 3)
    for(let row=0;row<2;row++){
      for(let col=-1;col<=1;col++){
        const w=makeMesh(new THREE.BoxGeometry(.2,.16,.04),winMat,false,false);
        w.position.set(-.12+col*.34,.3+row*.3,.17); g.add(w);
      }
    }
    // Flagpole with animated waving pennant
    const pole=cyl(0xdbeafe,.018,.024,1.18,6,{metalness:.6,roughness:.3}); pole.position.set(.68,.62,.15); g.add(pole);
    const flag=makeMesh(new THREE.BoxGeometry(.32,.17,.02),matStd(0xe46a5e,{roughness:.7})); flag.position.set(.84,1.08,.15); g.add(flag);
    animHandles.flagMesh=flag;
    // Koi pond + lily pads + little arched wooden footbridge
    const pond=cyl(0x45b8c2,.42,.44,.04,18,{roughness:.2,metalness:.15}); pond.position.set(.48,.07,-.58); pond.castShadow=false; g.add(pond);
    [[-.12,.1],[.14,-.08]].forEach(([lx,lz])=>{const pad=cyl(0x3a945f,.08,.08,.02,10); pad.position.set(.48+lx,.1,-.58+lz); pad.castShadow=false; g.add(pad);});
    const fbridge=box(0xc85a48,.48,.05,.18); fbridge.position.set(.48,.14,-.58); g.add(fbridge);
    addBroadTree(g,-.88,.48,.82,0x499a62,21); addBroadTree(g,.85,.56,.7,0x5eb270,22); addPineTree(g,-.82,-.65,.78,23);
    addFlowers(g,-.2,.62,6,24);
    return;
  }

  if(i===2){
    // 02 自然教學：玻璃穹頂生態溫室 + 動態小瀑布與岩池 + 菜圃花田
    const baseWall=cyl(0xeae0c8,.66,.7,.26,12); baseWall.position.set(-.18,.18,-.08); g.add(baseWall);
    const glassMat=new THREE.MeshStandardMaterial({color:0xd8f8ff,emissive:0x1b5e57,emissiveIntensity:.18,transparent:true,opacity:.52,roughness:.12,metalness:.25});
    animHandles.glowMats.push(glassMat);
    const dome=makeMesh(new THREE.SphereGeometry(.64,14,10,0,Math.PI*2,0,Math.PI/2),glassMat,false,true);
    dome.position.set(-.18,.31,-.08); g.add(dome);
    // Greenhouse steel ribs
    for(let a=0;a<4;a++){
      const rib=makeMesh(new THREE.TorusGeometry(.64,.02,6,18,Math.PI),matStd(0x2a6f5e,{metalness:.4,roughness:.4}));
      rib.position.set(-.18,.31,-.08); rib.rotation.y=a*Math.PI/4; g.add(rib);
    }
    // Lush ferns visible inside greenhouse
    addPineTree(g,-.28,.02,.48,31); addBroadTree(g,-.05,-.18,.44,0x43b572,32);
    // Rocky hill + sparkling animated waterfall + emerald pool
    addRock(g,.65,.22,-.32,.36,0x7d8a8e,33); addRock(g,.82,.14,-.12,.25,0x6e7b7f,34);
    const pool=cyl(0x3bc2ba,.38,.4,.04,16,{roughness:.18,metalness:.2}); pool.position.set(.62,.07,.24); pool.castShadow=false; g.add(pool);
    const wfMat=new THREE.MeshStandardMaterial({color:0xbae6fd,emissive:0x38bdf8,emissiveIntensity:.35,transparent:true,opacity:.82,roughness:.15});
    const wf=makeMesh(new THREE.BoxGeometry(.16,.38,.06),wfMat,false,false); wf.position.set(.64,.24,-.04); wf.rotation.x=.32; g.add(wf);
    animHandles.waterfalls.push(wf);
    // Raised botanical planter beds
    const bed=box(0x8b5e3c,.58,.1,.26); bed.position.set(-.32,.1,.74); g.add(bed);
    addFlowers(g,-.32,.74,7,35); addBroadTree(g,-.92,-.52,.78,0x3c915c,36);
    return;
  }

  if(i===3){
    // 03 創客教學：木造創客工坊 + 動態 3D 列印機頭 + 發光雷切機 + 動態振翅懸吊木鳥！
    const barn=box(0xd9a871,1.02,.68,.76,{roughness:.85}); barn.position.set(-.15,.4,-.14); g.add(barn);
    const roof=cone(0x287d6b,.88,.48,4,{roughness:.8}); roof.rotation.y=Math.PI/4; roof.scale.set(1.15,1,.92); roof.position.set(-.15,.96,-.14); g.add(roof);
    const w=makeMesh(new THREE.BoxGeometry(.36,.24,.05),winMat,false,false); w.position.set(-.15,.46,.25); g.add(w);
    // Detailed 3D Printer Gantry with animated moving nozzle
    const pBase=box(0x334155,.38,.08,.36,{metalness:.3}); pBase.position.set(-.58,.12,.64); g.add(pBase);
    [-.16,.16].forEach(px=>{const col=box(0x475569,.04,.46,.04,{metalness:.5}); col.position.set(-.58+px,.36,.64); g.add(col);});
    const bar=box(0x64748b,.36,.04,.04,{metalness:.5}); bar.position.set(-.58,.58,.64); g.add(bar);
    const head=box(0xf59e0b,.09,.1,.09,{roughness:.4}); head.position.set(-.58,.42,.64); g.add(head);
    animHandles.printHead={mesh:head,baseX:-.58};
    const spool=makeMesh(new THREE.TorusGeometry(.09,.028,8,16),matStd(0xe46a5e,{roughness:.5})); spool.position.set(-.58,.69,.64); g.add(spool);
    // Laser Cutter Cabinet with amber acrylic viewing lid
    const lBox=box(0xf1f5f9,.48,.28,.34,{roughness:.5}); lBox.position.set(.68,.2,.32); g.add(lBox);
    const lLid=makeMesh(new THREE.BoxGeometry(.42,.08,.26),new THREE.MeshStandardMaterial({color:0xf59e0b,emissive:0xd97706,emissiveIntensity:.4,transparent:true,opacity:.72,roughness:.15}));
    lLid.position.set(.68,.37,.32); g.add(lLid); animHandles.glowMats.push(lLid.material);
    // Animated Flapping Suspended Wooden Bird!
    const archL=cyl(0x7a5036,.03,.035,.82,6); archL.position.set(.56,.45,-.48); g.add(archL);
    const archTop=box(0x7a5036,.52,.04,.04); archTop.position.set(.78,.85,-.48); g.add(archTop);
    const birdBody=box(0xe2b172,.14,.09,.36,{roughness:.75}); birdBody.position.set(.78,.64,-.48); g.add(birdBody);
    const lw=box(0xcf9451,.36,.03,.18); lw.position.set(.56,.66,-.48); g.add(lw);
    const rw=box(0xcf9451,.36,.03,.18); rw.position.set(1.0,.66,-.48); g.add(rw);
    animHandles.birdWings.push({lw,rw,cx:.78});
    addPineTree(g,-.98,-.5,.72,41);
    return;
  }

  if(i===4){
    // 04 資優班教學：石木天文觀察塔 + 旋轉望遠鏡圓頂 + 探究便利貼問題牆
    const base=cyl(0xd8cdb8,.52,.62,.62,8,{roughness:.9}); base.position.set(-.05,.35,-.1); g.add(base);
    const mid=cyl(0x2c7d6e,.42,.48,.76,8,{roughness:.8}); mid.position.set(-.05,1.0,-.1); g.add(mid);
    const deck=cyl(0xf2dfbd,.62,.58,.08,10); deck.position.set(-.05,1.38,-.1); g.add(deck);
    // Rotating Observatory Dome + Brass Telescope
    const domeGroup=new THREE.Group(); domeGroup.position.set(-.05,1.42,-.1);
    const dome=makeMesh(new THREE.SphereGeometry(.42,14,10,0,Math.PI*2,0,Math.PI/2),matStd(0x475a9e,{roughness:.38,metalness:.28}));
    domeGroup.add(dome);
    const scope=cyl(0xeab308,.055,.07,.62,10,{metalness:.65,roughness:.25});
    scope.rotation.x=Math.PI/3; scope.position.set(0,.28,.34); domeGroup.add(scope);
    const beacon=makeMesh(new THREE.SphereGeometry(.06,8,6),glowWindowMat(0x93c5fd),false,false);
    beacon.position.y=.46; domeGroup.add(beacon);
    g.add(domeGroup);
    animHandles.obsDome=domeGroup;
    // Outdoor Inquiry Pinboard with colorful research sticky notes
    const board=box(0x6d4731,.72,.44,.06); board.position.set(.52,.32,.62); board.rotation.y=-.35; g.add(board);
    const notes=[0xfde047,0xfb7185,0x38bdf8,0x34d399];
    notes.forEach((nc,k)=>{
      const n=box(nc,.12,.12,.03);
      n.position.set(.34+k*.12,.34+(k%2-.5)*.1,.66-k*.04); n.rotation.y=-.35; g.add(n);
    });
    addPineTree(g,-.86,.35,.85,51); addBroadTree(g,.84,-.46,.72,0x499672,52); addFlowers(g,-.58,.78,5,53);
    return;
  }

  if(i===5){
    // 05 數位自主學習：現代木玻璃 AI 學習基地 + 太陽能板 + 環繞發光數據節點
    const pav=box(0x3a6a78,1.16,.52,.78,{roughness:.55,metalness:.18}); pav.position.set(0,.3,-.12); g.add(pav);
    const roof=box(0xf8fafc,1.28,.08,.9,{roughness:.4}); roof.position.set(0,.6,-.12); g.add(roof);
    // Solar panels on roof
    [-.32,.32].forEach(sx=>{
      const sol=box(0x1e3a8a,.44,.04,.58,{roughness:.2,metalness:.6}); sol.position.set(sx,.67,-.12); sol.rotation.x=.16; g.add(sol);
    });
    // Glowing holographic screen facade
    const screenMat=new THREE.MeshStandardMaterial({color:0x67e8f9,emissive:0x0ea5e9,emissiveIntensity:.65,roughness:.18});
    animHandles.glowMats.push(screenMat);
    const screen=makeMesh(new THREE.BoxGeometry(.86,.36,.06),screenMat,false,false);
    screen.position.set(0,.34,.29); g.add(screen);
    // Central data spire with animated orbiting glowing spheres
    const spire=cyl(0x334155,.035,.06,.95,8,{metalness:.6,roughness:.3}); spire.position.set(0,1.08,-.12); g.add(spire);
    const nodeCols=[0xf43f5e,0xf59e0b,0x38bdf8,0x34d399];
    nodeCols.forEach((nc,k)=>{
      const nm=new THREE.MeshStandardMaterial({color:nc,emissive:nc,emissiveIntensity:.65,roughness:.25});
      animHandles.glowMats.push(nm);
      const nd=makeMesh(new THREE.SphereGeometry(.085,10,8),nm,false,false);
      g.add(nd);
      animHandles.dataNodes.push({mesh:nd,ang:k*Math.PI/2,rad:.46,baseY:1.15+(k%2)*.18,cz:-.12});
    });
    // Illuminated stepping tiles
    for(let t=0;t<3;t++){const tile=box(0xbae6fd,.22,.03,.14); tile.position.set((t-1)*.32,.08,.68); g.add(tile);}
    addBroadTree(g,-.92,-.38,.72,0x3da88a,61); addBroadTree(g,.92,-.36,.68,0x3da88a,62);
    return;
  }

  // 06 自然自主學習島：四學模式科學探索旗艦館（圓柱殿堂 + 玻璃穹頂 + 雙動態發光原子環 + DNA 雕塑）
  const plinth=cyl(0xf1e6cf,.88,.94,.16,16,{roughness:.85}); plinth.position.set(0,.12,-.08); g.add(plinth);
  // 8 Classical-modern colonnade pillars
  for(let p=0;p<8;p++){
    const a=p*(Math.PI*2/8);
    const col=cyl(0xfffbeb,.055,.062,.52,8,{roughness:.7});
    col.position.set(Math.cos(a)*.7,.44,-.08+Math.sin(a)*.7); g.add(col);
  }
  const coreHall=cyl(0x1e3a5f,.58,.58,.48,14,{roughness:.5}); coreHall.position.set(0,.42,-.08); g.add(coreHall);
  const archGlow=makeMesh(new THREE.BoxGeometry(.32,.34,.08),glowWindowMat(0xfde68a),false,false);
  archGlow.position.set(0,.34,.5); g.add(archGlow);
  const cornice=cyl(0xf5e9d0,.8,.82,.09,16); cornice.position.set(0,.72,-.08); g.add(cornice);
  // Translucent emerald-cyan Geodesic Science Dome
  const domeMat=new THREE.MeshStandardMaterial({color:0x5eead4,emissive:0x0f766e,emissiveIntensity:.42,transparent:true,opacity:.78,roughness:.18,metalness:.25,flatShading:true});
  animHandles.glowMats.push(domeMat);
  const dome=makeMesh(new THREE.SphereGeometry(.66,12,8,0,Math.PI*2,0,Math.PI/2),domeMat);
  dome.position.set(0,.75,-.08); g.add(dome);
  // Counter-rotating Golden & Sapphire Atom Orbit Rings + Radiant Nucleus!
  const atomGroup=new THREE.Group(); atomGroup.position.set(0,1.62,-.08);
  const r1Mat=new THREE.MeshStandardMaterial({color:0xfbbf24,emissive:0xd97706,emissiveIntensity:.55,metalness:.6,roughness:.2});
  const r2Mat=new THREE.MeshStandardMaterial({color:0x60a5fa,emissive:0x2563eb,emissiveIntensity:.55,metalness:.6,roughness:.2});
  const nucMat=new THREE.MeshStandardMaterial({color:0xfef08a,emissive:0xf59e0b,emissiveIntensity:.95,roughness:.15});
  animHandles.glowMats.push(r1Mat,r2Mat,nucMat);
  const ring1=makeMesh(new THREE.TorusGeometry(.44,.032,8,28),r1Mat,false,false); ring1.rotation.x=Math.PI/3; atomGroup.add(ring1);
  const ring2=makeMesh(new THREE.TorusGeometry(.44,.032,8,28),r2Mat,false,false); ring2.rotation.y=Math.PI/2.4; ring2.rotation.x=-Math.PI/3; atomGroup.add(ring2);
  const nuc=makeMesh(new THREE.SphereGeometry(.12,12,10),nucMat,false,false); atomGroup.add(nuc);
  g.add(atomGroup);
  animHandles.atomRings.push(ring1,ring2);
  // Miniature colorful DNA Double-Helix Sculpture on plaza!
  const dna=new THREE.Group(); dna.position.set(.86,.16,.58);
  for(let k=0;k<6;k++){
    const a=k*.85, dy=k*.11;
    const b1=sphere(0x34d399,.042,6,5); b1.position.set(Math.cos(a)*.1,dy,Math.sin(a)*.1);
    const b2=sphere(0x38bdf8,.042,6,5); b2.position.set(-Math.cos(a)*.1,dy,-Math.sin(a)*.1);
    const rung=box(0xfde68a,.2,.018,.018); rung.position.set(0,dy,0); rung.rotation.y=-a;
    dna.add(b1,b2,rung);
  }
  g.add(dna);
  addBroadTree(g,-.94,.42,.74,0x34a87e,71); addPineTree(g,.92,-.54,.78,72); addFlowers(g,-.52,.82,6,73);
}

function addLabel(g,text,center){const labelText=typeof text==='string'?text:text.name;const el=document.createElement('button');el.className='island-label';el.textContent=`${center?'':'▸ '}${labelText}`;el.setAttribute('aria-label',`開啟${labelText}`);el.onclick=()=>openPanel(g.userData.id);document.querySelector('.scene').appendChild(el);g.userData.label=el}

function onHover(e){
  if(!renderer||!camera)return;
  const rect=renderer.domElement.getBoundingClientRect();
  const mouse=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1);
  const ray=new THREE.Raycaster(); ray.setFromCamera(mouse,camera);
  const hits=ray.intersectObjects(islandGroups,true);
  const hit=hits.find(x=>x.object.userData.id);
  animHandles.hoveredId=hit?hit.object.userData.id:null;
  renderer.domElement.style.cursor=hit?'pointer':'grab';
}

function pick(e){const rect=renderer.domElement.getBoundingClientRect(),mouse=new THREE.Vector2((e.clientX-rect.left)/rect.width*2-1,-(e.clientY-rect.top)/rect.height*2+1),ray=new THREE.Raycaster();ray.setFromCamera(mouse,camera);const hits=ray.intersectObjects(islandGroups,true);const h=hits.find(x=>x.object.userData.id);if(h)openPanel(h.object.userData.id)}

function animate(){
  requestAnimationFrame(animate);
  const t=performance.now()/1000;

  if(!reduced){
    // Gentle island buoyancy + hover elevation
    islandGroups.forEach((g,i)=>{
      const lift=animHandles.hoveredId===g.userData.id?0.12:0;
      const targetY=Math.sin(t*1.15+i*1.1)*.032+lift;
      g.position.y+=(targetY-g.position.y)*.1;
    });
    // Shimmering animated ocean waves
    if(animHandles.waterMesh){
      const {mesh,baseY}=animHandles.waterMesh;
      const pos=mesh.geometry.attributes.position;
      for(let k=0;k<pos.count;k++){
        const x=pos.getX(k), z=pos.getZ(k);
        pos.setY(k,baseY[k]+Math.sin(x*.45+t*1.4)*.035+Math.cos(z*.4+t*1.1)*.03);
      }
      pos.needsUpdate=true;
    }
    // Pulsing white seafoam shoreline rings
    animHandles.foamRings.forEach(f=>{
      const s=1+Math.sin(t*1.6+f.phase)*.045;
      f.mesh.scale.set(s,s,1);
      f.mat.opacity=.42+Math.sin(t*1.6+f.phase)*.18;
    });
    // Drifting sky clouds
    animHandles.clouds.forEach(c=>{
      c.ang+=c.speed*.008;
      c.group.position.set(Math.cos(c.ang)*c.rad,c.h+Math.sin(t*.7+c.ang)*.08,Math.sin(c.ang)*c.rad);
    });
    // Cruising wooden sailboat
    if(animHandles.boat){
      const ba=t*.16, br=6.8;
      const bx=Math.cos(ba)*br, bz=Math.sin(ba)*br;
      animHandles.boat.position.set(bx,-.38+Math.sin(t*2.4)*.025,bz);
      animHandles.boat.rotation.y=-ba;
      animHandles.boat.rotation.z=Math.sin(t*2.2)*.06;
    }
    // Soaring coastal birds
    animHandles.birds.forEach(b=>{
      b.ang+=b.speed*.012;
      b.group.position.set(Math.cos(b.ang)*b.rad,b.h+Math.sin(t*2+b.ang)*.12,Math.sin(b.ang)*b.rad);
      b.group.rotation.y=-b.ang;
      const flap=Math.sin(t*7.5+b.ang)*.45;
      b.lw.rotation.z=flap; b.rw.rotation.z=-flap;
    });
    // Rising chimney smoke puffs
    animHandles.smokePuffs.forEach(s=>{
      const cycle=(t*.45+s.phase)%1;
      s.mesh.position.y=s.baseY+cycle*.72;
      s.mesh.scale.setScalar(.7+cycle*.85);
      s.mesh.material.opacity=(1-cycle)*.65;
    });
    // Rotating Science Island atom orbit rings
    if(animHandles.atomRings.length>=2){
      animHandles.atomRings[0].rotation.z=t*.9;
      animHandles.atomRings[1].rotation.z=-t*1.15;
    }
    // Orbiting Digital AI Base data nodes
    animHandles.dataNodes.forEach(n=>{
      const a=n.ang+t*.85;
      n.mesh.position.set(Math.cos(a)*n.rad,n.baseY+Math.sin(t*2+n.ang)*.06,n.cz+Math.sin(a)*n.rad);
    });
    // Maker Wooden Bird flapping wings + 3D Printer moving head
    animHandles.birdWings.forEach(bw=>{
      const fl=Math.sin(t*4.2)*.38;
      bw.lw.rotation.z=fl; bw.rw.rotation.z=-fl;
    });
    if(animHandles.printHead){
      animHandles.printHead.mesh.position.x=animHandles.printHead.baseX+Math.sin(t*2.4)*.11;
    }
    // Observatory Dome gentle sweep
    if(animHandles.obsDome) animHandles.obsDome.rotation.y=Math.sin(t*.35)*.85;
    // Waving school flag
    if(animHandles.flagMesh) animHandles.flagMesh.rotation.y=Math.sin(t*4.5)*.22;
    // Shimmering waterfall
    animHandles.waterfalls.forEach(wf=>{wf.material.emissiveIntensity=.3+Math.sin(t*6)*.18});
  }

  controls?.update();
  updateLabels();
  renderer?.render(scene3d,camera);
}

function updateLabels(){islandGroups.forEach(g=>{if(!g.userData.label)return;const p=g.position.clone();p.y+=1.55;p.project(camera);const r=renderer.domElement.getBoundingClientRect();g.userData.label.style.left=`${(p.x*.5+.5)*r.width}px`;g.userData.label.style.top=`${(-p.y*.5+.5)*r.height}px`})}
function resize(){if(!renderer)return;const host=$('#scene');camera.aspect=host.clientWidth/host.clientHeight;camera.updateProjectionMatrix();renderer.setSize(host.clientWidth,host.clientHeight)}
function renderRelatedIslands(id,item){const box=$('#related-islands'),list=$('#related-island-list');if(!box||!list)return;const relatedHosts=['otter-ai-nutri','otter-transport-island','otter-homeostasis-island'];const links=id==='island-02'?(item.links||[]).filter(l=>relatedHosts.some(host=>l.url.includes(host))):[];box.hidden=!links.length;if(!links.length){list.innerHTML='';return}list.innerHTML=links.map((l,i)=>`<a class="related-island-card" href="${l.url}" target="_blank" rel="noopener"><span class="mini-island" aria-hidden="true"><span>${i===0?'✦':'⌁'}</span></span><span><strong>${l.label}</strong><small>開啟延伸學習島 ↗</small></span></a>`).join('')}
function calculateMaker(){const w=Math.max(80,Number($('#maker-width').value)||200),l=Math.max(80,Number($('#maker-length').value)||300),t=Math.max(1,Number($('#maker-thickness').value)||3),k=Math.min(.35,Math.max(0,Number($('#maker-kerf').value)||0));const bodyLayers=Math.max(2,Math.min(8,Math.floor(15/t)));const wingLayers=Math.max(1,Math.min(4,Math.floor(6/t)));const slot=Math.max(0.1,t-k);const fits=Math.max(0,Math.floor((w*l)/(165*95)));$('#maker-result').innerHTML=`<strong>試算結果</strong><span>鳥身建議：${bodyLayers} 層（約 ${(bodyLayers*t).toFixed(1)} mm）</span><span>單翼建議：${wingLayers} 層（約 ${(wingLayers*t).toFixed(1)} mm）</span><span>卡槽參考寬度：${slot.toFixed(2)} mm · 此板面積約可排 ${fits} 組基準零件</span>`;$('#wing-demo').classList.toggle('flap',!reduced)}
function openMakerLab(){closePanel();const lab=$('#maker-lab');lab.hidden=false;lab.classList.add('open');calculateMaker();setTimeout(()=>$('#maker-width')?.focus(),30)}
function closeMakerLab(){const lab=$('#maker-lab');lab.classList.remove('open');lab.hidden=true}
function openPanel(id){activeId=id;const item=id==='center'?data.center:data.islands.find(x=>x.id===id);if(!item)return;visited.add(id);localStorage.setItem('otter-visited',JSON.stringify([...visited]));updateProgress();$('#panel-icon').textContent=id==='center'?'◒':item.icon;$('#panel-category').textContent=id==='center'?'中央廣場':item.category;$('#panel-title').textContent=item.name;$('#panel-intro').textContent=item.intro;$('#panel-points').innerHTML=(item.points||[]).map(x=>`<li>${x}</li>`).join('');$('#panel-extra').textContent=item.extra||'中央廣場';const relatedHosts=['otter-ai-nutri','otter-transport-island','otter-homeostasis-island'];const panelLinks=id==='island-02'?(item.links||[]).filter(l=>!relatedHosts.some(host=>l.url.includes(host))):(item.links||[]);$('#panel-links').innerHTML=panelLinks.map(l=>`<a class="tool-btn" href="${l.url}" target="_blank" rel="noopener">↗ ${l.label}</a>`).join('');$('#maker-launch').hidden=id!=='island-03';renderRelatedIslands(id,item);const q=item.quiz||data.center.quiz;$('#quiz-question').textContent=q.question;$('#quiz-result').textContent='';$('#quiz-result').className='quiz-result';$('#quiz-options').innerHTML=q.options.map((o,i)=>`<button class="quiz-option" data-answer="${i}">${o}</button>`).join('');$$('.quiz-option').forEach(b=>b.onclick=()=>{const ok=+b.dataset.answer===q.answer; b.classList.add(ok?'correct':'wrong');$('#quiz-result').textContent=ok?'答對了！阿特送你一枚探索徽章。':'再想一下，回到島上的內容找線索。';$('#quiz-result').className='quiz-result '+(ok?'success':'fail')});const p=$('#detail-panel');p.classList.add('open');p.setAttribute('aria-hidden','false');setTimeout(()=>$('.close-btn',p)?.focus(),50)}
function closePanel(){const p=$('#detail-panel');p.classList.remove('open');p.setAttribute('aria-hidden','true')}
function updateProgress(){const total=(data?.islands?.length||6)+1;const n=visited.size;$('#progress-count').textContent=n;$('#progress-fill').style.width=`${Math.min(100,n/total*100)}%`}
function setMotion(v){reduced=v;localStorage.setItem('otter-motion',v?'reduced':'full');$('#motion-btn').setAttribute('aria-pressed',v);$('#motion-btn').textContent=v?'▶ 恢復動態':'◌ 減少動態'}
function tickClock(){const h=new Date().getHours(),m=String(new Date().getMinutes()).padStart(2,'0');$('#clock').textContent=`${String(h).padStart(2,'0')}:${m}`;const label=h>=6&&h<17?'白天':h<19?'黃昏':'夜晚';$('#sky-label').textContent=label}
function renderSources(){$('#sources-note').textContent=data.sourceNote;$('#source-links').innerHTML=data.webSources.map(s=>`<a href="${s.url}" target="_blank" rel="noopener">${s.label}</a>`).join(' · ')}
function enhanceToolbar(){const row=document.querySelector('.toolbar-row');const make=(id,text)=>{if(document.getElementById(id))return document.getElementById(id);const b=document.createElement('button');b.id=id;b.className='tool-btn';b.textContent=text;row.appendChild(b);return b};const skyBtn=make('sky-btn','☼ 白天');skyBtn.onclick=()=>{const modes=[['day','☼ 白天'],['dusk','◒ 黃昏'],['night','☾ 夜晚']];sky=modes[(modes.findIndex(x=>x[0]===sky)+1)%3][0];skyBtn.textContent=modes.find(x=>x[0]===sky)[1];$('#scene').dataset.sky=sky;applySkyLighting(sky)};const colBtn=make('collection-btn','▧ 收集圖鑑');colBtn.onclick=()=>{$('#guide-answer').innerHTML=`<strong>收集圖鑑</strong>：已收集 ${data.islands.filter(x=>visited.has(x.id)).length}/${data.islands.length}。<br>${data.islands.filter(x=>visited.has(x.id)).map(x=>x.name).join(' · ')||'點島開始收集。'}`;$('#guide-section').scrollIntoView({behavior:'smooth'})};const key='otter-key-'+new Date().toISOString().slice(0,10);let keys=+(localStorage.getItem(key)??3);const keyBtn=make('key-btn',`♢ 每日鑰匙 ${keys}`);keyBtn.onclick=()=>{if(keys>0)keys--;localStorage.setItem(key,keys);keyBtn.textContent=`♢ 每日鑰匙 ${keys}`}}
function ask(){const q=$('#guide-input').value.trim().toLowerCase();if(!q){$('#guide-answer').textContent='請先輸入一個關鍵字。';return}const hit=data.islands.find(x=>[x.name,x.intro,...x.points,x.extra].join('').toLowerCase().includes(q));const answer=hit?`<strong>${hit.name}</strong>：${hit.points.find(p=>p.toLowerCase().includes(q))||hit.intro}<br><small>出自「${hit.name}」</small>`:`我在目前的島嶼內容找不到「${q}」的直接答案。可以試試：科展、植物、創客、自然自主學習、科學史、AI、因材網。`;$('#guide-answer').innerHTML=answer}
function bindUI(){$('#search-input').oninput=renderList;$('#ask-btn').onclick=ask;$('#guide-input').onkeydown=e=>{if(e.key==='Enter')ask()};$('#guide-btn').onclick=()=>$('#guide-section').scrollIntoView({behavior:reduced?'auto':'smooth'});$('#list-btn').onclick=()=>$('#island-list').scrollIntoView({behavior:reduced?'auto':'smooth'});$('#reset-view').onclick=()=>{camera.position.set(0,9.2,17.2);controls.target.set(0,.2,0);controls.update()};$('#motion-btn').onclick=()=>setMotion(!reduced);$('#reset-progress').onclick=()=>{visited.clear();localStorage.removeItem('otter-visited');updateProgress()};$$('[data-close-panel]').forEach(x=>x.onclick=closePanel);$('#open-maker-lab').onclick=openMakerLab;$('#close-maker-lab').onclick=closeMakerLab;$('#maker-calc').onclick=calculateMaker;['maker-width','maker-length','maker-thickness','maker-kerf'].forEach(id=>$('#'+id).oninput=calculateMaker);document.addEventListener('keydown',e=>{if(e.key==='Escape'){closePanel();closeMakerLab()}});$$('.theme-dot').forEach(b=>b.onclick=()=>{const t=b.dataset.themeChoice;document.documentElement.dataset.theme=t;localStorage.setItem('otter-theme',t);$$('.theme-dot').forEach(x=>x.classList.toggle('active',x===b))});$('#certificate-btn').onclick=()=>$('#certificate-dialog').showModal();$('#close-certificate').onclick=()=>$('#certificate-dialog').close();$('#print-certificate').onclick=()=>window.print();$('#share-btn').onclick=async()=>{const text='我正在探索「阿特師的喃喃自語」3D 教學群島！';try{await navigator.clipboard.writeText(text+' '+location.href);$('#share-btn').textContent='已複製分享文字'}catch{$('#share-btn').textContent='請複製網址分享'}}}
init().then(()=>{setupVisitorExperience();addSceneBridges();setupFeedback();if(THREE&&scene3d){attachPapercraftMode({THREE,scene:scene3d,renderer,islandGroups,waterMesh:animHandles.waterMesh,lights:animHandles.lights,sceneWrapSelector:'.scene-wrap',toolbarSelector:'.toolbar-row',buttonClass:'tool-btn'});}}).catch(e=>{console.error(e);$('#fallback').hidden=false});

/* 島上偶遇：用 SVG/CSS 畫出角色，不需要外部圖片或後端。 */
const visitorOptions={
  gender:[['female','女生'],['male','男生'],['neutral','不設定']],
  hair:[['short','俐落短髮'],['long','飄逸長髮'],['curl','蓬鬆捲髮'],['cap','探險帽']],
  clothing:[['maker','創客工作服'],['nature','自然背心'],['school','校園外套'],['travel','旅行風衣']],
  accessories:[['book','📖 書本'],['bag','🎒 背包'],['cane','🦯 手杖'],['lamp','🏮 手燈'],['glasses','👓 眼鏡']]
};
let visitorState={name:'探險訪客',gender:'neutral',hair:'short',clothing:'maker',accessories:[]}, visitorPhotos=JSON.parse(localStorage.getItem('otter-photos')||'[]'), visitorAvatar=null;
const esc=s=>String(s).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
function avatarSvg(v,otter=false){
  if(otter)return `<svg class="avatar-svg" viewBox="0 0 120 150" role="img" aria-label="阿特老師水獺"><ellipse cx="60" cy="137" rx="34" ry="7" fill="#35685b33"/><circle cx="60" cy="57" r="31" fill="#9a694c" stroke="#704938" stroke-width="4"/><circle cx="34" cy="35" r="11" fill="#7a4d3b" stroke="#704938" stroke-width="3"/><circle cx="86" cy="35" r="11" fill="#7a4d3b" stroke="#704938" stroke-width="3"/><path d="M49 62q11 10 22 0" fill="none" stroke="#5c3b2c" stroke-width="4" stroke-linecap="round"/><path d="M34 88h52l10 49H24z" fill="#2a8a74" stroke="#185f51" stroke-width="4"/><path d="M48 91h24v34H48z" fill="#f5d59e"/><text x="60" y="116" text-anchor="middle" font-size="17" fill="#e46a5e">✦</text><path d="M34 54h22m8 0h22M56 54h8" stroke="#273d3b" stroke-width="4" fill="none"/></svg>`;
  const colors={maker:'#2a8a74',nature:'#6d9b62',school:'#5674a6',travel:'#b66b55'}, skin={female:'#efb68e',male:'#d9936c',neutral:'#e6a77d'};
  const body=v.gender==='female'?`<path d="M31 88h58l15 48H16z"`:`<path d="M28 88h64l8 48H20z"`;
  const hair=v.hair==='long'?`<path d="M28 55q-4 47 10 51h44q14-7 10-51z" fill="#49332e"/>`:v.hair==='curl'?`<path d="M29 53q5-30 31-30t31 30v25H29z" fill="#3f2b2a"/><circle cx="29" cy="48" r="9" fill="#3f2b2a"/><circle cx="91" cy="48" r="9" fill="#3f2b2a"/>`:v.hair==='cap'?`<path d="M25 45q5-30 35-30t35 30v8H25z" fill="#e46a5e"/><path d="M20 48q40-14 86 0" fill="none" stroke="#b94c43" stroke-width="7"/>`:`<path d="M30 49q5-27 30-27t30 27v13H30z" fill="#49332e"/>`;
  const acc=v.accessories.includes('glasses')?`<path d="M35 57h21m8 0h21M56 57h8" stroke="#273d3b" stroke-width="3"/>`:'';
  const held=v.accessories.includes('book')?`<rect x="79" y="101" width="22" height="28" rx="2" fill="#d66c55" transform="rotate(-12 79 101)"/>`:'';
  const bag=v.accessories.includes('bag')?`<path d="M21 91q-14 16-5 44h16V98z" fill="#d9a62e" stroke="#9d741d" stroke-width="3"/>`:'';
  const cane=v.accessories.includes('cane')?`<path d="M101 85v53q0 8-8 8" fill="none" stroke="#79533a" stroke-width="4"/>`:'';
  const lamp=v.accessories.includes('lamp')?`<path d="M91 97l8-10 8 10v18H91z" fill="#f6d76c" stroke="#9a6c2e" stroke-width="3"/>`:'';
  return `<svg class="avatar-svg" viewBox="0 0 120 150" role="img" aria-label="訪客角色"><ellipse cx="60" cy="139" rx="34" ry="7" fill="#35685b33"/><circle cx="60" cy="57" r="28" fill="${skin[v.gender]}" stroke="#8b5b48" stroke-width="3"/>${hair}<circle cx="50" cy="59" r="3" fill="#3d302c"/><circle cx="70" cy="59" r="3" fill="#3d302c"/><path d="M53 72q7 6 14 0" fill="none" stroke="#8b5b48" stroke-width="3" stroke-linecap="round"/>${acc}${body} fill="${colors[v.clothing]}" stroke="#31584f" stroke-width="4"/><path d="M48 91h24v37H48z" fill="#f4d6ab" opacity=".75"/>${bag}${held}${cane}${lamp}</svg>`;
}
function choiceButtons(group){const el=$(`#visitor-${group}`);if(!el)return;const list=visitorOptions[group];el.innerHTML=list.map(([value,label])=>`<button type="button" class="choice-chip ${group==='accessories'?visitorState.accessories.includes(value)?'active':'' :visitorState[group]===value?'active':''}" data-choice-group="${group}" data-choice="${value}">${label}</button>`).join('');$$(`[data-choice-group="${group}"]`).forEach(b=>b.onclick=()=>{const val=b.dataset.choice;if(group==='accessories'){visitorState.accessories=visitorState.accessories.includes(val)?visitorState.accessories.filter(x=>x!==val):[...visitorState.accessories,val]}else visitorState[group]=val;renderVisitorEditor()})}
function renderVisitorEditor(){$('#visitor-preview').innerHTML=`<div class="preview-stage">${avatarSvg({gender:'neutral',hair:'short',clothing:'maker',accessories:[]},true)}${avatarSvg(visitorState)}</div>`;['gender','hair','clothing','accessories'].forEach(choiceButtons)}
function moveWalker(el,x,y){if(!el)return;el.style.left=`${x}%`;el.style.top=`${y}%`}
function startOtterPatrol(){const otter=$('#otter-walker'),points=[[18,72],[34,48],[58,70],[78,43],[63,25],[30,28]];let i=0;moveWalker(otter,...points[0]);setInterval(()=>{if(!reduced){i=(i+1)%points.length;moveWalker(otter,...points[i])}},4200)}
function addVisitorToScene(v){if(visitorAvatar)visitorAvatar.remove();visitorAvatar=document.createElement('div');visitorAvatar.className='visitor-scene-avatar';visitorAvatar.innerHTML=`${avatarSvg(v)}<span class="scene-name">${esc(v.name)}</span>`;$('#walkers').appendChild(visitorAvatar);moveWalker(visitorAvatar,43,74)}
function renderGallery(){const gallery=$('#photo-gallery');$('#photo-count').textContent=visitorPhotos.length;if(!visitorPhotos.length){gallery.innerHTML='<div class="empty-gallery">還沒有合照。先遇見阿特老師，設計一位訪客吧！</div>';return}gallery.innerHTML=visitorPhotos.map(p=>`<article class="photo-card"><div class="preview-stage">${avatarSvg({gender:'neutral',hair:'short',clothing:'maker',accessories:[]},true)}${avatarSvg(p.config)}</div><p>${esc(p.config.name)}</p><time>${esc(p.time)}</time></article>`).join('')}
function setupVisitorExperience(){
  const dialog=$('#visitor-dialog'); if(!dialog)return;
  renderVisitorEditor();renderGallery();startOtterPatrol();if(visitorPhotos[0])addVisitorToScene(visitorPhotos[0].config);
  $('#otter-walker').onclick=()=>{renderVisitorEditor();dialog.showModal()};
  $('#otter-walker').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();dialog.showModal()}};
  $('#visitor-btn').onclick=()=>{renderVisitorEditor();dialog.showModal()};$('#close-visitor').onclick=()=>dialog.close();
  $('#random-visitor').onclick=()=>{visitorState={name:visitorState.name||'探險訪客',gender:visitorOptions.gender[Math.floor(Math.random()*3)][0],hair:visitorOptions.hair[Math.floor(Math.random()*4)][0],clothing:visitorOptions.clothing[Math.floor(Math.random()*4)][0],accessories:visitorOptions.accessories.filter(()=>Math.random()>.55).map(x=>x[0])};renderVisitorEditor()};
  $('#save-visitor').onclick=()=>{const name=$('#visitor-name').value.trim()||'探險訪客';visitorState.name=name;const config=JSON.parse(JSON.stringify(visitorState));visitorPhotos.unshift({config,time:new Date().toLocaleString('zh-TW',{hour12:false})});visitorPhotos=visitorPhotos.slice(0,12);localStorage.setItem('otter-photos',JSON.stringify(visitorPhotos));addVisitorToScene(config);renderGallery();dialog.close();$('#album-dialog').showModal()};
  $('#album-btn').onclick=()=>{renderGallery();$('#album-dialog').showModal()};$('#close-album').onclick=()=>$('#album-dialog').close();
}

/* ---------- Arched Wooden Plank Bridges with Glowing Pier Lanterns ---------- */
function addSceneBridges(){
  if(!THREE||!scene3d||scene3d.getObjectByName('island-bridges'))return;
  const group=new THREE.Group(); group.name='island-bridges';
  const plankMat=matStd(0xc9935b,{roughness:.88});
  const postMat=matStd(0x7c5032,{roughness:.9});
  const ropeMat=matStd(0xe8d5b5,{roughness:.9});
  const lampMat=glowWindowMat(0xffe082);

  const outer=[[0,4.1],[-3.85,2.05],[3.85,2.05],[-3.85,-2.15],[3.85,-2.15],[0,-4.25]];
  outer.forEach(([x,z])=>{
    const dist=Math.hypot(x,z);
    const ang=Math.atan2(x,z);
    const bg=new THREE.Group();
    bg.rotation.y=ang;
    const start=1.88, end=dist-1.38, span=end-start, steps=8;
    for(let s=0;s<=steps;s++){
      const u=s/steps;
      const pz=start+u*span;
      const archY=-.06+Math.sin(u*Math.PI)*.24;
      const plank=makeMesh(new THREE.BoxGeometry(.44,.055,.17),plankMat);
      plank.position.set(0,archY,pz);
      plank.rotation.x=-Math.cos(u*Math.PI)*.2;
      bg.add(plank);
      if(s===0||s===steps||s===Math.floor(steps/2)){
        [-.2,.2].forEach(rx=>{
          const post=makeMesh(new THREE.CylinderGeometry(.024,.028,.34,6),postMat);
          post.position.set(rx,archY+.16,pz); bg.add(post);
          if(s===0||s===steps){
            const bulb=makeMesh(new THREE.SphereGeometry(.045,7,6),lampMat,false,false);
            bulb.position.set(rx,archY+.34,pz); bg.add(bulb);
          }
        });
      }
    }
    // Side handrails connecting bridge posts
    [-.2,.2].forEach(rx=>{
      const rail=makeMesh(new THREE.BoxGeometry(.024,.026,span),ropeMat,false,false);
      rail.position.set(rx,.24,start+span/2); bg.add(rail);
    });
    group.add(bg);
  });
  scene3d.add(group);
}

let feedbackItems=JSON.parse(localStorage.getItem('otter-feedback')||'[]');
function renderFeedback(){const list=$('#feedback-list'),count=$('#feedback-count');if(!list)return;count.textContent=`${feedbackItems.length} 則`;if(!feedbackItems.length){list.innerHTML='<div class="feedback-empty">還沒有留言，成為第一位留下想法的島民吧！</div>';return}list.innerHTML=feedbackItems.map(x=>`<article class="feedback-note"><header><strong>${esc(x.name||'匿名島民')}</strong><time>${esc(x.time)}</time></header><span class="feedback-tag">${esc(x.type)}</span><p>${esc(x.message)}</p></article>`).join('')}
function setupFeedback(){const form=$('#feedback-form');if(!form)return;renderFeedback();form.onsubmit=e=>{e.preventDefault();const message=$('#feedback-message').value.trim();if(!message){$('#feedback-status').textContent='請先寫下想告訴阿特老師的內容。';return}feedbackItems.unshift({name:$('#feedback-name').value.trim(),type:$('#feedback-type').value,message,time:new Date().toLocaleString('zh-TW',{hour12:false})});feedbackItems=feedbackItems.slice(0,30);localStorage.setItem('otter-feedback',JSON.stringify(feedbackItems));form.reset();$('#feedback-status').textContent='謝謝你的意見，已放進這台裝置的島民留言板。';renderFeedback()}}
