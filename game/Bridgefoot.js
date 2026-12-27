// Local ENU mask only. Talus and the turn around the exposed headland
// below the clock garth fit inside x (-117, -69), n (2, 93), h (3, 54).
// All inputs are already read by the shared rock and pine-duff shader.
export const bridgefoot=`
  if(ph.x> -117. && ph.x< -69. && ph.y>2. && ph.y<93. && ph.z>3. && ph.z<54.){
    vec3 westBank=smoothstep(vec3(-117.,2.,3.),vec3(-107.,14.5,10.),ph)
                 *(vec3(1.)-smoothstep(vec3(-76.,81.,50.),vec3(-69.,93.,54.),ph));
    float slateMask=westBank.x*westBank.y*westBank.z;
    float wSlip=dot(ph,vec3(-.104,.194,1.));
    float wRecess=(belt.g-.5)*.614+(flakes.g-.5)*.357+(gravel.r-.5)*.143;
    float wLamina=abs(fract(.205*wSlip+.549*wRecess)-.5);
    float wJoint=1.-smoothstep(.021,.158,wLamina);
    float wSill=.158*stria.r+.535*stria.g+.307*stria.b;
    float wDamp=smoothstep(.16,.641,.417-.546*wRecess+.118*(belt.r-.5));
    float wLip=smoothstep(.419,.911,sourceN.z+.54*wRecess);
    float wBase=smoothstep(4.,20.,ph.z+6.54*wRecess);
    float wApron=smoothstep(10.,27.,ph.z+5.86*wRecess);
    float wSoil=.35+.621*smoothstep(.029,.441,wSill)+.448*wRecess;
    vec3 wMineral=mix(vec3(.121,.096,.078),vec3(.104,.096,.105),wApron);
    wMineral*=clamp(wSoil,.318,1.182)*(1.-.293*wJoint-.193*wDamp);
    vec3 wTurf=vec3(.063,.058,.033)*(.321+1.61*flakes.g+.51*wRecess);
    wMineral=mix(wMineral,wTurf,wLip*(.169+.661*wDamp));
    float wMass=slateMask*(.319+.496*wBase)*(1.-.437*duff);
    diffuseColor.rgb=mix(diffuseColor.rgb,wMineral,wMass);
    roughnessFactor=mix(roughnessFactor,.854-.247*wDamp,wMass);
    rn+=wMass*(rocks*1.88+vec3(gravel.ba-.5,flakes.g-.5)*.316);
  }
`;
