import { Canvas, useFrame, useThree } from '@react-three/fiber';
import React, { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';

import { apiUrl } from '../../utils/api';

// the rippling knot from the art hero as a polished object. it reflects the renders in the
// gallery: it drifts through `images`, and takes on whichever one `focus` holds

const HOLD_SECONDS = 6;
const RIPPLE = 0.17;
const RIPPLE_FREQ = 8;

export default function ArtScene({ images, focus, still = false, onFirstFrame }) {
  const compact = useMemo(
    () => window.matchMedia?.('(max-width: 768px), (pointer: coarse)').matches ?? false,
    []
  );

  return (
    <Canvas
      camera={{ position: [0, 0, 5], fov: 40, near: 1, far: 12 }}
      dpr={[1, compact ? 1.5 : 1.75]}
      frameloop={still ? 'demand' : 'always'}
      gl={{ antialias: true, alpha: true }}
      resize={{ scroll: false }}
      style={{ width: '100%', height: '100%', pointerEvents: 'none' }}
    >
      <Sculpture
        images={images}
        focus={focus}
        still={still}
        onFirstFrame={onFirstFrame}
      />
    </Canvas>
  );
}

function Sculpture({ images, focus, still, onFirstFrame }) {
  const mesh = useRef(null);
  const drawn = useRef(false);
  const time = useRef(2);
  const spin = useRef(0);
  const shown = useRef({ url: null, since: 0 });
  const textures = useReflections(images);
  const gl = useThree((state) => state.gl);
  const invalidate = useThree((state) => state.invalidate);

  const uniforms = useMemo(
    () => ({
      time: { value: 2 },
      ripple: { value: RIPPLE },
      from: { value: blank() },
      to: { value: blank() },
      blend: { value: 1 },
      fade: { value: 1 },
    }),
    []
  );

  useEffect(() => {
    if (!still) {
      return undefined;
    }
    const redraw = () => invalidate();
    window.addEventListener('scroll', redraw, { passive: true });
    return () => window.removeEventListener('scroll', redraw);
  }, [still, invalidate]);

  useFrame(({ viewport, size }, rawDelta) => {
    const el = mesh.current;
    const delta = Math.min(rawDelta, 0.1);
    const leave = Math.min(1, window.scrollY / Math.max(1, size.height * 0.85));
    el.visible = leave < 1;
    // nothing on screen, let the gpu idle under the gallery
    gl.domElement.style.visibility = leave < 1 ? '' : 'hidden';
    if (leave >= 1) {
      return;
    }

    if (!still) {
      time.current += delta;
      spin.current += delta * 0.05;
    }
    const t = time.current;

    const wide = size.width >= 900;
    const unit = Math.min(viewport.height, viewport.width * (wide ? 0.62 : 1.15));
    el.scale.setScalar(unit * 0.27 * (1 - leave * 0.12));
    el.position.set(
      wide ? viewport.width * 0.2 : viewport.width * 0.08,
      (wide ? 0.07 : 0.17) * viewport.height + leave * viewport.height * 0.42,
      0
    );
    el.rotation.set(
      0.2 + Math.sin(t * 0.28) * 0.06 + (still ? 0 : leave * 0.7),
      Math.sin(t * 0.4) * 0.2 + (still ? 0 : leave * 0.9),
      spin.current
    );

    uniforms.time.value = t;
    uniforms.fade.value = 1 - THREE.MathUtils.smoothstep(leave, 0.35, 0.95);
    reflect(uniforms, textures.current, images, focus?.current, shown.current, t, delta);
    if (still) {
      // no loop to run the crossfade
      uniforms.blend.value = 1;
    }

    if (!drawn.current) {
      drawn.current = true;
      onFirstFrame?.();
    }
  });

  return (
    <mesh ref={mesh}>
      {/* fewer segments and the ripples show facets */}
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

function useReflections(images) {
  const textures = useRef(new Map());
  const invalidate = useThree((state) => state.invalidate);

  useEffect(() => {
    const loaded = textures.current;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    let gone = false;
    images.forEach((url) => {
      // artstation sends no CORS headers. if this fails the studio lights still carry it
      loader.load(apiUrl(`/proxy/image?url=${encodeURIComponent(url)}`), (texture) => {
        if (gone) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.MirroredRepeatWrapping;
        texture.wrapT = THREE.MirroredRepeatWrapping;
        loaded.set(url, texture);
        invalidate();
      }, undefined, () => {});
    });
    return () => {
      gone = true;
      loaded.forEach((texture) => texture.dispose());
      loaded.clear();
    };
  }, [images, invalidate]);

  return textures;
}

function reflect(uniforms, textures, images, focused, shown, t, delta) {
  uniforms.blend.value = Math.min(1, uniforms.blend.value + delta / 1.4);
  if (uniforms.blend.value < 1) {
    return;
  }
  const ready = images.filter((url) => textures.has(url));
  if (!ready.length) {
    return;
  }
  let next = shown.url;
  if (focused && textures.has(focused)) {
    next = focused;
  } else if (!next || t - shown.since > HOLD_SECONDS) {
    next = ready[(ready.indexOf(next) + 1) % ready.length];
  }
  if (next === shown.url) {
    return;
  }
  uniforms.from.value = uniforms.to.value;
  uniforms.to.value = textures.get(next);
  uniforms.blend.value = 0;
  shown.url = next;
  shown.since = t;
}

function blank() {
  const texture = new THREE.DataTexture(new Uint8Array([9, 10, 12, 255]), 1, 1);
  texture.needsUpdate = true;
  return texture;
}

const vertexShader = `
  uniform float time;
  uniform float ripple;
  varying vec3 vNormal;
  varying vec3 vView;

  const float FREQ = ${RIPPLE_FREQ.toFixed(1)};

  void main() {
    vec3 p = position;
    p.x += sin(p.y * FREQ + time) * ripple;
    float a = FREQ * ripple * cos(position.y * FREQ + time);
    p.y += cos(p.x * FREQ + time) * ripple;
    float b = -FREQ * ripple * sin(p.x * FREQ + time);

    // the ripple is two shears, so this is its exact inverse transpose
    vec3 n = normal;
    n.y -= a * n.x;
    n.x -= b * n.y;

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    vNormal = normalMatrix * n;
    vView = -view.xyz;
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = `
  uniform sampler2D from;
  uniform sampler2D to;
  uniform float blend;
  uniform float fade;
  varying vec3 vNormal;
  varying vec3 vView;

  float softbox(vec3 r, vec3 dir, float size, float blur) {
    return smoothstep(size - blur, size + blur, dot(r, normalize(dir)));
  }

  void main() {
    vec3 v = normalize(vView);
    vec3 n = normalize(vNormal);
    // interpolated normals can tip past the horizon on the crests
    n = normalize(n - v * min(dot(n, v) - 0.02, 0.0));
    vec3 r = reflect(-v, n);

    // a blurred read of the render, wrapped round the object. fixed lod because the triangles are
    // so small that automatic mip picking speckles
    vec2 uv = 0.5 + r.xy * vec2(0.46, 0.46);
    vec3 render = mix(textureLod(from, uv, 4.0).rgb, textureLod(to, uv, 4.0).rgb, smoothstep(0.0, 1.0, blend));

    float facing = max(dot(n, v), 0.0);
    float fresnel = 0.35 + 0.65 * pow(1.0 - facing, 4.0);

    vec3 color = vec3(0.012, 0.013, 0.016);
    color += render * (0.55 + 0.6 * fresnel);
    color += vec3(1.0, 0.97, 0.93) * softbox(r, vec3(-0.55, 0.8, 0.45), 0.9, 0.05) * 1.1;
    color += vec3(0.75, 0.84, 1.0) * softbox(r, vec3(0.95, 0.15, -0.1), 0.88, 0.1) * 0.4;
    // folds facing away from the key light fall into shade
    color *= mix(0.3, 1.0, smoothstep(-0.7, 0.6, dot(n, normalize(vec3(-0.4, 0.75, 0.5)))));

    gl_FragColor = vec4(color, fade);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;
