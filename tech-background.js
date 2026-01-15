/**
 * Dithered Overlay Background
 * Animated dot pattern with Simplex noise and Bayer dithering
 */

// ================================
// Simplex Noise Implementation
// ================================

const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

const grad3 = [
  [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
  [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
  [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]
];

function createNoise(seed = Math.random() * 1000) {
  const perm = new Uint8Array(512);
  const permMod12 = new Uint8Array(512);
  
  const p = new Uint8Array(256);
  for (let i = 0; i < 256; i++) p[i] = i;
  
  // Shuffle based on seed
  let s = seed;
  for (let i = 255; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    permMod12[i] = perm[i] % 12;
  }
  
  return function noise2D(x, y) {
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    
    const i1 = x0 > y0 ? 1 : 0;
    const j1 = x0 > y0 ? 0 : 1;
    
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    
    const ii = i & 255;
    const jj = j & 255;
    
    let n0 = 0, n1 = 0, n2 = 0;
    
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) {
      const gi0 = permMod12[ii + perm[jj]];
      t0 *= t0;
      n0 = t0 * t0 * (grad3[gi0][0] * x0 + grad3[gi0][1] * y0);
    }
    
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) {
      const gi1 = permMod12[ii + i1 + perm[jj + j1]];
      t1 *= t1;
      n1 = t1 * t1 * (grad3[gi1][0] * x1 + grad3[gi1][1] * y1);
    }
    
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) {
      const gi2 = permMod12[ii + 1 + perm[jj + 1]];
      t2 *= t2;
      n2 = t2 * t2 * (grad3[gi2][0] * x2 + grad3[gi2][1] * y2);
    }
    
    return 70 * (n0 + n1 + n2);
  };
}

// ================================
// Fractal Brownian Motion
// ================================

function fbm(noise, x, y, octaves = 4) {
  let value = 0;
  let amplitude = 1;
  let frequency = 1;
  let maxValue = 0;
  
  for (let i = 0; i < octaves; i++) {
    value += amplitude * noise(x * frequency, y * frequency);
    maxValue += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  
  return value / maxValue;
}

// ================================
// Ordered Dithering Matrix (Bayer 4x4)
// ================================

const bayerMatrix = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5]
].map(row => row.map(v => v / 8));

// ================================
// Dithered Overlay Class
// ================================

class DitheredOverlay {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.animationRef = null;
    this.noise = null;
    this.time = 0;
    
    // Default settings
    this.animated = true;
    this.dotSize = 2;
    this.scale = 0.020;
    this.speed = 0.0055;
    this.dotColor = '#6E7595';
    
    this.init();
    this.addEventListeners();
  }
  
  init() {
    // Create canvas
    this.canvas = document.createElement('canvas');
    this.canvas.style.position = 'fixed';
    this.canvas.style.top = '0';
    this.canvas.style.left = '0';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.zIndex = '0'; // Above background, below content
    this.canvas.style.pointerEvents = 'none'; // Allow clicks to pass through
    this.canvas.id = 'dithered-overlay';
    
    document.body.appendChild(this.canvas);
    
    this.ctx = this.canvas.getContext('2d');
    this.resize();
    
    // Initialize noise
    this.noise = createNoise(42);
    
    // Start rendering
    this.render();
  }
  
  resize() {
    this.canvas.width = window.innerWidth;
    this.canvas.height = window.innerHeight;
  }
  
  addEventListeners() {
    window.addEventListener('resize', () => {
      this.resize();
    });
  }
  
  render() {
    if (!this.noise) return;
    
    const { width, height } = this.canvas;
    
    // Clear canvas with transparent background
    this.ctx.clearRect(0, 0, width, height);
    
    const spacing = this.dotSize + 2;
    this.ctx.fillStyle = this.dotColor;
    
    for (let x = 0; x < width; x += spacing) {
      for (let y = 0; y < height; y += spacing) {
        // Get noise value with time offset for animation
        const nx = x * this.scale;
        const ny = y * this.scale;
        const nz = this.time;
        
        // Use FBM for more organic shapes
        let noiseVal = fbm(this.noise, nx + nz, ny + nz * 0.7, 3);
        
        // Add second layer for more variation
        noiseVal += 0.5 * fbm(this.noise, nx * 2 + 100 + nz * 0.5, ny * 2 + 100, 2);
        noiseVal /= 1.5;
        
        // Normalize to 0-1
        noiseVal = (noiseVal + 1) / 2;
        
        // Apply Bayer dithering
        const bx = Math.floor(x / spacing) % 4;
        const by = Math.floor(y / spacing) % 4;
        const threshold = bayerMatrix[by][bx];
        
        // Multiple threshold levels for varied density
        const adjustedThreshold = threshold * 0.6 + 0.2;
        
        if (noiseVal > adjustedThreshold) {
          // Vary dot opacity based on noise value
          const alpha = Math.min(1, (noiseVal - adjustedThreshold) * 3);
          this.ctx.globalAlpha = alpha * 0.8;
          this.ctx.beginPath();
          this.ctx.arc(x, y, this.dotSize / 2, 0, Math.PI * 2);
          this.ctx.fill();
        }
      }
    }
    
    this.ctx.globalAlpha = 1;
    
    if (this.animated) {
      this.time += this.speed;
      this.animationRef = requestAnimationFrame(() => this.render());
    }
  }
  
  destroy() {
    if (this.animationRef) {
      cancelAnimationFrame(this.animationRef);
    }
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
  }
}

// ================================
// Initialize
// ================================

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => new DitheredOverlay());
} else {
  new DitheredOverlay();
}
