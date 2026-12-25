#include <math.h>
// uv in Pixeln; schreibt Dreiecksnummer und Baryzentrik
void rast(int nt,const int*F,const float*uv,int S,int*T,float*B){for(int i=0;i<S*S;i++)T[i]=-1;for(int t=0;t<nt;t++){const float*a=uv+2*F[3*t],*b=uv+2*F[3*t+1],*c=uv+2*F[3*t+2];float d=(b[0]-a[0])*(c[1]-a[1])-(c[0]-a[0])*(b[1]-a[1]);if(fabsf(d)<1e-9)continue;
int x0=floorf(fminf(a[0],fminf(b[0],c[0]))-1),x1=ceilf(fmaxf(a[0],fmaxf(b[0],c[0]))+1),y0=floorf(fminf(a[1],fminf(b[1],c[1]))-1),y1=ceilf(fmaxf(a[1],fmaxf(b[1],c[1]))+1);if(x0<0)x0=0;if(y0<0)y0=0;if(x1>S-1)x1=S-1;if(y1>S-1)y1=S-1;
for(int y=y0;y<=y1;y++)for(int x=x0;x<=x1;x++){float px=x+.5f,py=y+.5f;float v=((px-a[0])*(c[1]-a[1])-(c[0]-a[0])*(py-a[1]))/d,w=((b[0]-a[0])*(py-a[1])-(px-a[0])*(b[1]-a[1]))/d,u=1-v-w;float e=-0.0f;if(u>=e&&v>=e&&w>=e){int i=y*S+x;T[i]=t;B[3*i]=u;B[3*i+1]=v;B[3*i+2]=w;}}}}
