/**
 * Logo Layer - 3D GLB Logo with Camera Tracking
 * Sits between background gradient and tech overlay
 * Optimized for performance on older devices
 */

(function() {
  'use strict';

  // ================================
  // Configuration
  // ================================
  const CONFIG = {
    // Logo / Model
    logoPath: 'OFF-PISTE.glb',
    logoScale: 4,
    
    // Camera
    cameraFOV: 50,
    cameraDistance: 6,
    maxCameraOffset: { x: 1.2, y: 0.8, z: 0.5 },
    
    // Tracking
    trackingSensitivity: 0.8,
    smoothingFactor: 0.06,
    faceDetectionFPS: 15, // Lower for performance
    cameraRequestDelay: 1500,
    
    // Fallback animation
    fallbackAnimationSpeed: 0.0003,
    fallbackAnimationRadius: { x: 0.4, y: 0.25 },
    
    // Material (Deep Navy Blue Liquid Metal)
    material: {
      color: '#001040',       // Rich deep blue (not grey-blue)
      emissiveColor: '#000515', // Subtle blue glow in shadows
      emissiveIntensity: 0.2,
      roughness: 0.12,        // Very shiny
      metalness: 0.85,        // High but allows some deep color to show
      envIntensity: 2.5       // Strong reflections
    },
    
    // Texture settings
    texture: {
      uvRepeatX: 1,
      uvRepeatY: 1,
      uvOffsetX: 0,
      uvOffsetY: 0,
      uvRotation: 0,
      flipY: false,
      opacity: 1,
      transparent: false,
      alphaTest: 0,
      side: 'front',
      flatShading: false,
      wireframe: false,
      normalScale: 1
    },
    
    // Lighting (Dark mood with focused highlights)
    ambientLightColor: 0x050510,      // Almost black ambient (keeps shadows deep)
    ambientLightIntensity: 0.1,
    mainLightColor: 0xffffff,
    mainLightIntensity: 3.0,          // Strong key light for specularity
    mainLightPosition: { x: 5, y: 8, z: 8 },
    rimLightColor: 0x4060ff,          // Blue rim light
    rimLightIntensity: 2.5,           // Strong rim for edges
    rimLightPosition: { x: -6, y: 2, z: -4 },
    
    // Performance
    maxPixelRatio: 1.5, // Capped for older devices
    antialias: false,   // Disabled for performance
    
    // Gyroscope (mobile)
    gyroMaxTilt: 40,
    gyroSensitivity: 1
  };

  // ================================
  // Math Utilities
  // ================================
  function lerp(start, end, t) {
    return start + (end - start) * t;
  }

  function clamp(value, min, max) {
    return Math.min(Math.max(value, min), max);
  }

  function mapRange(value, inMin, inMax, outMin, outMax) {
    if (inMax === inMin) return outMin;
    return outMin + (outMax - outMin) * ((value - inMin) / (inMax - inMin));
  }

  // ================================
  // Device Detection
  // ================================
  function isMobile() {
    const hasTouchScreen = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isSmallScreen = window.matchMedia('(max-width: 1024px)').matches;
    const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
    return (hasTouchScreen && isSmallScreen) || mobileUA;
  }

  function hasGyroscope() {
    return 'DeviceOrientationEvent' in window;
  }

  function gyroscopeNeedsPermission() {
    return typeof DeviceOrientationEvent !== 'undefined' && 
           typeof DeviceOrientationEvent.requestPermission === 'function';
  }

  function hasCameraAccess() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }

  function prefersReducedMotion() {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function getPixelRatio(max) {
    return Math.min(window.devicePixelRatio || 1, max);
  }

  // ================================
  // GLTFLoader (minimal embedded version)
  // ================================
  class GLTFLoaderSimple {
    constructor() {
      this.loader = null;
    }

    async ensureLoader() {
      if (this.loader) return;
      
      // Check if GLTFLoader is already available
      if (THREE.GLTFLoader) {
        this.loader = new THREE.GLTFLoader();
        return;
      }

      // Load GLTFLoader dynamically
      return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js';
        script.onload = () => {
          this.loader = new THREE.GLTFLoader();
          resolve();
        };
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }

    async load(path) {
      await this.ensureLoader();
      
      return new Promise((resolve, reject) => {
        this.loader.load(path, resolve, undefined, reject);
      });
    }
  }

  // ================================
  // Face Tracker
  // ================================
  class FaceTracker {
    constructor(onUpdate) {
      this.onUpdate = onUpdate;
      this.video = null;
      this.faceDetection = null;
      this.isRunning = false;
      this.isInitialized = false;
      this.detectionInterval = null;
      this.baseFaceSize = null;
      this.smoothedPosition = { x: 0, y: 0, z: 0 };
    }

    async initialize() {
      try {
        // Create hidden video element
        this.video = document.createElement('video');
        this.video.setAttribute('playsinline', '');
        this.video.setAttribute('autoplay', '');
        this.video.setAttribute('muted', '');
        this.video.style.cssText = 'position: absolute; opacity: 0; pointer-events: none; width: 1px; height: 1px;';
        document.body.appendChild(this.video);

        await this.loadMediaPipe();
        this.isInitialized = true;
        return true;
      } catch (error) {
        console.warn('Face tracker init failed:', error);
        return false;
      }
    }

    async loadMediaPipe() {
      return new Promise((resolve, reject) => {
        if (window.FaceDetection) {
          this.setupFaceDetection();
          resolve();
          return;
        }

        const script = document.createElement('script');
        script.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/face_detection.js';
        script.crossOrigin = 'anonymous';
        script.onload = () => {
          this.setupFaceDetection();
          resolve();
        };
        script.onerror = reject;
        document.head.appendChild(script);
      });
    }

    setupFaceDetection() {
      this.faceDetection = new window.FaceDetection({
        locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_detection/${file}`
      });
      
      this.faceDetection.setOptions({
        model: 'short',
        minDetectionConfidence: 0.5
      });
      
      this.faceDetection.onResults((results) => this.handleResults(results));
    }

    async start() {
      if (!this.isInitialized) {
        const initialized = await this.initialize();
        if (!initialized) return false;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: 'user',
            width: { ideal: 320 }, // Lower resolution for performance
            height: { ideal: 240 }
          }
        });

        this.video.srcObject = stream;
        
        await new Promise((resolve, reject) => {
          this.video.onloadedmetadata = () => {
            this.video.play().then(resolve).catch(reject);
          };
          this.video.onerror = reject;
          setTimeout(() => reject(new Error('Video timeout')), 5000);
        });

        // Skip camera preview as requested
        
        this.isRunning = true;
        this.startDetectionLoop();
        return true;
      } catch (error) {
        console.warn('Camera denied:', error);
        return false;
      }
    }

    startDetectionLoop() {
      const intervalMs = 1000 / CONFIG.faceDetectionFPS;
      
      const detectFace = async () => {
        if (!this.isRunning) return;
        
        if (this.video.readyState >= 2 && this.faceDetection) {
          try {
            await this.faceDetection.send({ image: this.video });
          } catch (e) {
            // Silently handle detection errors
          }
        }
        
        this.detectionInterval = setTimeout(detectFace, intervalMs);
      };
      
      detectFace();
    }

    handleResults(results) {
      if (!results.detections || results.detections.length === 0) {
        // No face - gradually return to center
        this.smoothedPosition.x *= 0.92;
        this.smoothedPosition.y *= 0.92;
        this.smoothedPosition.z *= 0.92;
        
        if (this.onUpdate) {
          this.onUpdate(this.smoothedPosition.x, this.smoothedPosition.y, this.smoothedPosition.z);
        }
        return;
      }

      const detection = results.detections[0];
      const bbox = detection.boundingBox;
      
      const centerX = bbox.xCenter;
      const centerY = bbox.yCenter;
      const faceSize = bbox.width * bbox.height;
      
      if (this.baseFaceSize === null) {
        this.baseFaceSize = faceSize;
      }

      // Map to -1 to 1 range (mirrored for window effect)
      const rawX = mapRange(centerX, 0, 1, 1, -1);
      const rawY = mapRange(centerY, 0, 1, 1, -1);
      
      const sizeRatio = faceSize / this.baseFaceSize;
      const rawZ = clamp(mapRange(sizeRatio, 0.6, 1.6, 1, -1), -1, 1);
      
      // Smooth the values
      const smooth = 0.15;
      this.smoothedPosition.x += (rawX - this.smoothedPosition.x) * smooth;
      this.smoothedPosition.y += (rawY - this.smoothedPosition.y) * smooth;
      this.smoothedPosition.z += (rawZ - this.smoothedPosition.z) * smooth;
      
      if (this.onUpdate) {
        this.onUpdate(this.smoothedPosition.x, this.smoothedPosition.y, this.smoothedPosition.z);
      }
    }

    stop() {
      this.isRunning = false;
      
      if (this.detectionInterval) {
        clearTimeout(this.detectionInterval);
        this.detectionInterval = null;
      }
      
      if (this.video && this.video.srcObject) {
        const tracks = this.video.srcObject.getTracks();
        tracks.forEach(track => track.stop());
        this.video.srcObject = null;
      }
      
      if (this.video && this.video.parentNode) {
        this.video.parentNode.removeChild(this.video);
      }
    }
  }

  // ================================
  // Gyroscope Tracker
  // ================================
  class GyroscopeTracker {
    constructor(onUpdate) {
      this.onUpdate = onUpdate;
      this.isRunning = false;
      this.hasPermission = false;
      this.needsPermission = gyroscopeNeedsPermission();
      this.handleOrientation = this.handleOrientation.bind(this);
    }

    async requestPermission() {
      if (!this.needsPermission) {
        this.hasPermission = true;
        return true;
      }

      try {
        const permission = await DeviceOrientationEvent.requestPermission();
        this.hasPermission = permission === 'granted';
        return this.hasPermission;
      } catch (error) {
        this.hasPermission = false;
        return false;
      }
    }

    async start() {
      if (!hasGyroscope()) return false;
      
      if (this.needsPermission && !this.hasPermission) {
        const granted = await this.requestPermission();
        if (!granted) return false;
      }

      window.addEventListener('deviceorientation', this.handleOrientation);
      this.isRunning = true;
      return true;
    }

    handleOrientation(event) {
      const { beta, gamma } = event;
      
      if (beta === null || gamma === null) return;

      const neutralBeta = 45;
      const betaOffset = beta - neutralBeta;
      
      const clampedBeta = clamp(betaOffset, -CONFIG.gyroMaxTilt, CONFIG.gyroMaxTilt);
      const clampedGamma = clamp(gamma, -CONFIG.gyroMaxTilt, CONFIG.gyroMaxTilt);
      
      const normalizedX = mapRange(clampedGamma, -CONFIG.gyroMaxTilt, CONFIG.gyroMaxTilt, -1, 1) * CONFIG.gyroSensitivity;
      const normalizedY = mapRange(-clampedBeta, -CONFIG.gyroMaxTilt, CONFIG.gyroMaxTilt, -1, 1) * CONFIG.gyroSensitivity;
      
      if (this.onUpdate) {
        this.onUpdate(normalizedX, normalizedY, 0);
      }
    }

    stop() {
      window.removeEventListener('deviceorientation', this.handleOrientation);
      this.isRunning = false;
    }
  }

  // ================================
  // Fallback Animator
  // ================================
  class FallbackAnimator {
    constructor(onUpdate) {
      this.onUpdate = onUpdate;
      this.isRunning = false;
      this.startTime = 0;
      this.speed = CONFIG.fallbackAnimationSpeed;
      this.radius = { ...CONFIG.fallbackAnimationRadius };
    }

    start() {
      this.isRunning = true;
      this.startTime = performance.now();
    }

    stop() {
      this.isRunning = false;
    }

    update(time) {
      if (!this.isRunning) return;

      const elapsed = time - this.startTime;
      const t = elapsed * this.speed;
      
      // Lissajous curve for organic motion
      const x = Math.sin(t) * this.radius.x;
      const y = Math.sin(t * 2 + Math.PI / 4) * this.radius.y;
      const breathe = Math.sin(t * 0.3) * 0.1;
      
      if (this.onUpdate) {
        this.onUpdate(x, y + breathe, 0);
      }
    }

    setSpeed(speed) {
      this.speed = speed;
    }

    setRadius(radius) {
      this.radius = radius;
    }
  }

  // ================================
  // Camera Controller
  // ================================
  class CameraController {
    constructor(camera) {
      this.camera = camera;
      this.basePosition = new THREE.Vector3(0, 0, CONFIG.cameraDistance);
      this.currentOffset = { x: 0, y: 0, z: 0 };
      this.targetOffset = { x: 0, y: 0, z: 0 };
      this.lookAtTarget = new THREE.Vector3(0, 0, 0);
      
      this.camera.position.copy(this.basePosition);
      this.camera.lookAt(this.lookAtTarget);
    }

    setTargetOffset(x, y, z = 0) {
      const { maxCameraOffset, trackingSensitivity } = CONFIG;
      
      this.targetOffset.x = clamp(x * trackingSensitivity * maxCameraOffset.x, -maxCameraOffset.x, maxCameraOffset.x);
      this.targetOffset.y = clamp(y * trackingSensitivity * maxCameraOffset.y, -maxCameraOffset.y, maxCameraOffset.y);
      this.targetOffset.z = clamp(z * trackingSensitivity * maxCameraOffset.z, -maxCameraOffset.z, maxCameraOffset.z);
    }

    update(deltaTime) {
      const t = 1 - Math.pow(1 - CONFIG.smoothingFactor, deltaTime / 16.67);
      
      this.currentOffset.x = lerp(this.currentOffset.x, this.targetOffset.x, t);
      this.currentOffset.y = lerp(this.currentOffset.y, this.targetOffset.y, t);
      this.currentOffset.z = lerp(this.currentOffset.z, this.targetOffset.z, t);
      
      this.camera.position.x = this.basePosition.x + this.currentOffset.x;
      this.camera.position.y = this.basePosition.y + this.currentOffset.y;
      this.camera.position.z = this.basePosition.z + this.currentOffset.z;
      
      this.camera.lookAt(this.lookAtTarget);
    }

    resize(width, height) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
  }

  // ================================
  // Logo Layer Main Class
  // ================================
  class LogoLayer {
    constructor() {
      this.scene = null;
      this.camera = null;
      this.renderer = null;
      this.model = null;
      this.envMap = null;
      this.cameraController = null;
      
      // Tracking
      this.faceTracker = null;
      this.gyroscopeTracker = null;
      this.fallbackAnimator = null;
      this.activeTracker = null;
      
      // Animation
      this.isRunning = false;
      this.lastTime = 0;
      this.animationId = null;
      
      this.reducedMotion = prefersReducedMotion();
    }

    async init() {
      if (typeof THREE === 'undefined') {
        console.warn('Three.js not loaded');
        return false;
      }

      try {
        this.setupRenderer();
        this.setupScene();
        this.setupCamera();
        await this.loadModel();
        await this.setupTracking();
        this.setupEventListeners();
        this.start();
        return true;
      } catch (error) {
        console.error('Logo layer init failed:', error);
        this.cleanup();
        return false;
      }
    }

    setupRenderer() {
      const canvas = document.createElement('canvas');
      canvas.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        z-index: -0.5;
        pointer-events: none;
      `;
      canvas.id = 'logo-layer';
      
      // Insert after background canvas
      const bgCanvas = document.getElementById('webgl-background');
      if (bgCanvas && bgCanvas.parentNode) {
        bgCanvas.parentNode.insertBefore(canvas, bgCanvas.nextSibling);
      } else {
        document.body.appendChild(canvas);
      }

      this.renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: CONFIG.antialias,
        alpha: true,
        powerPreference: 'high-performance'
      });

      const pixelRatio = getPixelRatio(CONFIG.maxPixelRatio);
      this.renderer.setPixelRatio(pixelRatio);
      this.renderer.setSize(window.innerWidth, window.innerHeight);
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.3;
    }

    setupScene() {
      this.scene = new THREE.Scene();
      this.scene.background = null; // Transparent
      
      // Lighting
      const ambient = new THREE.AmbientLight(CONFIG.ambientLightColor, CONFIG.ambientLightIntensity);
      this.scene.add(ambient);
      
      const mainLight = new THREE.DirectionalLight(CONFIG.mainLightColor, CONFIG.mainLightIntensity);
      mainLight.position.set(CONFIG.mainLightPosition.x, CONFIG.mainLightPosition.y, CONFIG.mainLightPosition.z);
      this.scene.add(mainLight);
      
      const rimLight = new THREE.PointLight(CONFIG.rimLightColor, CONFIG.rimLightIntensity, 20);
      rimLight.position.set(CONFIG.rimLightPosition.x, CONFIG.rimLightPosition.y, CONFIG.rimLightPosition.z);
      this.scene.add(rimLight);
      
      const fillLight = new THREE.DirectionalLight(0x404080, 0.3);
      fillLight.position.set(0, -3, 2);
      this.scene.add(fillLight);
    }

    setupCamera() {
      this.camera = new THREE.PerspectiveCamera(
        CONFIG.cameraFOV,
        window.innerWidth / window.innerHeight,
        0.1,
        1000
      );
      
      this.cameraController = new CameraController(this.camera);
    }

    createEnvMap() {
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      pmremGenerator.compileEquirectangularShader();
      
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const ctx = canvas.getContext('2d');
      
      // 1. Deep dark background (Studio Black)
      // This prevents the "grey fog" look and keeps shadows deep dark blue
      ctx.fillStyle = '#020205'; 
      ctx.fillRect(0, 0, 512, 512);
      
      // 2. Main Softbox - Top Right (Cool White)
      // Creates the primary crisp white highlight
      const keyLight = ctx.createRadialGradient(380, 80, 0, 380, 80, 180);
      keyLight.addColorStop(0, 'rgba(255, 255, 255, 1)');
      keyLight.addColorStop(0.2, 'rgba(240, 245, 255, 0.9)');
      keyLight.addColorStop(0.5, 'rgba(180, 200, 255, 0.3)');
      keyLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = keyLight;
      ctx.fillRect(0, 0, 512, 512);
      
      // 3. Fill Light - Top Left (Soft Blue-Grey)
      const fillLight = ctx.createRadialGradient(100, 100, 0, 100, 100, 150);
      fillLight.addColorStop(0, 'rgba(200, 210, 255, 0.6)');
      fillLight.addColorStop(0.4, 'rgba(100, 120, 180, 0.2)');
      fillLight.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = fillLight;
      ctx.fillRect(0, 0, 512, 512);
      
      // 4. Horizon/Rim Light (Sharp edge definition)
      // A subtle blue horizon line to catch the edges
      const horizon = ctx.createLinearGradient(0, 250, 0, 350);
      horizon.addColorStop(0, 'rgba(0,0,0,0)');
      horizon.addColorStop(0.5, 'rgba(60, 100, 180, 0.3)');
      horizon.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = horizon;
      ctx.fillRect(0, 0, 512, 512);
      
      const texture = new THREE.CanvasTexture(canvas);
      texture.mapping = THREE.EquirectangularReflectionMapping;
      
      this.envMap = pmremGenerator.fromEquirectangular(texture).texture;
      pmremGenerator.dispose();
      texture.dispose();
      
      this.scene.environment = this.envMap;
    }

    async loadModel() {
      this.createEnvMap();
      
      const loader = new GLTFLoaderSimple();
      
      try {
        const gltf = await loader.load(CONFIG.logoPath);
        this.model = gltf.scene;
        
        // Center the model
        const box = new THREE.Box3().setFromObject(this.model);
        const center = box.getCenter(new THREE.Vector3());
        this.model.position.sub(center);
        
        // Scale
        this.model.scale.setScalar(CONFIG.logoScale);
        
        // Apply chrome material
        this.applyMaterial();
        
        this.scene.add(this.model);
      } catch (error) {
        console.warn('GLB load failed, using placeholder:', error);
        this.createPlaceholder();
      }
    }

    applyMaterial() {
      const { material: matConfig, texture: texConfig } = CONFIG;
      
      // Create a fresh material with our exact settings
      const newMaterial = new THREE.MeshStandardMaterial({
        color: new THREE.Color(matConfig.color),
        emissive: new THREE.Color(matConfig.emissiveColor),
        emissiveIntensity: matConfig.emissiveIntensity,
        roughness: matConfig.roughness,
        metalness: matConfig.metalness,
        envMap: this.envMap,
        envMapIntensity: matConfig.envIntensity,
        opacity: texConfig.opacity,
        transparent: texConfig.transparent,
        alphaTest: texConfig.alphaTest,
        flatShading: texConfig.flatShading,
        wireframe: texConfig.wireframe,
        // Ensure proper normals for smooth reflections
        normalScale: new THREE.Vector2(1, 1),
        side: texConfig.side === 'back' ? THREE.BackSide : 
              texConfig.side === 'double' ? THREE.DoubleSide : THREE.FrontSide
      });
      
      // Apply to all meshes
      this.model.traverse((child) => {
        if (child.isMesh) {
          // Dispose old material
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach(mat => mat.dispose());
            } else {
              child.material.dispose();
            }
          }
          // Apply new material
          child.material = newMaterial;
        }
      });
    }

    createPlaceholder() {
      const geometry = new THREE.BoxGeometry(1.5, 1.5, 1.5);
      const material = new THREE.MeshStandardMaterial({
        color: 0x4a4a6a,
        metalness: 0.7,
        roughness: 0.3,
        emissive: 0x1a1a2a,
        emissiveIntensity: 0.3,
        envMap: this.envMap
      });
      
      this.model = new THREE.Mesh(geometry, material);
      this.model.rotation.x = Math.PI * 0.1;
      this.model.rotation.y = Math.PI * 0.25;
      this.model.scale.setScalar(CONFIG.logoScale);
      
      this.scene.add(this.model);
    }

    async setupTracking() {
      const onTrackingUpdate = (x, y, z) => {
        this.cameraController.setTargetOffset(x, y, z);
      };

      this.fallbackAnimator = new FallbackAnimator(onTrackingUpdate);

      if (this.reducedMotion) {
        this.fallbackAnimator.setSpeed(CONFIG.fallbackAnimationSpeed * 0.3);
        this.fallbackAnimator.setRadius({ x: 0.1, y: 0.05 });
        this.fallbackAnimator.start();
        this.activeTracker = 'fallback';
        return;
      }

      if (isMobile()) {
        await this.setupMobileTracking(onTrackingUpdate);
      } else {
        await this.setupDesktopTracking(onTrackingUpdate);
      }
    }

    async setupMobileTracking(onUpdate) {
      if (!hasGyroscope()) {
        this.fallbackAnimator.start();
        this.activeTracker = 'fallback';
        return;
      }

      this.gyroscopeTracker = new GyroscopeTracker(onUpdate);

      if (gyroscopeNeedsPermission()) {
        // Need user gesture for iOS - use fallback initially
        this.fallbackAnimator.start();
        this.activeTracker = 'fallback';
        this.createPermissionButton();
      } else {
        const started = await this.gyroscopeTracker.start();
        if (started) {
          this.activeTracker = 'gyroscope';
        } else {
          this.fallbackAnimator.start();
          this.activeTracker = 'fallback';
        }
      }
    }

    async setupDesktopTracking(onUpdate) {
      if (!hasCameraAccess()) {
        this.fallbackAnimator.start();
        this.activeTracker = 'fallback';
        return;
      }

      this.faceTracker = new FaceTracker(onUpdate);
      
      // Start fallback while waiting for face tracking
      this.fallbackAnimator.start();
      this.activeTracker = 'fallback';

      setTimeout(async () => {
        const started = await this.faceTracker.start();
        if (started) {
          this.fallbackAnimator.stop();
          this.activeTracker = 'face';
        }
      }, CONFIG.cameraRequestDelay);
    }

    createPermissionButton() {
      const button = document.createElement('button');
      button.textContent = 'Tap to enable motion';
      button.style.cssText = `
        position: fixed;
        bottom: 2rem;
        left: 50%;
        transform: translateX(-50%);
        padding: 0.75rem 1.5rem;
        background: rgba(255, 255, 255, 0.1);
        border: 1px solid rgba(255, 255, 255, 0.2);
        border-radius: 2rem;
        color: white;
        font-size: 0.875rem;
        cursor: pointer;
        backdrop-filter: blur(10px);
        z-index: 100;
      `;

      button.addEventListener('click', async () => {
        if (this.gyroscopeTracker) {
          const granted = await this.gyroscopeTracker.requestPermission();
          if (granted) {
            const started = await this.gyroscopeTracker.start();
            if (started) {
              this.fallbackAnimator.stop();
              this.activeTracker = 'gyroscope';
            }
          }
        }
        button.remove();
      });

      document.body.appendChild(button);
    }

    setupEventListeners() {
      window.addEventListener('resize', () => this.handleResize());
      
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
          this.pause();
        } else {
          this.resume();
        }
      });
    }

    handleResize() {
      const width = window.innerWidth;
      const height = window.innerHeight;
      
      this.cameraController.resize(width, height);
      this.renderer.setSize(width, height);
    }

    start() {
      if (this.isRunning) return;
      this.isRunning = true;
      this.lastTime = performance.now();
      this.animate();
    }

    pause() {
      this.isRunning = false;
      if (this.animationId) {
        cancelAnimationFrame(this.animationId);
        this.animationId = null;
      }
    }

    resume() {
      if (!this.isRunning) {
        this.isRunning = true;
        this.lastTime = performance.now();
        this.animate();
      }
    }

    animate() {
      if (!this.isRunning) return;
      
      this.animationId = requestAnimationFrame(() => this.animate());
      
      const currentTime = performance.now();
      const deltaTime = currentTime - this.lastTime;
      this.lastTime = currentTime;
      
      // Update fallback animation
      if (this.activeTracker === 'fallback') {
        this.fallbackAnimator.update(currentTime);
      }
      
      // Update camera
      this.cameraController.update(deltaTime);
      
      // Render
      this.renderer.render(this.scene, this.camera);
    }

    cleanup() {
      this.pause();
      
      if (this.faceTracker) this.faceTracker.stop();
      if (this.gyroscopeTracker) this.gyroscopeTracker.stop();
      
      if (this.model) {
        this.model.traverse((child) => {
          if (child.geometry) child.geometry.dispose();
          if (child.material) {
            if (Array.isArray(child.material)) {
              child.material.forEach(mat => mat.dispose());
            } else {
              child.material.dispose();
            }
          }
        });
      }
      
      if (this.envMap) this.envMap.dispose();
      if (this.renderer) this.renderer.dispose();
      
      const canvas = document.getElementById('logo-layer');
      if (canvas && canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    }
  }

  // ================================
  // Initialize
  // ================================
  function initLogoLayer() {
    const layer = new LogoLayer();
    layer.init().then((success) => {
      if (success) {
        console.log('Logo layer initialized');
      }
    }).catch((error) => {
      console.error('Logo layer error:', error);
    });
    
    window.__LOGO_LAYER__ = layer;
  }

  // Wait for Three.js to be available
  function waitForThree() {
    if (typeof THREE !== 'undefined') {
      // Small delay to let background initialize first
      setTimeout(initLogoLayer, 200);
    } else {
      setTimeout(waitForThree, 100);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', waitForThree);
  } else {
    waitForThree();
  }
})();
