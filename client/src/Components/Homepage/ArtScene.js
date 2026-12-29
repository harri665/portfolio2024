import { Canvas, useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

// the art hero's blob. scrolling defocuses it into a warm light behind the first rows of the
// gallery, which then goes out. `still` (reduced motion) keeps it in place and only fades it

const DISTORTION = 0.2;

// in viewport heights scrolled
const MELT = [0, 0.85];
const GO_OUT = [1.15, 2.5];
const STILL_FADE = [0.1, 0.7];

const GROW = 2; // extra scale once it's a light
const LIGHT = 0.28; // how bright it stays behind the cards
const BLUR = 0.13; // of the viewport height

export default function ArtScene({ still = false, onFirstFrame }) {
  const compact = useMemo(
    () => window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches ?? false,
    []
  );

  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 60, near: 0.5, far: 20 }}
      dpr={[1, 1.5]}
      frameloop={still ? 'demand' : 'always'}
      gl={{ antialias: false, alpha: true }}
      resize={{ scroll: false }}
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <Blob still={still} samples={compact ? 2 : 4} onFirstFrame={onFirstFrame} />
    </Canvas>
  );
}

function Blob({ still, samples, onFirstFrame }) {
  const mesh = useRef(null);
  const drawn = useRef(false);
  const time = useRef(2);
  const scroll = useRef(null);
  const invalidate = useThree((state) => state.invalidate);
  const uniforms = useMemo(
    () => ({ time: { value: 2 }, distortionFactor: { value: DISTORTION } }),
    []
  );
  const lens = useMemo(() => createLens(samples), [samples]);

  useEffect(() => () => lens.dispose(), [lens]);

  useEffect(() => {
    if (!still) {
      return undefined;
    }
    const redraw = () => invalidate();
    window.addEventListener('scroll', redraw, { passive: true });
    return () => window.removeEventListener('scroll', redraw);
  }, [still, invalidate]);

  // priority 1 takes over rendering from r3f
  useFrame(({ gl, scene, camera, size, viewport }, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1);
    const target = window.scrollY / Math.max(1, size.height);
    // eased so a mouse wheel's steps don't show
    scroll.current =
      still || scroll.current === null
        ? target
        : THREE.MathUtils.damp(scroll.current, target, 9, delta);
    const y = scroll.current;

    const melt = still ? 0 : ramp(y, MELT);
    const out = still ? ramp(y, STILL_FADE) : ramp(y, GO_OUT);
    gl.domElement.style.visibility = out < 1 ? '' : 'hidden';
    if (out >= 1) {
      return;
    }

    if (!still) {
      time.current += delta;
    }
    const t = time.current;
    uniforms.time.value = t;

    const wide = size.width >= 900;
    const blob = mesh.current;
    blob.scale.setScalar((wide ? 1.2 : 0.8) * (1 + melt * (wide ? GROW : GROW * 1.6)));
    blob.position.y = THREE.MathUtils.lerp(
      wide ? 0.25 : viewport.height * 0.17,
      -viewport.height * 0.08,
      melt
    );
    blob.rotation.set(
      0.2 + Math.sin(t * 0.28) * 0.06,
      Math.sin(t * 0.5) * 0.2 + melt * 0.6,
      t * 0.02
    );

    // focus goes a bit ahead of size, so it's never a big hard shape sliding under the text
    const soft = Math.pow(melt, 0.8);
    lens.render(gl, scene, camera, {
      radius: soft * BLUR * size.height * viewport.dpr,
      light: THREE.MathUtils.lerp(1, LIGHT, soft) * (1 - out),
      warmth: soft * 0.8,
    });

    if (!drawn.current) {
      drawn.current = true;
      onFirstFrame?.();
    }
  }, 1);

  return (
    <mesh ref={mesh}>
      {/* needs this many segments or the ripples show up as facets */}
      <torusKnotGeometry args={[0.5, 0.3, 1024, 128, 2]} />
      <shaderMaterial
        uniforms={uniforms}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        transparent
      />
    </mesh>
  );
}

// draws the scene to a mipmapped texture, then to the screen through a disc blur. reading the
// smaller mips keeps it at a few taps however wide the blur gets
function createLens(samples) {
  const target = new THREE.WebGLRenderTarget(1, 1, {
    samples,
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const material = new THREE.ShaderMaterial({
    uniforms: {
      scene: { value: target.texture },
      resolution: { value: new THREE.Vector2(1, 1) },
      radius: { value: 0 },
      light: { value: 1 },
      warmth: { value: 0 },
    },
    vertexShader: lensVertexShader,
    fragmentShader: lensFragmentShader,
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const quad = new THREE.Mesh(geometry, material);
  quad.frustumCulled = false;
  const screen = new THREE.Scene();
  screen.add(quad);
  const buffer = new THREE.Vector2();

  return {
    render(gl, scene, camera, { radius, light, warmth }) {
      gl.getDrawingBufferSize(buffer);
      if (target.width !== buffer.x || target.height !== buffer.y) {
        target.setSize(buffer.x, buffer.y);
        material.uniforms.resolution.value.copy(buffer);
      }
      material.uniforms.radius.value = radius;
      material.uniforms.light.value = light;
      material.uniforms.warmth.value = warmth;
      gl.setRenderTarget(target);
      gl.clear();
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      gl.render(screen, camera);
    },
    dispose() {
      target.dispose();
      material.dispose();
      geometry.dispose();
    },
  };
}

function ramp(value, [start, end]) {
  return THREE.MathUtils.smoothstep(value, start, end);
}

const vertexShader = `
  varying vec2 vUv;
  uniform float time;
  uniform float distortionFactor;

  void main() {
    vUv = uv;
    vec3 p = position;
    p.x += sin(p.y * 10.0 + time) * distortionFactor;
    p.y += cos(p.x * 10.0 + time) * distortionFactor;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const fragmentShader = `
  varying vec2 vUv;
  uniform float time;

  const vec3 CORAL = vec3(1.0, 0.36, 0.44);
  const vec3 AMBER = vec3(1.0, 0.68, 0.3);

  void main() {
    vec3 normal = normalize(vec3(vUv, 1.0));
    float fresnel = pow(1.0 - normal.z, 3.0);

    float r = 0.5 + 0.5 * sin(vUv.x * 2.0 + time * 0.5);
    float g = 0.5 + 0.5 * cos(vUv.y * 2.0 + time * 0.5);
    float b = 0.5 + 0.5 * sin((vUv.x + vUv.y) * 4.0 - time * 0.5);
    vec3 color = vec3(r, g, b);
    float lum = dot(color, vec3(0.333));
    vec3 tint = mix(CORAL, AMBER, smoothstep(0.2, 0.8, 0.5 * (r + b)));
    color = mix(color, tint * (0.55 + lum * 0.8), 0.72);

    color = mix(color, vec3(0.9, 0.9, 1.0) * fresnel, fresnel * 0.6);
    color = mix(color, vec3(1.0), fresnel);
    color = mix(color, vec3(0.8, 0.9, 1.0), fresnel);

    gl_FragColor = vec4(color, 0.7 + fresnel * 0.4);
  }
`;

const lensVertexShader = `
  void main() {
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const lensFragmentShader = `
  uniform sampler2D scene;
  uniform vec2 resolution;
  uniform float radius;
  uniform float light;
  uniform float warmth;

  const int TAPS = 24;

  void main() {
    vec4 color;
    if (radius < 0.5) {
      color = textureLod(scene, gl_FragCoord.xy / resolution, 0.0);
    } else {
      float lod = max(0.0, log2(radius * 0.5));
      color = vec4(0.0);
      float total = 0.0;
      for (int i = 0; i < TAPS; i++) {
        float d = sqrt((float(i) + 0.5) / float(TAPS));
        float a = float(i) * 2.399963;
        float w = exp(-2.0 * d * d);
        vec2 at = gl_FragCoord.xy + vec2(cos(a), sin(a)) * d * radius * 2.0;
        color += textureLod(scene, at / resolution, lod) * w;
        total += w;
      }
      color /= total;
    }
    // the blob drifts through mauve and olive, which look muddy as light
    float lum = dot(color.rgb, vec3(0.333));
    vec3 warm = lum * mix(vec3(1.75, 0.68, 0.57), vec3(1.65, 0.92, 0.43), gl_FragCoord.x / resolution.x);
    color.rgb = mix(color.rgb, warm, warmth) * light;
    color.a *= light;
    // a wide dim gradient bands badly without this
    float noise = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
    color.rgb = max(color.rgb + noise / 255.0 * step(0.002, color.a), 0.0);
    gl_FragColor = color;
  }
`;
