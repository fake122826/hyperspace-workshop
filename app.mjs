import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {shape, rotatePoint, project4, sectionPoints, dimension, NAMES} from './core.mjs';
const $=id=>document.getElementById(id);
const defaultAngles=[12,-16,7,24,-14,19];
let current='tesseract', angles=defaultAngles.slice(), w=0, rotating=false, sweeping=false, dir=1;
let dirty=true,last=0,lastBuild=0,sectionGeometry=null,sectionCentroid=null,latest=null;
const colors=[0x78ebed,0x7bc6ff,0xb4a0ff,0xffb45c];
const V=p=>new THREE.Vector3(...p);
const materials={
  wire:new THREE.LineBasicMaterial({vertexColors:true,transparent:true,opacity:.9}),
  dots:new THREE.PointsMaterial({size:.065,vertexColors:true,sizeAttenuation:true}),
  slice:new THREE.MeshStandardMaterial({color:0xffb060,metalness:.18,roughness:.34,transparent:true,opacity:.55,side:THREE.DoubleSide}),
  border:new THREE.LineBasicMaterial({color:0xffcc91,transparent:true,opacity:.92}),
  sectionDots:new THREE.PointsMaterial({color:0xffe3be,size:.06}),
  overlay:new THREE.MeshStandardMaterial({color:0xffb060,transparent:true,opacity:.14,side:THREE.DoubleSide,depthWrite:false}),
  overlayBorder:new THREE.LineBasicMaterial({color:0xffbd75,transparent:true,opacity:.95}),
};
function createView(el,kind){
 const scene=new THREE.Scene();
 const group=new THREE.Group();scene.add(group);
 let renderer, controls, camera;
 try{
   renderer=new THREE.WebGLRenderer({alpha:true,antialias:true,powerPreference:'high-performance'});
   renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));
   renderer.outputColorSpace=THREE.SRGBColorSpace;
   renderer.setClearColor(0x000000,0);el.appendChild(renderer.domElement);
   camera=new THREE.PerspectiveCamera(42,1,.01,100);
   camera.position.set(kind==='projection'?4.9:4.2,3.2,kind==='projection'?6.6:5.3);
   controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enablePan=false;controls.minDistance=2.3;controls.maxDistance=25;
   const grid=new THREE.GridHelper(10,20,0x375562,0x182c39);grid.position.y=-2.45;grid.material.transparent=true;grid.material.opacity=.5;scene.add(grid);
   scene.add(new THREE.HemisphereLight(0xccecff,0x364154,2.3));
   const light=new THREE.DirectionalLight(0xffdfbb,2.0);light.position.set(4,5,4);scene.add(light);
   const rim=new THREE.DirectionalLight(0x5fe5e2,1.8);rim.position.set(-4,1,-4);scene.add(rim);
   const resize=()=>{const r=el.getBoundingClientRect();if(r.width>0&&r.height>0){renderer.setSize(r.width,r.height,false);camera.aspect=r.width/r.height;camera.updateProjectionMatrix();dirty=true}};
   new ResizeObserver(resize).observe(el);resize();
 }catch(e){const f=document.createElement('div');f.className='fallback';f.textContent='当前浏览器不支持 WebGL2。数学计算及 STL 导出仍可用；请用桌面 Chrome/Edge 查看三维图。';el.appendChild(f);}
 return {scene,group,camera,renderer,controls};
}
const projection=createView($('projectionView'),'projection');
const cross=createView($('sectionView'),'section');
function clear(group,keep=null){for(const child of [...group.children]){group.remove(child);if(child.geometry&&child.geometry!==keep)child.geometry.dispose()}}
function simpleGeometry(points,cols){const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(points.flat(),3));if(cols)g.setAttribute('color',new THREE.Float32BufferAttribute(cols.flat(),3));return g}
function color(c){const x=new THREE.Color(c);return [x.r,x.g,x.b]}
function projectionGeometry(s,v){
 const pos=v.map(p=>project4(p)), lines=[], col=[];
 for(const [i,j] of s.edges){const diff=s.vertices[i].map((x,k)=>Math.abs(x-s.vertices[j][k]));const axis=diff.indexOf(Math.max(...diff));lines.push(pos[i],pos[j]);const c=color(colors[axis]);col.push(c,c)}
 projection.group.add(new THREE.LineSegments(simpleGeometry(lines,col),materials.wire));
 const vertexCols=v.map(p=>{const c=new THREE.Color(0x72e9e7).lerp(new THREE.Color(0xffc180),THREE.MathUtils.clamp((p[3]+2)/4,0,1));return [c.r,c.g,c.b]});
 projection.group.add(new THREE.Points(simpleGeometry(pos,vertexCols),materials.dots));
}
function measured(g){
 const p=g.attributes.position,a=new THREE.Vector3(),b=a.clone(),c=a.clone(),ab=a.clone(),ac=a.clone();let signed=0,area=0;
 for(let i=0;i<p.count;i+=3){a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2);signed+=a.dot(ab.crossVectors(b,c))/6;area+=ab.subVectors(b,a).cross(ac.subVectors(c,a)).length()/2}
 return {volume:Math.abs(signed),area,faces:p.count/3};
}
function update(){
 const s=shape(current), rotated=s.vertices.map(p=>rotatePoint(p,angles)), points=sectionPoints(rotated,s.edges,w), rank=dimension(points), ws=rotated.map(p=>p[3]);
 clear(projection.group);clear(cross.group);sectionGeometry=null;sectionCentroid=null;
 projectionGeometry(s,rotated);
 if(points.length){cross.group.add(new THREE.Points(simpleGeometry(points),materials.sectionDots))}
 let m={volume:0,area:0,faces:0};
 if(rank===3){
   try{
     const g=new ConvexGeometry(points.map(V));g.computeVertexNormals();m=measured(g);
     if(m.volume>1e-8&&Number.isFinite(m.volume)){
       sectionGeometry=g;
       cross.group.add(new THREE.Mesh(g,materials.slice));
       cross.group.add(new THREE.LineSegments(new THREE.EdgesGeometry(g,1),materials.border));
       g.computeBoundingBox();sectionCentroid=g.boundingBox.getCenter(new THREE.Vector3());
       if($('showSection').checked){const projected=g.clone(), k=3.8/(3.8-w);projected.scale(k,k,k); projection.group.add(new THREE.Mesh(projected,materials.overlay));projection.group.add(new THREE.LineSegments(new THREE.EdgesGeometry(projected,1),materials.overlayBorder));}
     }else{g.dispose();m={volume:0,area:0,faces:0}}
   }catch(e){m={volume:0,area:0,faces:0}}
 } else if(rank===1&&points.length>1){
   let a=points[0],b=points[1],max=-1;
   for(const x of points)for(const y of points){const d=V(x).distanceToSquared(V(y));if(d>max){max=d;a=x;b=y}}
   cross.group.add(new THREE.LineSegments(simpleGeometry([a,b]),materials.border));
 }
 latest={shape:current,angles:angles.slice(),w,pointCount:points.length,rank,...m};
 $('shapeInfo').textContent=s.label+' · '+s.vertices.length+' 顶点 / '+s.edges.length+' 棱';
 $('pCount').textContent=s.vertices.length+' V / '+s.edges.length+' E';
 $('sliceType').textContent=sectionGeometry?'VOLUME / 实体':rank===-1?'EMPTY / 空':rank===0?'POINT / 点':rank===1?'LINE / 线':rank===2?'PLANE / 面':'DEGENERATE';
 $('wSpan').textContent='物体 '+Math.min(...ws).toFixed(2)+' ~ '+Math.max(...ws).toFixed(2);
 $('mPoints').textContent=points.length;
 $('mFaces').textContent=m.faces;
 $('mVol').textContent=m.volume.toFixed(3);
 $('mArea').textContent=m.area.toFixed(3);
 $('sliceValue').textContent=w.toFixed(2);
 $('export').disabled=!sectionGeometry;
 $('status').textContent=sectionGeometry?'有效三维实体，可以导出 STL。':points.length?'当前截面退化，移动 W 或旋转后再导出。':'切片未与实体相交，请向中心移动。';
 for(let i=0;i<6;i++){$('r'+i).value=angles[i];$('o'+i).textContent=Math.round(angles[i])+'°'}
 $('slice').value=w;dirty=false;
}
function download(data,name,type){const a=document.createElement('a');const url=URL.createObjectURL(new Blob([data],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
function makeSTL(target){
 if(!sectionGeometry)throw Error('无有效实体截面');
 if(!Number.isFinite(target)||target<10||target>300)throw Error('尺寸必须在 10–300 mm');
 const g=sectionGeometry.clone();g.rotateX(Math.PI/2);g.computeBoundingBox();
 const box=g.boundingBox,size=box.getSize(new THREE.Vector3()),factor=target/Math.max(size.x,size.y,size.z);
 g.translate(-(box.min.x+box.max.x)/2,-(box.min.y+box.max.y)/2,-box.min.z);g.scale(factor,factor,factor);g.computeVertexNormals();
 const mesh=new THREE.Mesh(g);mesh.updateMatrixWorld(true);
 const stl=new STLExporter().parse(mesh,{binary:true});g.dispose();return stl;
}
$('export').onclick=()=>{try{const target=Number($('size').value);const stl=makeSTL(target);download(stl,'hyperspace-'+current+'-w'+w.toFixed(2)+'-'+target+'mm.stl','model/stl');$('status').textContent='已导出 '+stl.getUint32(80,true)+' 个三角面的二进制 STL。';}catch(e){$('status').textContent=e.message}};
$('saveConfig').onclick=()=>download(JSON.stringify({version:1,...latest},null,2),'hyperspace-experiment.json','application/json');
for(let i=0;i<6;i++){const line=document.createElement('div');line.className='control'+(i>=3?' w':'');const label=document.createElement('label');label.htmlFor='r'+i;label.textContent=NAMES[i];const input=document.createElement('input');input.type='range';input.min=-180;input.max=180;input.step=1;input.value=angles[i];input.id='r'+i;input.setAttribute('aria-label',NAMES[i]+' 旋转角度');const out=document.createElement('output');out.id='o'+i;line.append(label,input,out);$('rotation').append(line);input.oninput=()=>{angles[i]=Number(input.value);dirty=true}}
document.querySelectorAll('.shapeBtn').forEach(b=>b.onclick=()=>{current=b.dataset.shape;document.querySelectorAll('.shapeBtn').forEach(x=>{const active=x===b;x.classList.toggle('active',active);x.setAttribute('aria-pressed',String(active))});w=0;dirty=true});
$('slice').oninput=()=>{w=Number($('slice').value);dirty=true};
$('center').onclick=()=>{w=0;dirty=true};
function setAnim(on){rotating=on;$('animate').textContent=on?'■ 停止旋转':'▶ 自动旋转 W';$('animate').setAttribute('aria-pressed',String(on));}
function setSweep(on){sweeping=on;$('sweep').textContent=on?'■ 暂停切片':'▶ 穿过空间';$('sweep').setAttribute('aria-pressed',String(on))}
$('animate').onclick=()=>setAnim(!rotating);
$('sweep').onclick=()=>setSweep(!sweeping);
$('reset').onclick=()=>{angles=[0,0,0,0,0,0];w=0;setAnim(false);setSweep(false);dirty=true};
$('showSection').onchange=()=>{dirty=true};
function frame(now){const dt=Math.min(.05,(now-last)/1000||0);last=now;
 if(rotating){angles[3]=(angles[3]+25*dt+180)%360-180;angles[4]=(angles[4]+13*dt+180)%360-180;angles[5]=(angles[5]+8*dt+180)%360-180;dirty=true}
 if(sweeping){w+=dir*.62*dt;if(w>=2.1){w=2.1;dir=-1}else if(w<=-2.1){w=-2.1;dir=1}dirty=true}
 if(dirty&&now-lastBuild>=28){update();lastBuild=now;}
 for(const view of [projection,cross])if(view.renderer){view.controls.update();view.renderer.render(view.scene,view.camera)}
 requestAnimationFrame(frame);
}
update();requestAnimationFrame(frame);
