// Client-only, physically separated ticket, sleeve, hinged flap and card.
// Three is loaded only when the film is near the viewport. No remote textures.
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const clamp = (v) => Math.max(0, Math.min(1, v));
const ease = (v) => { v = clamp(v); return v*v*(3-2*v); };
const phase = (p,a,b) => ease((p-a)/(b-a));

export function envelopePose(progress) {
  const p = clamp(progress);
  const open = phase(p, .10, .43);
  const rise = phase(p, .46, .77);
  const exit = phase(p, .79, 1);
  return {
    flap: -Math.PI * 1.055 * open,
    cardY: -.20 + 2.08 * rise + .3 * exit,
    cardZ: .365 + .22 * phase(p,.68,.83),
    cardTilt: -.10 * phase(p,.68,.91),
    badgeX: 1.58 + .63 * phase(p,.08,.35),
    badgeY: .91 + .49 * phase(p,.08,.35),
    badgeZ: .59 + .19 * phase(p,.08,.35),
    yaw: -.22 + .39 * phase(p,0,.36) - .21 * phase(p,.56,1),
    pitch: .12 - .18 * phase(p,.16,.65),
    roll: -.16 + .13 * phase(p,.05,.43),
    camera: 9.8 - .9 * phase(p,.04,.41) + 1.1 * phase(p,.45,.95),
    focusY: .08 + .75 * rise,
  };
}

function rounded(w,h,r) {
  const x=-w/2,y=-h/2,s=new THREE.Shape();
  s.moveTo(x+r,y); s.lineTo(x+w-r,y); s.quadraticCurveTo(x+w,y,x+w,y+r);
  s.lineTo(x+w,y+h-r); s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  s.lineTo(x+r,y+h); s.quadraticCurveTo(x,y+h,x,y+h-r);
  s.lineTo(x,y+r); s.quadraticCurveTo(x,y,x+r,y); return s;
}
function ticketShape() {
  const s=new THREE.Shape(), w=4.25,h=2.74,r=.26,x=-w/2,y=-h/2;
  s.moveTo(x+r,y); s.lineTo(-x-r,y); s.quadraticCurveTo(-x,y,-x,y+r);
  s.lineTo(-x,-.47); s.bezierCurveTo(-x-.58,-.39,-x-.58,.39,-x,.47);
  s.lineTo(-x,-y-r); s.quadraticCurveTo(-x,-y,-x-r,-y);
  s.lineTo(x+r,-y); s.quadraticCurveTo(x,-y,x,-y-r); s.lineTo(x,.47);
  s.bezierCurveTo(x+.58,.39,x+.58,-.39,x,-.47); s.lineTo(x,y+r);
  s.quadraticCurveTo(x,y,x+r,y); return s;
}
function polygon(points) {
  const s=new THREE.Shape(); s.moveTo(points[0][0],points[0][1]);
  for (const point of points.slice(1)) s.lineTo(point[0],point[1]);
  s.closePath(); return s;
}

/** @param {HTMLCanvasElement} canvas */
export function createBrandFilm(canvas) {
  const renderer = new THREE.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:"low-power"});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1,1.65));
  renderer.outputColorSpace=THREE.SRGBColorSpace;
  renderer.toneMapping=THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure=1.18;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(34,1,.1,50);
  const env=new RoomEnvironment();
  const pmrem=new THREE.PMREMGenerator(renderer);
  const environment=pmrem.fromScene(env,.05);
  scene.environment=environment.texture;
  scene.environmentIntensity=.78;
  env.dispose();pmrem.dispose();

  const key=new THREE.DirectionalLight(0xffe8d0,3.2);
  key.position.set(-3,5,6);key.castShadow=true;
  key.shadow.mapSize.set(1024,1024);
  key.shadow.camera.left=-5;key.shadow.camera.right=5;key.shadow.camera.top=6;key.shadow.camera.bottom=-4;
  key.shadow.normalBias=.025;key.shadow.bias=-.0002;
  scene.add(key,new THREE.HemisphereLight(0xb3d4ff,0x14294b,1.45));
  const rim=new THREE.DirectionalLight(0x5eaeff,4.0);rim.position.set(4,2,-4);scene.add(rim);
  const fill=new THREE.DirectionalLight(0x759bff,1.5);fill.position.set(2,-2,5);scene.add(fill);
  const root=new THREE.Group();scene.add(root);
  const blue=new THREE.MeshPhysicalMaterial({color:0x0750e5,metalness:.67,roughness:.24,clearcoat:1,clearcoatRoughness:.18});
  const edge=new THREE.MeshStandardMaterial({color:0x124bb7,metalness:.7,roughness:.31});
  const white=new THREE.MeshPhysicalMaterial({color:0xf5f1e8,metalness:0,roughness:.74,clearcoat:.08});
  const fold=new THREE.MeshStandardMaterial({color:0xe5eaf0,roughness:.82});
  const inside=new THREE.MeshStandardMaterial({color:0xb7c3d7,roughness:.92});
  const cardMaterial=new THREE.MeshStandardMaterial({color:0xfffcf4,roughness:.57});
  const gold=new THREE.MeshStandardMaterial({color:0xd7bd8c,metalness:.65,roughness:.33});
  const whiteBadge=new THREE.MeshPhysicalMaterial({color:0xf5f8ff,roughness:.28,metalness:.15,clearcoat:.6});

  function solid(shape,depth,bevel,material,parent,z=0) {
    const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:3,curveSegments:20,steps:1});
    const mesh=new THREE.Mesh(geo,material);
    mesh.position.z=z;mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;
  }
  solid(ticketShape(),.16,.045,[blue,edge],root,-.05);
  // Back panel and folded sleeve share the same real cavity, not flat triangles on top of the card.
  const sleeve=new THREE.Group();sleeve.position.y=-.09;root.add(sleeve);
  solid(rounded(2.95,1.69,.13),.025,.016,inside,sleeve,.19);
  const left=polygon([[-1.45,-.82],[-1.45,.77],[0,-.13]]);
  const right=polygon([[1.45,-.82],[0,-.13],[1.45,.77]]);
  solid(left,.025,.006,fold,sleeve,.445);solid(right,.025,.006,white,sleeve,.45);
  solid(polygon([[-1.43,-.78],[-1.43,-.60],[0,.02],[1.43,-.60],[1.43,-.78],[1.33,-.85],[-1.33,-.85]]),.022,.015,white,sleeve,.49);
  // Side seams close the pocket at the edges; the central opening remains unobstructed.
  for(const x of [-1.43,1.43]){
    const seam=new THREE.Mesh(new THREE.BoxGeometry(.045,1.51,.22),fold);
    seam.position.set(x,-.035,.337);sleeve.add(seam);seam.castShadow=true;
  }
  const baseSeam=new THREE.Mesh(new THREE.BoxGeometry(2.8,.045,.22),fold);
  baseSeam.position.set(0,-.80,.337);sleeve.add(baseSeam);
  const card=new THREE.Group();sleeve.add(card);
  solid(rounded(2.56,1.54,.10),.037,.014,cardMaterial,card,-.02);
  const face=document.createElement("canvas");face.width=1024;face.height=620;
  const ctx=face.getContext("2d");
  if(ctx){
    ctx.fillStyle="#fcf8ef";ctx.fillRect(0,0,1024,620);
    // Deterministic paper grain.
    let seed=119; const rng=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<14500;i++){ctx.fillStyle=i%2?"rgba(72,54,32,.035)":"rgba(255,255,255,.12)";ctx.fillRect(rng()*1024,rng()*620,1+rng()*3,1);}
    ctx.strokeStyle="#cbb98f";ctx.lineWidth=2;ctx.strokeRect(34,34,956,552);
    ctx.strokeStyle="#dcd0b5";ctx.strokeRect(44,44,936,532);
    ctx.textAlign="center";ctx.fillStyle="#143b86";ctx.font="600 67px Arial";ctx.fillText("ConvitePlus",512,255);
    ctx.fillStyle="#485b77";ctx.font="28px Arial";ctx.fillText("O começo de um grande momento",512,330);
    ctx.strokeStyle="#bca574";ctx.beginPath();ctx.moveTo(416,390);ctx.lineTo(608,390);ctx.stroke();
    const map=new THREE.CanvasTexture(face);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
    const print=new THREE.Mesh(new THREE.PlaneGeometry(2.48,1.46),new THREE.MeshStandardMaterial({map,roughness:.77}));
    print.position.z=.035;card.add(print);print.receiveShadow=true;
  }
  // Hinge is fixed on the upper fold. The flap rotates around that fold, never around its center.
  const flap=new THREE.Group();flap.position.set(0,.80,.51);sleeve.add(flap);
  const flapShape=new THREE.Shape();
  flapShape.moveTo(-1.43,0);flapShape.lineTo(1.43,0);flapShape.lineTo(.12,-.91);
  flapShape.quadraticCurveTo(0,-.99,-.12,-.91);flapShape.closePath();
  solid(flapShape,.015,.007,white,flap,0);
  // Raised circular Plus badge and three rays follow the original brand mark.
  const badge=new THREE.Group();root.add(badge);
  const disc=new THREE.Mesh(new THREE.CylinderGeometry(.53,.53,.13,64),whiteBadge);disc.rotation.x=Math.PI/2;badge.add(disc);disc.castShadow=true;
  const faceDisc=new THREE.Mesh(new THREE.CylinderGeometry(.475,.475,.055,64),blue);faceDisc.rotation.x=Math.PI/2;faceDisc.position.z=.085;badge.add(faceDisc);
  solid(rounded(.62,.15,.07),.045,.012,whiteBadge,badge,.125);
  solid(rounded(.15,.62,.07),.045,.012,whiteBadge,badge,.125);
  for(let i=0;i<3;i++){const a=.18+i*.46; const ray=solid(rounded(.13,.37,.06),.04,.012,blue,badge,.03);ray.position.set(Math.cos(a)*.74,Math.sin(a)*.74,0.03);ray.rotation.z=a-Math.PI/2;}
  // Shadow plane is invisible except for contact shadows. CSS provides the studio backdrop.
  const ground=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({color:0x010718,opacity:.25}));
  ground.rotation.x=-Math.PI/2;ground.position.y=-1.8;ground.receiveShadow=true;scene.add(ground);

  let progress=0,disposed=false,width=1,height=1;
  function draw(p) {
    if(disposed)return;progress=p;const pose=envelopePose(p);
    root.rotation.set(pose.pitch,pose.yaw,pose.roll);
    flap.rotation.x=pose.flap;
    card.position.set(0,pose.cardY,pose.cardZ);card.rotation.x=pose.cardTilt;
    badge.position.set(pose.badgeX,pose.badgeY,pose.badgeZ);
    const portrait=width/height<1;
    camera.position.set(.13,pose.focusY+.68,pose.camera*(portrait?1.39:1));
    camera.lookAt(.14,pose.focusY,0);
    renderer.render(scene,camera);
  }
  const resize=()=>{ const r=canvas.getBoundingClientRect();width=Math.max(1,r.width);height=Math.max(1,r.height);camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height,false);draw(progress); };
  const observer=new ResizeObserver(resize);observer.observe(canvas);resize();
  return { draw, dispose(){disposed=true;observer.disconnect();const materials=new Set();scene.traverse(obj=>{if(obj.geometry)obj.geometry.dispose();if(obj.material){for(const mat of (Array.isArray(obj.material)?obj.material:[obj.material]))materials.add(mat);}});for(const mat of materials){mat.map?.dispose();mat.dispose();}environment.dispose();renderer.dispose();} };
}
