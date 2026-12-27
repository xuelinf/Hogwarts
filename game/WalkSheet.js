// Lossless transport for the two regular navigation grids. These functions
// restore the original byte layouts before the Ground and Atlas constructors.
// The source Blob can be shared with a Worker without copying any expanded grid.
const LAND = 0x31444e4c, SURVEY = 0x31565253;
const corrupt = () => { throw new Error('漫游地面或地图数据与当前版本不符'); };

export function restoreLand(cfg, buffer) {
  const w = cfg.width, n = w * cfg.height, end = n * 2 + cfg.extras * 8;
  // Also accept the full offline sheet. A Worker can receive either variant
  // from its parent, regardless of the Worker URL's delivery query string.
  if (buffer.byteLength === end) return buffer;
  if (buffer.byteLength < 16) corrupt();
  const header = new Uint32Array(buffer, 0, 4);
  const large = header[3], extra = (16 + n + 2 * large + 3) & ~3;
  if (header[0] !== LAND || header[1] !== w || header[2] !== cfg.height ||
      large > n || extra + 8 * cfg.extras !== buffer.byteLength) corrupt();
  const narrow = new Int8Array(buffer, 16, n);
  const low = new Uint8Array(buffer, 16 + n, large);
  const high = new Uint8Array(buffer, 16 + n + large, large);
  const output = new ArrayBuffer(end);
  const grid = new Uint16Array(output, 0, n);
  let j = 0;
  for (let i = 0; i < n; i++) {
    let value = narrow[i];
    if (value === -128) value = low[j] | (high[j++] << 8);
    grid[i] = value + (i < w ? 0 : grid[i - w]);
  }
  if (j !== large) corrupt();
  const packed = new Uint32Array(buffer, extra);
  const floors = new Uint32Array(output, n * 2);
  let id = 0;
  for (let i = 0; i < packed.length; i += 2) {
    id += packed[i];
    if (id >= n) corrupt();
    floors[i] = id;
    floors[i + 1] = packed[i + 1];
  }
  return output;
}

export function restoreSurvey(cfg, buffer) {
  const w = cfg.width / 2, h = cfg.height / 2, n = w * h;
  if (buffer.byteLength === 2 * n) return buffer;
  if (buffer.byteLength !== 12 + 2 * n) corrupt();
  const header = new Uint32Array(buffer, 0, 3);
  if (header[0] !== SURVEY || header[1] !== w || header[2] !== h) corrupt();
  const zone = new Uint8Array(buffer, 12, n);
  const light = new Uint8Array(buffer, 12 + n, n);
  const out = new Uint8Array(2 * n);
  for (let i = 0; i < n; i++) {
    out[2 * i] = zone[i];
    out[2 * i + 1] = light[i] + (i < w ? 0 : out[2 * (i - w) + 1]);
  }
  return out.buffer;
}
