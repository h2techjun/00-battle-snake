/**
 * Battle Snake icon generator
 * Generates icons/icon-192.png and icons/icon-512.png using pure Node.js
 * Run: node generate-icons.js
 */
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

// CRC32
const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[n] = c;
}
function crc32(buf) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = crcTable[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function chunk(type, data) {
  const t = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const crcBuf = Buffer.alloc(4); crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crcBuf]);
}
function makePNG(w, h, pixels) {
  const sig = Buffer.from([137,80,78,71,13,10,26,10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w,0); ihdr.writeUInt32BE(h,4);
  ihdr[8]=8; ihdr[9]=6; // 8-bit RGBA
  const rows = [];
  for (let y=0;y<h;y++) {
    rows.push(0);
    for (let x=0;x<w;x++) {
      const i=(y*w+x)*4;
      rows.push(pixels[i],pixels[i+1],pixels[i+2],pixels[i+3]);
    }
  }
  const compressed = zlib.deflateSync(Buffer.from(rows), { level: 6 });
  return Buffer.concat([sig, chunk('IHDR',ihdr), chunk('IDAT',compressed), chunk('IEND',Buffer.alloc(0))]);
}

// ----- Drawing helpers -----
function setPixel(pixels, w, h, x, y, r, g, b, a=255) {
  x=Math.round(x); y=Math.round(y);
  if (x<0||x>=w||y<0||y>=h) return;
  const i=(y*w+x)*4;
  // Alpha blend over existing
  const srcA=a/255, dstA=pixels[i+3]/255;
  const outA=srcA+(dstA*(1-srcA));
  if (outA<0.001) return;
  pixels[i]   = Math.round((r*srcA + pixels[i  ]*dstA*(1-srcA))/outA);
  pixels[i+1] = Math.round((g*srcA + pixels[i+1]*dstA*(1-srcA))/outA);
  pixels[i+2] = Math.round((b*srcA + pixels[i+2]*dstA*(1-srcA))/outA);
  pixels[i+3] = Math.round(outA*255);
}

// Draw filled circle with anti-alias edge
function drawCircle(pixels, w, h, cx, cy, r, r2, g2, b2, a2) {
  for (let y=Math.floor(cy-r-1); y<=Math.ceil(cy+r+1); y++) {
    for (let x=Math.floor(cx-r-1); x<=Math.ceil(cx+r+1); x++) {
      const dx=x-cx, dy=y-cy;
      const dist=Math.sqrt(dx*dx+dy*dy);
      if (dist<=r) {
        const edge=Math.max(0,Math.min(1, r-dist));
        setPixel(pixels,w,h,x,y,r2,g2,b2,Math.round(a2*Math.min(1,edge+0.2)));
      }
    }
  }
}

// Draw thick line with anti-alias
function drawLine(pixels, w, h, x1,y1,x2,y2, thick, r,g,b,a=255) {
  const dx=x2-x1, dy=y2-y1;
  const len=Math.sqrt(dx*dx+dy*dy);
  if (len===0) return;
  const nx=-dy/len, ny=dx/len; // normal
  const steps=Math.ceil(len*2);
  for (let s=0;s<=steps;s++) {
    const t=s/steps;
    const cx=x1+dx*t, cy=y1+dy*t;
    for (let w2=-thick; w2<=thick; w2+=0.5) {
      const px=cx+nx*w2, py=cy+ny*w2;
      const edge=Math.max(0,1-Math.max(0,Math.abs(w2)-thick+1));
      setPixel(pixels,w,h,px,py,r,g,b,Math.round(a*edge));
    }
  }
}

// Glow = multiple transparent circles
function drawGlow(pixels, w, h, cx, cy, r, red, g2, b2, layers=4) {
  for (let l=layers;l>=1;l--) {
    const gr = r + l*3;
    const alpha = Math.round(18 * (1 - l/layers));
    drawCircle(pixels,w,h,cx,cy,gr,red,g2,b2,alpha);
  }
}

// Draw snake body segment (thick curved line segment)
function drawSegment(pixels, w, h, x1,y1,x2,y2, thick, r,g,b) {
  drawGlow(pixels,w,h,(x1+x2)/2,(y1+y2)/2,thick+6,r,g,b,5);
  drawLine(pixels,w,h,x1,y1,x2,y2,thick,r,g,b,255);
  drawCircle(pixels,w,h,x1,y1,thick,r,g,b,255);
  drawCircle(pixels,w,h,x2,y2,thick,r,g,b,255);
}

function generateIcon(size) {
  const pixels = new Uint8Array(size * size * 4);
  const s = size / 512; // scale factor

  // Background: dark navy
  for (let i=0;i<size*size;i++) {
    pixels[i*4]   = 10;
    pixels[i*4+1] = 10;
    pixels[i*4+2] = 26;
    pixels[i*4+3] = 255;
  }

  const cx = size/2, cy = size/2;

  // Outer glow ring
  for (let r=size*0.47; r>=size*0.42; r-=0.5) {
    const alpha = Math.round(15 * (1 - (size*0.47 - r) / (size*0.05)));
    drawCircle(pixels,size,size,cx,cy,r,0,180,180,alpha);
  }

  // Dark circle fill (card background)
  drawCircle(pixels,size,size,cx,cy,size*0.44,15,15,35,255);

  // Inner grid lines (subtle)
  const grid = Math.round(size*0.08);
  for (let x2=0;x2<size;x2+=grid) {
    for (let y2=0;y2<size;y2++) {
      const dx=x2-cx, dy=y2-cy;
      if (dx*dx+dy*dy < (size*0.43)*(size*0.43))
        setPixel(pixels,size,size,x2,y2,40,40,80,30);
    }
  }
  for (let y2=0;y2<size;y2+=grid) {
    for (let x2=0;x2<size;x2++) {
      const dx=x2-cx, dy=y2-cy;
      if (dx*dx+dy*dy < (size*0.43)*(size*0.43))
        setPixel(pixels,size,size,x2,y2,40,40,80,30);
    }
  }

  // Circle border (neon cyan)
  for (let r=size*0.44; r>=size*0.40; r-=0.5) {
    const alpha = Math.round(200 * (1 - (size*0.44 - r) / (size*0.04)));
    drawCircle(pixels,size,size,cx,cy,r,0,255,255,alpha);
  }
  // Thin bright border
  drawCircle(pixels,size,size,cx,cy,size*0.42,0,255,255,180);

  // === SNAKE BODY (S-curve) ===
  // Cyan snake: #00ffff
  const thick = Math.round(size * 0.065);
  const sr = 0, sg = 230, sb = 220; // snake body color (teal)

  // Snake path: S-shaped curve
  // Upper loop (going right)
  const pts = [];
  const loopR = size * 0.14;
  // Top arc - center at (cx - size*0.07, cy - size*0.13)
  const ax = cx - size*0.07, ay = cy - size*0.13;
  for (let a=Math.PI; a>=0; a-=0.15) {
    pts.push({ x: ax + Math.cos(a)*loopR, y: ay + Math.sin(a)*loopR });
  }
  // Bottom arc - center at (cx + size*0.07, cy + size*0.13)
  const bx = cx + size*0.07, by = cy + size*0.13;
  for (let a=Math.PI; a<=2*Math.PI; a+=0.15) {
    pts.push({ x: bx + Math.cos(a)*loopR, y: by + Math.sin(a)*loopR });
  }

  // Draw snake segments
  for (let i=0;i<pts.length-1;i++) {
    drawSegment(pixels,size,size,pts[i].x,pts[i].y,pts[i+1].x,pts[i+1].y,thick,sr,sg,sb);
  }

  // Snake head (slightly larger, brighter)
  const head = pts[0];
  drawCircle(pixels,size,size,head.x,head.y,thick+2,0,255,255,255);
  drawGlow(pixels,size,size,head.x,head.y,thick+6,0,255,255,7);

  // Eyes
  const eyeOff = thick * 0.55;
  drawCircle(pixels,size,size,head.x+eyeOff*0.3,head.y-eyeOff,3*s,255,255,255,255);
  drawCircle(pixels,size,size,head.x+eyeOff*0.3,head.y-eyeOff,1.5*s,0,0,0,255);

  // Tail tip
  const tail = pts[pts.length-1];
  drawCircle(pixels,size,size,tail.x,tail.y,thick*0.5,sr,sg,sb,255);

  // === SWORD ===
  // Gold sword diagonal (top-right to bottom-left area)
  const sw_x1 = cx + size*0.22, sw_y1 = cy - size*0.28;
  const sw_x2 = cx + size*0.05, sw_y2 = cy - size*0.05;
  const swordThick = Math.round(size * 0.022);

  // Blade glow
  drawGlow(pixels,size,size,(sw_x1+sw_x2)/2,(sw_y1+sw_y2)/2,swordThick+4,255,220,0,4);
  // Blade
  drawLine(pixels,size,size,sw_x1,sw_y1,sw_x2,sw_y2,swordThick,255,230,50,255);
  // Tip highlight
  drawCircle(pixels,size,size,sw_x1,sw_y1,swordThick*1.2,255,255,100,220);

  // Guard (crossguard)
  const gx = sw_x2 + (sw_x1-sw_x2)*0.3;
  const gy = sw_y2 + (sw_y1-sw_y2)*0.3;
  const gdx = -(sw_y1-sw_y2), gdy = sw_x1-sw_x2;
  const glen = Math.sqrt(gdx*gdx+gdy*gdy);
  const gn = size*0.06;
  drawLine(pixels,size,size,
    gx+gdx/glen*gn, gy+gdy/glen*gn,
    gx-gdx/glen*gn, gy-gdy/glen*gn,
    swordThick*0.8, 200,160,20,255
  );

  // Handle
  const hx1 = sw_x2, hy1 = sw_y2;
  const hx2 = sw_x2 - (sw_x1-sw_x2)*0.3, hy2 = sw_y2 - (sw_y1-sw_y2)*0.3;
  drawLine(pixels,size,size,hx1,hy1,hx2,hy2,swordThick*1.3,120,80,40,255);

  // === SHIELD (bottom-left area) ===
  const shcx = cx - size*0.22, shcy = cy + size*0.20;
  const shR = size * 0.085;
  // Shield glow
  drawGlow(pixels,size,size,shcx,shcy,shR,0,100,255,4);
  // Shield body
  drawCircle(pixels,size,size,shcx,shcy,shR,20,60,180,220);
  // Shield border
  for (let r=shR; r>=shR-size*0.012; r-=0.5) {
    drawCircle(pixels,size,size,shcx,shcy,r,80,150,255,Math.round(180*(r-(shR-size*0.012))/(size*0.012)));
  }
  // Shield cross
  const sc = Math.round(size*0.01);
  drawLine(pixels,size,size,shcx,shcy-shR*0.5,shcx,shcy+shR*0.5,sc,150,200,255,200);
  drawLine(pixels,size,size,shcx-shR*0.5,shcy,shcx+shR*0.5,shcy,sc,150,200,255,200);

  // Title: "BS" text (pixel font)
  // Simple pixel letters at bottom
  drawPixelChar(pixels, size, cx - size*0.08, cy + size*0.32, 'B', size*0.04, 0, 255, 255, 180);
  drawPixelChar(pixels, size, cx + size*0.02, cy + size*0.32, 'S', size*0.04, 0, 255, 255, 180);

  return pixels;
}

// Minimal pixel font for B and S
function drawPixelChar(pixels, size, x, y, char, scale, r, g, b, a) {
  const chars = {
    'B': [
      [1,1,1,0],[1,0,0,1],[1,1,1,0],[1,0,0,1],[1,1,1,0]
    ],
    'S': [
      [0,1,1,1],[1,0,0,0],[0,1,1,0],[0,0,0,1],[1,1,1,0]
    ],
  };
  const bitmap = chars[char];
  if (!bitmap) return;
  const pw = Math.round(scale);
  for (let row=0;row<bitmap.length;row++) {
    for (let col=0;col<bitmap[row].length;col++) {
      if (bitmap[row][col]) {
        for (let dy=0;dy<pw;dy++) for (let dx=0;dx<pw;dx++) {
          setPixel(pixels,size,size,
            Math.round(x+col*pw+dx),
            Math.round(y+row*pw+dy),
            r,g,b,a);
        }
      }
    }
  }
}

// Generate both sizes
const outDir = path.join(__dirname, 'icons');
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);

console.log('Generating 512x512 icon...');
const pix512 = generateIcon(512);
fs.writeFileSync(path.join(outDir, 'icon-512.png'), makePNG(512, 512, pix512));
console.log('✓ icons/icon-512.png');

console.log('Generating 192x192 icon...');
const pix192 = generateIcon(192);
fs.writeFileSync(path.join(outDir, 'icon-192.png'), makePNG(192, 192, pix192));
console.log('✓ icons/icon-192.png');

console.log('\nDone! Icons created in icons/ folder.');
