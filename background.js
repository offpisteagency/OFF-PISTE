/**
 * WebGL Animated Gradient Background (Clean Version)
 * Pure fluid multi-color gradient without noise/CRT effects
 */

// ================================
// Vertex Shader (GLSL)
// ================================
const vertexShader = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// ================================
// Fragment Shader (GLSL) - NOISE REMOVED
// ================================
const fragmentShader = `
  uniform float u_time;
  uniform vec2 u_resolution;
  
  // Color palette
  uniform vec3 u_color1; // Black
  uniform vec3 u_color2; // Dark purple
  uniform vec3 u_color3; // Light purple
  
  varying vec2 vUv;
  
  // ================================
  // Simplex Noise Implementation (Needed for fluid movement)
  // ================================
  
  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
  vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
  
  float snoise(vec3 v) {
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    
    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    
    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    
    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
  
  float fbm(vec3 p) {
    float value = 0.0;
    float amplitude = 0.5;
    float frequency = 1.0;
    for(int i = 0; i < 5; i++) {
      value += amplitude * snoise(p * frequency);
      frequency *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }
  
  mat2 rotationMatrix(float angle) {
    float s = sin(angle);
    float c = cos(angle);
    return mat2(c, -s, s, c);
  }
  
  // Grid overlay for tech aesthetic
  float grid(vec2 uv, float spacing, float thickness) {
    vec2 g = abs(fract(uv * spacing - 0.5) - 0.5) / fwidth(uv * spacing);
    return 1.0 - min(min(g.x, g.y), 1.0);
  }
  
  void main() {
    vec2 uv = vUv;
    float time = u_time * 0.25;
    
    // Rotate and warp UVs
    vec2 centered = uv - 0.5;
    vec2 swirlUV = rotationMatrix(sin(time * 0.45) * 0.65) * centered;
    vec2 driftUV = rotationMatrix(time * 0.12) * centered;
    vec2 dynamicUV = swirlUV * (1.0 + 0.08 * sin(time * 0.33)) + driftUV * 0.35 + 0.5;
    dynamicUV += 0.05 * vec2(sin(time * 0.7), cos(time * 0.65));
    
    vec2 flow = vec2(sin(time * 0.5), cos(time * 0.47)) * 0.25;
    vec2 curvedUV = dynamicUV + flow * 0.55;
    float breathing = 0.18 + 0.07 * sin(time * 0.22);
    
    vec3 pos = vec3(curvedUV * (2.0 + breathing), time * 0.35);
    
    // Calculate noise layers
    float noise1 = fbm(pos);
    vec3 pos2 = vec3(curvedUV * (1.5 + breathing * 0.9) + vec2(time * 0.24, -time * 0.18), time * 0.45);
    float noise2 = fbm(pos2);
    vec3 pos3 = vec3(curvedUV * (3.0 + breathing) + vec2(-time * 0.14, time * 0.32), time * 0.28);
    float noise3 = snoise(pos3);
    float macro = snoise(vec3(curvedUV * (0.8 + breathing * 0.55) + vec2(time * 0.08, -time * 0.06), time * 0.18));
    
    // Combine noise
    float combinedNoise = (noise1 * 0.45 + noise2 * 0.35 + noise3 * 0.2);
    combinedNoise = combinedNoise * 0.5 + 0.5;
    combinedNoise = mix(combinedNoise, macro * 0.5 + 0.5, 0.6);
    combinedNoise += sin((curvedUV.x + curvedUV.y) * 6.0 + time * 0.8) * 0.03;
    combinedNoise = clamp(combinedNoise, 0.0, 1.0);
    
    float warp = snoise(vec3(curvedUV * 4.5 + combinedNoise, time * 0.5)) * 0.2;
    combinedNoise = clamp(combinedNoise + warp, 0.0, 1.0);
    
    // Define contrast masks
    float shadowMask = pow(1.0 - combinedNoise, 1.6);
    float midMask = smoothstep(0.18, 0.7, combinedNoise);
    float highlightMask = smoothstep(0.55, 0.9, combinedNoise + warp * 0.25);
    
    // Build colors
    float purpleWeight = clamp(midMask + 0.25, 0.0, 1.0);
    vec3 color = mix(u_color1, u_color2, purpleWeight);
    color = mix(color, u_color1, shadowMask * 0.35);
    
    vec3 highlightColor = mix(u_color3, vec3(0.95, 0.85, 1.0), 0.35);
    float highlightStrength = clamp(pow(highlightMask, 1.1) * 1.2, 0.0, 1.0);
    color = mix(color, highlightColor, highlightStrength);
    
    // Vignette
    vec2 center = vec2(0.5, 0.5);
    float dist = length(uv - center);
    float vignette = smoothstep(1.18, 0.25, dist);
    color = mix(color, color * 0.55, (1.0 - vignette) * 0.45);
    
    // Grid overlay (subtle tech aesthetic)
    float gridLines = grid(uv, 30.0, 1.0);
    color = mix(color, vec3(0.4, 0.5, 0.6), gridLines * 0.04);
    
    // Output final color
    gl_FragColor = vec4(color, 1.0);
  }
`;

// ================================
// Three.js Scene Setup
// ================================

class AnimatedBackground {
  constructor() {
    this.scene = null;
    this.camera = null;
    this.renderer = null;
    this.mesh = null;
    this.material = null;
    
    this.init();
    this.addEventListeners();
    this.animate();
  }
  
  init() {
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    
    // Optimizations
    this.renderer = new THREE.WebGLRenderer({
      antialias: false, // No need for AA on a fluid shader
      alpha: false,
      powerPreference: "high-performance"
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    
    const canvas = this.renderer.domElement;
    canvas.style.position = 'fixed';
    canvas.style.top = '0';
    canvas.style.left = '0';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.zIndex = '-1'; // Behind everything
    canvas.id = 'webgl-background';
    
    document.body.insertBefore(canvas, document.body.firstChild);
    
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        u_time: { value: 0.0 },
        u_resolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
        u_color1: { value: new THREE.Color(0x020103) }, 
        u_color2: { value: new THREE.Color(0x161A26) }, 
        u_color3: { value: new THREE.Color(0x3B4E7A) }  
      },
      vertexShader: vertexShader,
      fragmentShader: fragmentShader,
      depthTest: false, // Optimization: Background doesn't need depth
      depthWrite: false
    });
    
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.scene.add(this.mesh);
  }
  
  addEventListeners() {
    window.addEventListener('resize', () => {
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.material.uniforms.u_resolution.value.set(window.innerWidth, window.innerHeight);
    });
  }
  
  animate() {
    requestAnimationFrame(() => this.animate());
    this.material.uniforms.u_time.value += 0.006;
    this.renderer.render(this.scene, this.camera);
  }
}

// ================================
// Initialize
// ================================

if (typeof THREE !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => new AnimatedBackground());
  } else {
    new AnimatedBackground();
  }
} else {
  // Polling fallback if Three loads late
  const checkThree = setInterval(() => {
    if (typeof THREE !== 'undefined') {
      clearInterval(checkThree);
      new AnimatedBackground();
    }
  }, 100);
}
