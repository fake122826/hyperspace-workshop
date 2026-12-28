import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {ConvexGeometry} from 'three/addons/geometries/ConvexGeometry.js';
import {STLExporter} from 'three/addons/exporters/STLExporter.js';
import {shape,rotatePoint,project4,sectionPoints,dimension,norm,sub} from '../core.mjs';
const near=(a,b,e=1e-5)=>assert.ok(Math.abs(a-b)<e, a+' != '+b);
function hull(points){return new ConvexGeometry(points.map(p=>new THREE.Vector3(...p)))}
function volume(g){const p=g.attributes.position,A=new THREE.Vector3(),B=A.clone(),C=A.clone();let v=0;
 for(let i=0;i<p.count;i+=3){A.fromBufferAttribute(p,i);B.fromBufferAttribute(p,i+1);C.fromBufferAttribute(p,i+2);v+=A.dot(B.cross(C))/6}return Math.abs(v)}
test('regular polytope edge and vertex counts',()=>{for(const [n,v,e] of [['tesseract',16,32],['simplex',5,10],['cross',8,24],['24cell',24,96]]){const s=shape(n);assert.equal(s.vertices.length,v);assert.equal(s.edges.length,e);const lens=s.edges.map(([i,j])=>norm(sub(s.vertices[i],s.vertices[j])));lens.forEach(l=>near(l,lens[0]));}});
test('SO(4) rotations preserve length and distance',()=>{for(const n of ['tesseract','simplex','cross','24cell']){const s=shape(n),v=s.vertices.map(p=>rotatePoint(p,[12,23,34,45,56,67]));s.vertices.forEach((p,i)=>near(norm(p),norm(v[i])));s.edges.forEach(([i,j])=>near(norm(sub(s.vertices[i],s.vertices[j])),norm(sub(v[i],v[j]))));}});
test('unrotated cube central and boundary slices have 8 vertices and volume 8',()=>{const s=shape('tesseract');for(const w of [-1,0,.5,1]){const p=sectionPoints(s.vertices,s.edges,w);assert.equal(p.length,8);assert.equal(dimension(p),3);near(volume(hull(p)),8)}assert.equal(sectionPoints(s.vertices,s.edges,1.01).length,0);});
test('cross-polytope central octahedron has six vertices and correct volume',()=>{const s=shape('cross'),p=sectionPoints(s.vertices,s.edges,0);assert.equal(p.length,6);near(volume(hull(p)),4*1.6**3/3);assert.equal(dimension(sectionPoints(s.vertices,s.edges,1.6)),0)});
test('rotated central slices form closed triangle meshes; STL face count accurate',()=>{for(const n of ['tesseract','simplex','cross','24cell']){const s=shape(n),v=s.vertices.map(p=>rotatePoint(p,[18,24,3,32,51,9])),p=sectionPoints(v,s.edges,0);assert.equal(dimension(p),3);const g=hull(p),pos=g.attributes.position;assert.ok(volume(g)>0);const key=i=>[pos.getX(i),pos.getY(i),pos.getZ(i)].map(x=>Math.round(x*1e6)).join(',');const counts=new Map();for(let i=0;i<pos.count;i+=3)for(let j=0;j<3;j++){const k=[key(i+j),key(i+(j+1)%3)].sort().join('|');counts.set(k,(counts.get(k)||0)+1)}assert.ok([...counts.values()].every(c=>c===2));const mesh=new THREE.Mesh(g);mesh.updateMatrixWorld(true);const stl=new STLExporter().parse(mesh,{binary:true});assert.equal(stl.byteLength,84+50*(pos.count/3));assert.equal(stl.getUint32(80,true),pos.count/3);g.dispose()}});
test('projection finite',()=>{for(const p of shape('tesseract').vertices)assert.ok(project4(rotatePoint(p,[10,13,19,45,65,90])).every(Number.isFinite))});
