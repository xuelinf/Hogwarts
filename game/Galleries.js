import * as T from 'three';
import {retracted,travel} from './Crossings.js';

// The original second floor has two articulated guards. Use the same
// sleeve, ironwork, rails and nested stages at the other six arrivals.
// One instanced draw per material and nested stage, sharing vertex buffers.
const h=Math.PI*.5;
const locks=[
 [0,-32.7,60.4,-.7,-h],[1,-21.3,60.4,10.7,2*h],
 [4,-32.7,72.5,10.7,h],[5,-21.3,72.5,-.7,2*h],
 [6,-21.3,78.5,10.7,h],[7,-32.7,78.5,-.7,0]
];
const m=new T.Matrix4(),clip=new T.Frustum();
const sphere=new T.Sphere(new T.Vector3(),1.26);
export class Galleries{
 constructor(){
   this.groups=[];this.stages=Array.from({length:7},()=>[]);
   this.visible=[];this.values=[];this.casing=null;
 }
 prepare(c){
   const source=c.get('M1786');
   if(source===this.casing)return;
   this.casing=source;
   for(const list of this.stages)list.length=0;
   this.visible.length=this.values.length=0;
   if(!source)return;
   const root=source.parent;
   for(let j=0;j<=6;j++){
      c.get('M'+(1786+j)).traverse(o=>{
        if(!o.isMesh)return;
        const piece=new T.InstancedMesh(o.geometry,o.material,6);
        piece.name='Landing guards · '+j;
        piece.frustumCulled=false;piece.matrixAutoUpdate=false;
        piece.instanceMatrix.setUsage(T.DynamicDrawUsage);
        piece.castShadow=o.castShadow;piece.receiveShadow=o.receiveShadow;
        piece.visible=false;
        this.stages[j].push(piece);root.add(piece);
      });
   }
 }
 update(c,cam,gates){
   this.prepare(c);
   if(!this.casing)return;
   clip.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
   let n=0,changed=false;
   const order=this.visible,values=this.values;
   for(const gate of locks){
      const [i,x,y,z,angle]=gate;
      sphere.center.set(x+1.53*Math.cos(angle),y+.41,z-1.53*Math.sin(angle));
      if(!clip.intersectsSphere(sphere))continue;
      if(order[n]!==gate||values[n]!==gates[i])changed=true;
      order[n]=gate;values[n++]=gates[i];
   }
   if(!changed&&order.length===n)return;
   order.length=n;
   for(let j=0;j<=6;j++){
      const list=this.stages[j];
      for(let k=0;k<n;k++){
         const [,x,y,z,angle]=order[k];
         const dh=j?retracted[j-1]-66+travel[j-1]*values[k]:0;
         m.makeRotationY(angle).setPosition(x,y+dh,z);
         for(const part of list)part.setMatrixAt(k,m);
      }
      for(const part of list){
         part.count=n;part.visible=n>0;part.instanceMatrix.needsUpdate=true;
      }
   }
 }
}
