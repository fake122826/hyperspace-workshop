// Pure 4D geometry. No external effect, no simulated video.
export const PLANES = [[0,1],[0,2],[1,2],[0,3],[1,3],[2,3]];
export const NAMES = ['XY','XZ','YZ','XW','YW','ZW'];
export const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
export const sub=(a,b)=>a.map((x,i)=>x-b[i]);
export const norm=a=>Math.sqrt(dot(a,a));
const dist2=(a,b)=>dot(sub(a,b),sub(a,b));
const EPS=1e-8;
function edgeByDistance(v, d) {
 const e=[]; for(let i=0;i<v.length;i++) for(let j=i+1;j<v.length;j++) if(Math.abs(dist2(v[i],v[j])-d)<EPS) e.push([i,j]);return e;
}
export function shape(name) {
 let v, e, label;
 if(name==='tesseract'){
   v=Array.from({length:16},(_,i)=>Array.from({length:4},(_,j)=>i&(1<<j)?1:-1));
   e=edgeByDistance(v,4);label='超立方体 · 8-cell';
 } else if(name==='cross'){
   v=[];for(let i=0;i<4;i++)for(const s of [-1,1]){const a=[0,0,0,0];a[i]=1.6*s;v.push(a)}
   e=edgeByDistance(v,2*1.6*1.6);label='正十六胞体 · 16-cell';
 } else if(name==='simplex'){
   // Orthonormal Helmert basis for the zero-sum hyperplane of R^5.
   v=Array.from({length:5},(_,i)=>Array.from({length:4},(_,j)=>{
      const d=Math.sqrt((j+1)*(j+2));
      return 1.7*(i<=j?1/d:i===j+1?-(j+1)/d:0);
   }));e=edgeByDistance(v,2*1.7*1.7);label='正五胞体 · 5-cell';
 } else if(name==='24cell'){
   v=[];for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)for(const a of [-1,1])for(const b of [-1,1]){
     const p=[0,0,0,0];p[i]=a*1.15;p[j]=b*1.15;v.push(p)}
   e=edgeByDistance(v,2*1.15*1.15);label='正二十四胞体 · 24-cell';
 } else throw Error('Unknown shape');
 return {vertices:v,edges:e,label};
}
export function rotatePoint(p,degrees){
 const q=p.slice();
 for(let k=0;k<6;k++){const [i,j]=PLANES[k],a=(degrees[k]||0)*Math.PI/180,c=Math.cos(a),s=Math.sin(a),x=q[i],y=q[j];q[i]=c*x-s*y;q[j]=s*x+c*y}
 return q;
}
export function project4(p,d=3.8){
 if(d<=p[3])throw Error('Point beyond projection plane');
 const k=d/(d-p[3]); return [p[0]*k,p[1]*k,p[2]*k];
}
export function sectionPoints(vertices,edges,w,eps=1e-7){
 const result=[]; const add=p=>{const q=p.slice(0,3);if(!result.some(r=>dist2(q,r)<=eps*eps))result.push(q)};
 for(const p of vertices)if(Math.abs(p[3]-w)<=eps)add(p);
 for(const [i,j] of edges){const a=vertices[i],b=vertices[j],da=a[3]-w,db=b[3]-w;
   if((da<-eps&&db>eps)||(da>eps&&db<-eps)){
      const t=(w-a[3])/(b[3]-a[3]);add(a.map((x,k)=>x+t*(b[k]-x)));
   }
 }
 return result;
}
export function dimension(points,eps=1e-7){
 if(!points.length)return -1;const a=points[0],basis=[];
 for(const b of points.slice(1)){let v=sub(b,a);for(const u of basis){const t=dot(v,u);v=v.map((x,i)=>x-t*u[i]);}
   const n=norm(v);if(n>eps)basis.push(v.map(x=>x/n)); if(basis.length===3)break;
 }
 return basis.length;
}
