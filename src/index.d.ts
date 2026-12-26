/** Public interfaces for the campus asset kit. All distances in metres. Frames 1…1440 at 24 Hz. */
import * as T from 'three';
export type XYZ=[number,number,number];
export type Bounds=[XYZ,XYZ];
export interface Counts {
  sceneTriangles:number; vertices:number; objects:number; instances:number; storedTriangles:number;
  animationChannels:number; bytes:number; decodedGeometry:number; nodes:number; primitives:number;
}
export interface ZoneInfo extends Omit<Counts,'objects'|'instances'|'animationChannels'> {
  id:string;label:string;file:string;sha256:string;bounds:Bounds;materials:number;meshes:number;
  textures:string[];objects?:number;instances?:number;animationChannels?:number;
}
export interface Manifest {
  project:string;release:string;formatVersion:1;units:'m';up:XYZ;north:XYZ;basis:string;coordinateOrigin:XYZ;
  source:number;fps:24;frames:1440;rest:1198;zones:ZoneInfo[];counts:Counts;
  presets:Record<string,string[]>;data:Record<keyof Datasets,string>;selection?:string[];
  sky:Record<string,string>;reflections:Record<string,string>;
}
export interface Zone {
  id:string;meta:ZoneInfo;group:T.Group;ids:string[];materials:Set<T.Material>;
  clips:T.AnimationClip[];mixer:T.AnimationMixer|null;actions:T.AnimationAction[];
}
export interface Entry {
  id:string;zone:string;name:string;owner?:string;count?:number;parent?:string|null;
  mesh?:string;triangles?:number;channels?:string[];bounds?:Bounds;
}
export interface Station {
  id:string;title:string;name:string;preset:string;frame:number;position:XYZ;direction:XYZ;
  lens:number;fstop:number;focus:number;ev:number;exposure?:number;
}
export interface Stations { gateMM:number;up:'Y';positions:Station[] }
export interface Feature {id:string;title:string;name:string;eye?:XYZ;to?:XYZ;lens?:number;preset?:string;frame?:number;exposure?:number}
export interface Track {id:string;title:string;name:string;first:number;last:number;samples:number[][]}
export interface Walk extends Track {
  origin:string;destination:string;lens:number;distance:number;explain:string;
  timing:{first:number;last:number;seconds:number;speed:number;eyeline:number[]};
}
export interface Walks {
  gateMM:number;fps:number;units:'m';layout:string[];paths:Walk[];
  nodes:Record<string,{title:string;station:string;eye:XYZ}>;
}
export interface Lamp {
  name:string;type:'POINT'|'AREA'|'SUN'|'SPOT';group:string;matrix:number[];position:XYZ;
  energy:number;color:XYZ;radius:number;hidden:boolean;poseTrack?:number;energyTrack?:number;colorTrack?:number;
  width?:number;height?:number;cone?:number;blend?:number;spread?:number;
}
export interface FloorMap {
  width:number;height:number;x0:number;z0:number;level:number;cell:number;empty:number;unit:number;step:number;
  radius:number;rest:number;cells:number;area:number;packed:string;
  graph:{columns:number;rows:number;stride:number;directions:number[][];links:number;vertices:number;packed:string};
}
export interface Datasets {
  stations:Stations;objects:Entry[];walks:Walks;
  cinematics:{gateMM:number;layout:string[];tracks:Array<Track & {preset:string}>};
  lights:{frame:number;keys:number[];fps:number;frames:number;lamps:Lamp[];power:string;poses:string;colors:string};
  emission:{curves:string[];frames:number;fps:number;rest:number;path:string};
  canopy:{frames:number;names:string[];layout:unknown;rest:unknown};
  artwork:{file:string;panels:number;samples:number;sha256:string;resolution:number[];uv:Record<string,unknown>};
  receivers:Array<{zone:string;uid:string;source:string;file:string;sha256:string}>;
  floor:FloorMap;
}
export interface SourceObject extends T.Object3D {userData:Record<string,unknown> & {uid:string;zone:string;sourceName:string}}
export interface LoadProgress {id:string;done:number;count:number;bytes:number;total:number;progress:number}
export type ProgressCallback=(p:LoadProgress)=>void;
export interface CampusOptions {anisotropy?:number;concurrency?:number;sourceCacheBytes?:number}
export interface CampusEvents {frame:{frame:number};load:{zone:Zone};unload:{zone:Zone};dispose:{}}
export interface Pick extends T.Intersection {uid:string;node:SourceObject;zone:string;sourceInstanceId?:number}
export class Campus extends T.EventDispatcher<CampusEvents> {
  constructor(root:URL,manifest:Manifest,options?:CampusOptions);
  readonly base:URL;readonly manifest:Manifest;readonly root:T.Group;readonly frame:number;readonly closed:boolean;
  readonly meta:Map<string,ZoneInfo>;readonly nodes:Map<string,SourceObject>;readonly zones:Map<string,Zone>;
  readonly pinnedFrames:Map<string,number>;readonly options:Required<CampusOptions>;
  url(file:string):string;
  data<K extends keyof Datasets>(name:K):Promise<Datasets[K]>;
  floats(file:string):Promise<Float32Array>;
  get(uid:string):SourceObject|undefined;
  find(needle:string|((object:SourceObject)=>boolean)):SourceObject[];
  loadZone(id:string):Promise<Zone>;
  load(ids:string|string[],onProgress?:ProgressCallback):Promise<this>;
  loadPreset(id:string,options?:{replace?:boolean;onProgress?:ProgressCallback}):Promise<this>;
  loadAll(onProgress?:ProgressCallback):Promise<this>;
  pinZoneFrame(id:string,frame:number|null):this;
  setDoor(progress:number|null):this;
  seekFrame(frame:number):this;
  advance(seconds:number):this;
  pick(raycaster:T.Raycaster,zones?:string[]):Pick|null;
  unload(id:string):boolean;
  dispose():void;
}
export function ownerOf(o:T.Object3D|null):SourceObject|null;
export function openCampus(base?:string|URL,options?:CampusOptions):Promise<Campus>;
export function setLens(camera:T.PerspectiveCamera,mm:number,gate?:number):void;
export function placeCamera(camera:T.PerspectiveCamera,shot:Station):void;
export function follow(camera:T.PerspectiveCamera,track:Track,frame:number):void;
export const features:Feature[];
export const interiors:Set<string>;
export function viewsById(stations:Stations):Map<string,Station>;
export function exposureOf(s:PickExposure):number;
export type PickExposure={preset:string;exposure?:number};
export const walkAreas:Record<string,string[]>;
export function spaceAt(pos:{x:number;y:number;z:number}):string;
export interface LightSample {energy:number;matrix:T.Matrix4;position:T.Vector3;color:T.Color;source:Lamp}
export interface LightBank {
  lamps:Lamp[];index:Map<string,number>;
  sample(id:string|number,frame?:number,target?:Partial<LightSample>):LightSample;
}
export function loadLights(campus:Campus):Promise<LightBank>;
export interface Mist {gain:number}
export interface Look {
  sky:T.Mesh;mist:Mist;lightRig:LightBank;points:T.PointLight[];
  water:{readonly present:boolean;enabled(value:boolean):void;capture(scene:T.Scene,camera:T.PerspectiveCamera,width?:number,height?:number,culler?:Visibility|null):void};
  uniforms:Record<string,{value:unknown}>;
  tune(options?:{outside?:boolean;dusk?:number|null;light?:number}):void;
  setRoom(name:string):Promise<void>;
  update(camera:T.PerspectiveCamera,time:number,force?:boolean):void;
  dispose():void;
}
export function approximateDusk(frame:number):number;
export function createLook(scene:T.Scene,campus:Campus,renderer:T.WebGLRenderer):Promise<Look>;
export class Photography {
  constructor(renderer:T.WebGLRenderer,options?:{samples?:number});
  mist:Mist|null;stats:{triangles?:number;calls?:number};
  setSize(w:number,h:number):void;
  lens(shot:{lens:number;fstop?:number;focus?:number}|null,enabled:boolean):void;
  still(scene:T.Scene,camera:T.PerspectiveCamera,output?:T.WebGLRenderTarget|null):void;
  draw(scene:T.Scene,camera:T.PerspectiveCamera,output?:T.WebGLRenderTarget|null):void;
  dispose():void;
}
export function loadHorizon(campus:Campus):Promise<Horizon>;
export class Horizon {
  constructor(campus:Campus,bounds:Int16Array);
  enabled:boolean;
  prepare(camera:T.PerspectiveCamera):boolean;
  blocked(x:number,y:number,z:number,radius:number):boolean;
}
export interface CullInfo {kept:number;total:number;culled:number;hiddenByHills?:number}
export class Visibility {
  constructor(campus:Campus,options?:{minPixels?:number;horizon?:Horizon|null});
  horizon:Horizon|null;minPixels:number;dirty:boolean;stats?:CullInfo;
  update(camera:T.PerspectiveCamera,height?:number,force?:boolean):CullInfo;
  dispose():void;
}
export class ZoneBytes {
  constructor(reader?:(url:string)=>Promise<ArrayBuffer>);
  read(url:string):Promise<ArrayBuffer>;
  clear():void;
}
export interface PropOptions {
  family?:boolean;origin?:'auto'|'world'|'pivot'|'center'|'base';instanceId?:number|null;cache?:ZoneBytes|null;
}
export function extractGLB(campus:Campus,zone:string,options?:PropOptions & {uid?:string|null}):Promise<Blob>;
export function loadProp(campus:Campus,uid:string,options?:PropOptions):Promise<PropTemplate>;
export interface Actor {
  root:T.Group;body:T.Group;mixer:T.AnimationMixer;actions:T.AnimationAction[];frame:number;
  seekFrame(frame:number):this;advance(dt:number):this;dispose():void;
}
export class PropTemplate {
  constructor(gltf:{scene:T.Group;animations:T.AnimationClip[];parser:{json:unknown}},record:Entry);
  entry:Entry;offset:T.Vector3;source:T.Group;clips:T.AnimationClip[];children:Set<Actor>;disposed:boolean;
  instantiate(options?:{frame?:number;world?:boolean;copyMaterials?:boolean}):Actor;
  dispose():void;
}
export function loadFloor(campus:Campus):Promise<Floor>;
export class Floor {
  constructor(meta:FloorMap,heights:Int16Array,edges:Uint8Array);
  meta:FloorMap;
  cell(i:number,j:number):number|null;
  height(x:number,z:number):number|null;
  point(i:number,j:number):T.Vector3|null;
  nearest(x:number,z:number,range?:number):T.Vector3|null;
  clear(ax:number,az:number,bx:number,bz:number):boolean;
  move(eye:T.Vector3,dx:number,dz:number,height?:number):boolean;
  path(start:{x:number;z:number},end:{x:number;z:number}):T.Vector3[]|null;
}
export function routeBetween(walks:Walks,origin:string,destination:string):{legs:Array<{from:string;to:string;id:string;reverse:boolean}>;metres:number}|null;
export class RigidColliders {
  constructor(campus:Campus);
  attach(zone:string,ids?:string[]|null):this;
  detach(zone:string):void;
  test(a:T.Vector3,b:T.Vector3,radius?:number):{object:T.Mesh;node:SourceObject;uid:string;index:number;point:T.Vector3;distance:number;normal:T.Vector3;penetration:number}|null;
  hit(raycaster:T.Raycaster):(T.Intersection & {uid:string;node:SourceObject})|null;
  dispose():void;
}
export class GreatDoor {
  constructor(campus:Campus);
  readonly engaged:boolean;leaves:string[];speed:number;value:number;goal:number;
  set(value:number):this;toggle():this;update(dt:number):void;release():void;
}
