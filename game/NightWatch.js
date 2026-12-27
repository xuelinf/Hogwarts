// First garret, M0008. Only the interior view of its eight lower dormers
// changes. Keep the original GLB translucency, sight lines, lead and framing.
export const watchPane = m => /^C • Garret • (honey|smoked)[0-3]$/.test(m.name);

const lowerDormers = `
  vec2 windowAxis = vCampus.xz-vec2(-26.825,5.114);
  float radius = length(windowAxis);
  float eyeRadius = length(cameraPosition.xz-vec2(-26.825,5.114));
  float within = (1.-smoothstep(14.34,14.78,eyeRadius))*
        (1.-smoothstep(2.04,3.64,abs(cameraPosition.y-124.48)));
  if(within>.001 && abs(vCampus.y-124.47)<1.03 && abs(radius-14.70)<.17){
    float a = atan(windowAxis.x,windowAxis.y);
    int k = int(mod(floor((a-.04)*1.59154943+.5)+10.,10.));
    // Angle, centre above the datum, full width and full height. Each
    // hand-blown light has four columns and five rows of real glass.
    const vec4 bay[10] = vec4[10](
      vec4(.04000,1.9362,1.0477,1.2646),vec4(.67710,2.0564,1.2314,1.4907),
      vec4(1.30052,1.8232,.9799,1.1838),vec4(0.,0.,1.,1.),
      vec4(2.54627,1.7020,1.0277,1.2368),vec4(3.18555,2.0058,1.2146,1.4629),
      vec4(3.81867,1.7933,1.0503,1.2694),vec4(4.43814,1.6689,1.0189,1.2322),
      vec4(0.,0.,1.,1.),vec4(5.69107,2.1114,1.3106,1.5731));
    vec4 frame = bay[k];
    vec2 xy = vec2(dot(windowAxis,vec2(cos(frame.x),-sin(frame.x))),
                   vCampus.y-122.46375-frame.y);
    vec2 uv = xy/frame.zw+vec2(.5);
    vec2 cells = uv*vec2(4.,5.);
    vec2 etched = fract(cells);
    vec2 seam = min(etched,1.-etched);
    float grime = 1.-smoothstep(.016,.128,min(seam.x,seam.y));
    float fringe = 1.-smoothstep(.017,.198,.5-max(abs(uv.x-.5),abs(uv.y-.5)));
    vec2 stock = xy+vec2(.411,.271)*frame.x;
    vec3 grain = texture2D(uGrain,stock*vec2(.772,.551)).rgb;
    vec2 drip = texture2D(uGrain,stock*vec2(1.283,.156)+.317).rg;
    float pane = fract(sin(dot(floor(cells)+frame.x,vec2(7.238,43.07)))*431.711);
    vec3 N = normalize(nonPerturbedNormal*mat3(viewMatrix));
    vec3 V = normalize(cameraPosition-vCampus);
    float edge = pow(1.-clamp(abs(dot(V,N)),.0,1.),3.);
    float sag = dot(etched-.5,etched-.5);
    float frost = clamp(.107*grime+.18*fringe+.09*grain.g+.071*drip.r,.0,.49);
    float oil = (.56+.54*grain.r+.24*pane)*(.9+.14*drip.g);
    vec3 cool = mix(vec3(.098,.172,.293),vec3(.043,.081,.145),uTwilight);
    vec3 sky = cool*(.72+.44*uv.y)*oil;
    vec3 gleam = min(vec3(.14),reflectedLight.directSpecular*.33+
                     reflectedLight.indirectSpecular*.22);
    vec3 embers = min(vec3(.23,.108,.052),totalEmissiveRadiance*.18);
    vec3 colour = sky+gleam+embers*(.12+.53*(1.-uv.y)+.25*pane);
    colour += vec3(.043,.052,.061)*(grime+frost+edge*.71);
    colour *= 1.-.49*fringe-.155*grime;
    // Resolve against the real terrace and skyline already in the framebuffer.
    float veil = clamp(.091+.109*pane+.13*sag+frost+.26*edge,.13,.739);
    outgoingLight = mix(outgoingLight,aerial(colour,vCampus),within);
    diffuseColor.a = mix(diffuseColor.a,veil,within);
  }
`;

export function watchGlass(shader){
  shader.fragmentShader='uniform sampler2D uGrain;\n'+shader.fragmentShader
     .replace('#include <opaque_fragment>',lowerDormers+'\n#include <opaque_fragment>');
}

// The chart gives the radius of the tower below. At this level the roof
// overhangs it, so the outer 3m of the deck need the measured inside radius.
export const watchBounds = `
   bool atWatch = abs(uEntry.y-122.46375)<.015 &&
                  dot(uEntry.xz-vec2(-27.,5.),uEntry.xz-vec2(-27.,5.))<.001;
   vec2 q = abs(local)-(atWatch ? vec2(14.97) : uWalls.xy);
`;

// Baked RGB is local irradiance on the settled board surface. The fourth
// channel is hemispherical visibility, including the near field below the
// shoulders of each chair leg, the orreries and the low instrument cases.
export const watchFloor = `
      if(atWatch){
         float open = clamp(ground.a,.0,1.);
         float contact = 1.-open;
         float f = wet*floorWeight;
         float wash = smoothstep(.06,.38,real.b);
         float glow = smoothstep(.051,.35,real.r);
         float facing = clamp(nw.y*1.1-.099,.6,1.);
         // Cool sky in the window shadows, warmth in the grazing reflection
         // of the lamps. Preserve the long grain in the darkest corners.
         ambient *= mix(vec3(1.),vec3(.853,.868,.922)*(.23+.77*open),f);
         diffuse *= 1.-f*(.068+.821*contact);
         glossy *= 1.-f*.89*contact;
         vec3 grazed = mix(vec3(1.),vec3(1.054,.994,.948),glow);
         real *= facing*grazed;
         glints *= (1.-.90*contact)*(.74+.16*glow);
         glossy += spec*real*(.019+.057*wash)*(1.-nv)*f*open;
      }
`;
