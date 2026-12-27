/* Software HZB, built from the current eye. Opaque occluders only.
 * No previous-frame visibility and no depth readback. Only discard a whole,
 * expanded projected bound when every test sample is closer to the eye. */
typedef unsigned int U;
typedef unsigned short H;
typedef struct Vec {float x,y,z;} Vec;
typedef struct Cell {Vec lo,hi;U start,n;} Cell;
typedef struct Camera {float m[16];Vec at;float fx,fy;} Camera;
#define W 224
#define HGT 128
#define NEAR .086f
#define PW 28
#define PH 16
#define PACKET 48000
#define min(a,b) __builtin_fminf((a),(b))
#define max(a,b) __builtin_fmaxf((a),(b))
static Camera eye;
static float pix[W*HGT],coarse[PW*PH];
static U numCells,activeCount,active[PACKET],faceCount;
static Cell* cells;
static Vec* vertices;
static float radius=-1;
// Coarse silhouettes are used ONLY for proving occlusion. Dropping tiny
// blockers can reveal more of the original artwork but cannot hide it.
static unsigned char limit[PACKET][6];
static U picked[PACKET];
static inline float d2(float a){return a*a;}
static void classify(U j){
  Cell c=cells[j];
  if(c.n>63)return;
  Vec tmp[3*64];unsigned char rank[64],n[7]={0},base[7];
  Vec* source=vertices+3*c.start;
  for(U i=0;i<c.n;i++){
    Vec *v=source+3*i;
    Vec a={v[1].x-v->x,v[1].y-v->y,v[1].z-v->z};
    Vec b={v[2].x-v->x,v[2].y-v->y,v[2].z-v->z};
    float area=.25f*(d2(a.y*b.z-a.z*b.y)+d2(a.z*b.x-a.x*b.z)+d2(a.x*b.y-a.y*b.x));
    U lev=area>d2(11.5f)?0:area>d2(5.f)?1:area>d2(2.4f)?2:
          area>d2(1.16f)?3:area>d2(.62f)?4:area>d2(.32f)?5:6;
    rank[i]=lev;n[lev]++;
  }
  base[0]=0;
  for(U k=0;k<6;k++)limit[j][k]=base[k+1]=base[k]+n[k];
  for(U i=0;i<c.n;i++){
    U start=3*base[rank[i]]++;
    for(U k=0;k<3;k++)tmp[start+k]=source[3*i+k];
  }
  for(U i=0;i<3*c.n;i++)source[i]=tmp[i];
}
static Vec last;
extern unsigned char __heap_base;
unsigned char* store(){return &__heap_base;}
Camera* settings(){return &eye;}
U install(){
  U* header=(U*)store();
  numCells=header[0];
  cells=(Cell*)(header+2);
  H *src=(H*)(cells+numCells);
  vertices=(Vec*)src;
  if(numCells>PACKET)return 0;
  // Expand from 16-bit cluster-relative coordinates once, backwards in-place.
  for(int j=(int)numCells-1;j>=0;j--){
    Cell c=cells[j];float x=c.lo.x,y=c.lo.y,z=c.lo.z;
    float dx=(c.hi.x-x)*(1.f/65535),dy=(c.hi.y-y)*(1.f/65535),dz=(c.hi.z-z)*(1.f/65535);
    for(int t=(int)((c.start+c.n)*3)-1;t>=(int)(c.start*3);t--){
        H a=src[3*t],b=src[3*t+1],e=src[3*t+2];
        vertices[t]=(Vec){x+dx*a,y+dy*b,z+dz*e};
    }
  }
  for(U j=0;j<numCells;j++)classify(j);
  return header[1];
}
static inline float dist(Vec a, Vec b){return d2(a.x-b.x)+d2(a.y-b.y)+d2(a.z-b.z);}
static inline void local(float r) {
  if(r==radius&&dist(last,eye.at)<12.25f)return;
  radius=r;last=eye.at;
  activeCount=0;
  for(U j=0;j<numCells;j++){
    const Cell* c=cells+j;
    float x=max(0.f,max(c->lo.x-last.x,last.x-c->hi.x));
    float y=max(0.f,max(c->lo.y-last.y,last.y-c->hi.y));
    float z=max(0.f,max(c->lo.z-last.z,last.z-c->hi.z));
    float d=x*x+y*y+z*z;
    if(d>=d2(r+3.5f))continue;
    U n=c->n;
    if(r>90.f&&n<=63){
       U tier=d>d2(230)?0:d>d2(187)?1:d>d2(143)?2:d>d2(105)?3:d>d2(84)?4:d>d2(64)?5:6;
       if(tier<6)n=limit[j][tier];
    }
    if(n){picked[activeCount]=n;active[activeCount++]=j;}
  }
}
static inline Vec transform(Vec v){
 const float* m=eye.m;
 return (Vec){m[0]*v.x+m[4]*v.y+m[8]*v.z+m[12],m[1]*v.x+m[5]*v.y+m[9]*v.z+m[13],m[3]*v.x+m[7]*v.y+m[11]*v.z+m[15]};
}
static inline Vec project(Vec v){
 const float w=1.f/v.z;
 return (Vec){(v.x*w+1.f)*(W*.5f)-.5f,(v.y*w+1.f)*(HGT*.5f)-.5f,w};
}
static inline int out(Vec a){
  return (a.x < -a.z)|((a.x>a.z)<<1)|((a.y< -a.z)<<2)|((a.y>a.z)<<3)|((a.z<NEAR)<<4);
}
static inline int culled(Cell* c){
 int flags=31;
 for(int i=0;i<8&&flags;i++)flags&=out(transform((Vec){i&1?c->lo.x:c->hi.x,i&2?c->lo.y:c->hi.y,i&4?c->lo.z:c->hi.z}));
 return flags;
}
static inline Vec cut(Vec a,Vec b) {
 const float w=(NEAR-a.z)/(b.z-a.z);
 return (Vec){a.x+(b.x-a.x)*w,a.y+(b.y-a.y)*w,NEAR};
}
static inline void tri(Vec a,Vec b,Vec c){
 const float abx=b.x-a.x,aby=b.y-a.y,acx=c.x-a.x,acy=c.y-a.y;
 const float area=abx*acy-aby*acx;
 if(__builtin_fabsf(area)<.014f)return;
 const int x0=(int)max(0.f,__builtin_ceilf(min(min(a.x,b.x),c.x))),x1=(int)min(W-1.f,__builtin_floorf(max(max(a.x,b.x),c.x)));
 const int y0=(int)max(0.f,__builtin_ceilf(min(min(a.y,b.y),c.y))),y1=(int)min(HGT-1.f,__builtin_floorf(max(max(a.y,b.y),c.y)));
 if(x1<x0||y1<y0)return;
 const float r=1.f/area,dz1=b.z-a.z,dz2=c.z-a.z;
 const float dbx=acy*r,dby=-acx*r,dcx=-aby*r,dcy=abx*r;
 const float B=(x0-a.x)*dbx+(y0-a.y)*dby,C=(x0-a.x)*dcx+(y0-a.y)*dcy;
 for(int y=y0;y<=y1;y++){
    float wb=B+(y-y0)*dby,wc=C+(y-y0)*dcy;
    float *row=pix+y*W;
    for(int x=x0;x<=x1;x++,wb+=dbx,wc+=dcx){
      if((wb>=-.000018f)&(wc>=-.000018f)&(wb+wc<=1.000018f))
         row[x]=max(row[x],a.z+wb*dz1+wc*dz2);
    }
 }
}
static inline void draw(Vec a,Vec b,Vec c){
 if(out(a)&out(b)&out(c))return;
 if(min(a.z,min(b.z,c.z))>=NEAR){tri(project(a),project(b),project(c));return;}
 Vec vs[]={a,b,c,a};Vec v[5];int n=0;
 for(int j=0;j<3;j++){
    if(vs[j].z>=NEAR)v[n++]=project(vs[j]);
    if((vs[j].z>=NEAR)!=(vs[j+1].z>=NEAR))v[n++]=project(cut(vs[j],vs[j+1]));
 }
 if(n>=3)tri(v[0],v[1],v[2]);
 if(n==4)tri(v[0],v[2],v[3]);
}
U build(float distance){
 local(distance);
 faceCount=0;
 for(int j=0;j<W*HGT;j++)pix[j]=0;
 for(U k=0;k<activeCount;k++){
   Cell *c=cells+active[k];
   if(culled(c))continue;
   U n=picked[k];faceCount+=n;
   Vec* p=vertices+c->start*3;
   for(U l=0;l<n;l++,p+=3)draw(transform(p[0]),transform(p[1]),transform(p[2]));
 }
 for(int row=0;row<PH;row++)for(int col=0;col<PW;col++){
   float z=1e4f;
   for(int y=row*8;y<row*8+8&&z>0;y++)for(int x=col*8;x<col*8+8;x++)z=min(z,pix[y*W+x]);
   coarse[row*PW+col]=z;
 }
 return faceCount;
}
static inline int hidden(float l,float b,float r,float t,float d){
  if(d<3.4f||r< -1.001f||l>1.001f||t< -1.001f||b>1.001f)return 0;
  const int x0=(int)max(0.f,(1.f+l)*(.5f*W)-1.98f),y0=(int)max(0.f,(1.f+b)*(.5f*HGT)-1.98f);
  const int x1=(int)min(W-1,(1.f+r)*(.5f*W)+1.98f),y1=(int)min(HGT-1,(1.f+t)*(.5f*HGT)+1.98f);
  const float test=1.038f/(d-.21f);
  for(int i=y0/8;i<=y1/8;i++)for(int j=x0/8;j<=x1/8;j++){
     if(coarse[i*PW+j]>test)continue;
     int xe=(j*8+7)<x1?j*8+7:x1,ye=(i*8+7)<y1?i*8+7:y1;
     for(int y=i*8>y0?i*8:y0;y<=ye;y++)for(int x=j*8>x0?j*8:x0;x<=xe;x++)
        if(pix[y*W+x]<=test)return 0;
  }
  return 1;
}
int ball(float x,float y,float z,float r){
 Vec c=transform((Vec){x,y,z});
 if(c.z-r<3.4f)return 0;
 float dx=r*eye.fx,dy=r*eye.fy;
 float a=1.f/(c.z-r),b=1.f/(c.z+r);
 return hidden((c.x-dx)*(c.x<dx?a:b),(c.y-dy)*(c.y<dy?a:b),(c.x+dx)*(c.x> -dx?a:b),(c.y+dy)*(c.y> -dy?a:b),c.z-r);
}
int box(float x,float y,float z,float a,float b,float c){
 // At the top of a spire, an arch in the distant skyline can subtend
 // less than a single depth tile. Preserve its silhouette.
 if(eye.at.y>126.f){
   float dx=(x+a)*.5f-eye.at.x,dz=(z+c)*.5f-eye.at.z;
   if(dx*dx+dz*dz>85.f*85.f)return 0;
 }
 float l=1e6f,d=1e6f,r=-1e6f,u=-1e6f,w=1e6f;
 for(int i=0;i<8;i++){
   Vec v=transform((Vec){i&1?x:a,i&2?y:b,i&4?z:c});
   if(v.z<3.4f)return 0;
   float f=1.f/v.z;
   l=min(l,v.x*f);r=max(r,v.x*f);d=min(d,v.y*f);u=max(u,v.y*f);w=min(w,v.z);
 }
 return hidden(l,d,r,u,w);
}
