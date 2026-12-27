// World metres. Both the packed and full decks share the same foundation
// planes. The survey, the walk grid and the DCC master use these grades.
export function cutBack(p){
 for(let k=0;k<p.count;k++){
   const x=p.getX(k);
   if(x<-297.03&&x>-308.97){
     const dx=x+303,dz=p.getZ(k)+8,r2=dx*dx+dz*dz;
     if(r2>=5.97*5.97)continue;
     const h=p.getY(k);
     if(h<=66.885)continue;
     const d=Math.max(0,(r2-4.61*4.61)/(5.97*5.97-4.61*4.61));
     p.setY(k,66.885+(h-66.885)*d*d*(3-2*d));
   }else if(x>189&&x<263&&p.getY(k)>42.89){
     const u=(x-226)/36.217,v=(p.getZ(k)+274)/84.348;
     if(u*u+v*v<1.003)p.setY(k,42.843);
   }
 }
 p.needsUpdate=true;
}
