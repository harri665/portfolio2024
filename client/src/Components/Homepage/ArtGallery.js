import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import SubdomainNav from './SubdomainNav';
import { afterLoad } from './sceneStart';
import ErrorBoundary from '../ErrorBoundary';
import { GalleryMotionPicker, useGalleryMotion, useGalleryMotionName } from './galleryMotion';
import { SITE_MODES } from '../../utils/siteMode';
import Container from '../ui/Container';
import './gallery.css';

const ArtScene = lazy(() => import(/* webpackChunkName: "art-scene" */ './ArtScene'));

const SOFTWARE = {
  blender:      { ab: 'Bl', fg: '#ec7a1c', slug: 'blender' },
  houdini:      { ab: 'H',  fg: '#ff7a2f', slug: 'houdini' },
  painter:      { ab: 'Pt', fg: '#4fd07a', slug: '' },
  zbrush:       { ab: 'Zb', fg: '#d6a06a', slug: '' },
  photoshop:    { ab: 'Ps', fg: '#31a8ff', slug: '' },
  premiere:     { ab: 'Pr', fg: '#b39cff', slug: '' },
  aftereffects: { ab: 'Ae', fg: '#c89cff', slug: '' },
  nuke:         { ab: 'Nk', fg: '#f5c84b', slug: 'nuke' },
  unreal:       { ab: 'Ue', fg: '#cdd0ff', slug: 'unrealengine' },
  maya:         { ab: 'My', fg: '#3fb6c9', slug: 'autodeskmaya' },
};

// r is width / height of the cover, only set when it isn't 16:9
// project page reads this too, artstation titles can differ in case
export const WORKS = [
  { t: 'Train Heist Short Animation', video: true, sw: ['blender','houdini','premiere','aftereffects'],
    img: 'https://cdna.artstation.com/p/assets/covers/images/087/345/632/small_square/harri-harri-timeline-17-frame-at-0m5s.jpg?1745531768',
    id: 'YG6eN3', assets: 6, likes: 2, d: '' },
  { t: 'Beating Heart on Fire', video: true, sw: ['blender','houdini','aftereffects'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/091/843/023/small_square/harri-0118.jpg?1757968844',
    id: 'Bkl5Yr', r: 9 / 16, assets: 3, likes: 2, d: '' },
  { t: 'IXPE Data Visualization', video: true, sw: ['houdini','blender'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/091/763/703/small_square/harri-screenshot-2025-09-12-140418.jpg?1757707477',
    id: '8Bvxdn', assets: 9, likes: 4,
    d: 'Visualizes the magnetic field of a neutron star using NASA IXPE data. Houdini VDB tools build the smoke field and interpolate extra points from the data; final render in Blender.' },
  { t: 'Trex', video: true, sw: ['blender','houdini','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/094/040/704/small_square/harri-dino0025.jpg?1764267802',
    id: '5WxWAz', assets: 3, likes: 3, d: '' },
  { t: 'Benson Boone WIP', sw: ['blender','zbrush','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/084/878/808/small_square/harri-untitled15.jpg?1739406617',
    id: '8BP25Q', r: 9 / 16, assets: 5, likes: 2, d: '' },
  { t: 'Camping Tent', video: true, sw: ['blender','houdini','painter'],
    img: 'https://cdna.artstation.com/p/assets/video_clips/images/087/474/010/small_square/harri-thumb.jpg?1745887579',
    id: 'ZlBz9G', assets: 1, likes: 1,
    d: 'A detailed render for Madix Outdoors\' upcoming popup tent — asset modeling in Blender, dynamic cloth sim in Houdini, and realistic texturing in Substance.' },
  { t: 'Wolf Spider (Hogna Aspersa)', sw: ['blender','unreal'],
    img: 'https://cdna.artstation.com/p/assets/images/images/084/363/186/small_square/harri-spiderrender3.jpg?1738177916',
    id: 'x3Na22', assets: 6, likes: 2,
    d: 'Virtual spiders that replicate real-life motion for AIMRL — built to train an AI to recognize and drive a micro-robot. Modeled in Blender, 30+ hand-animated templates simulated in Unreal Engine.' },
  { t: 'Chappell Roan at the VMAs', sw: ['blender','painter'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/081/398/697/small_square/harri-render2.jpg?1730156809',
    id: 'wrOzd5', r: 9 / 16, assets: 2, likes: 1, d: '' },
  { t: 'Fire Tornado', video: true, sw: ['houdini','blender'],
    img: 'https://cdnb.artstation.com/p/assets/video_clips/images/078/247/277/small_square/harri-thumb.jpg?1721613180',
    id: 'g0ZEnE', assets: 1, likes: 4,
    d: 'Learning Pyro simulation in Houdini — and making a cool-looking fire tornado along the way.' },
  { t: 'Mocap and Simulation', video: true, sw: ['houdini','blender'],
    img: 'https://cdnb.artstation.com/p/assets/video_clips/images/078/247/243/small_square/harri-thumb.jpg?1721613065',
    id: 'BXxZKr', assets: 2, likes: 2, d: '' },
  { t: 'Water Planet Sim', video: true, sw: ['houdini','blender'],
    img: 'https://cdna.artstation.com/p/assets/covers/images/078/246/874/small_square/harri-harri-thumb.jpg?1721611693',
    id: 'PXzlDn', assets: 2, likes: 2,
    d: 'An abstract water-planet simulation built with Houdini\'s FLIP water system.' },
  { t: 'Jaeger - Pacific Rim', video: true, sw: ['blender','painter'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/063/631/107/20230605135702/small_square/harri-rdt-20230208-212005426228820742689064.jpg?1685991422',
    id: 'blJvrE', r: 1080 / 2203, assets: 4, likes: 4, d: '' },
  { t: 'Roam VR Room', sw: ['blender','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/092/634/308/small_square/harri-vrroom.jpg?1760208863',
    id: '4N5KY1', assets: 1, likes: 2, d: '' },
  { t: 'Titanfall Titan', video: true, sw: ['blender','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/063/630/778/small_square/harri-untitled.jpg?1685990856',
    id: 'LR8ykv', assets: 4, likes: 1, d: '' },
  { t: 'Girl with Robot Arms', sw: ['blender','zbrush','painter'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/070/159/287/small_square/harri-girlrobotarms.jpg?1701882861',
    id: '8bgGJG', assets: 4, likes: 1, d: '' },
  { t: 'Vi - Arcane', video: true, sw: ['blender','zbrush','painter'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/074/244/749/small_square/harri-viface.jpg?1711573575',
    id: 'PX3WRy', assets: 3, likes: 2, d: '' },
  { t: 'Buggy Driving Over Dune', video: true, sw: ['blender','houdini'],
    img: 'https://cdnb.artstation.com/p/assets/images/images/081/547/757/small_square/harri-0044.jpg?1730572570',
    id: 'L4Z4aA', assets: 2, likes: 1, d: '' },
  { t: 'Steampunk Scene', sw: ['blender','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/049/174/190/small_square/harri-1-1.jpg?1651850510',
    id: 'G8J3xV', assets: 1, likes: 7, d: '' },
  { t: 'Robot Head', sw: ['blender','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/074/243/594/small_square/harri-untitled.jpg?1711571286',
    id: 'dKNkWw', assets: 1, likes: 1, d: '' },
  { t: 'SRL Intro Animation', video: true, sw: ['blender','aftereffects'],
    img: 'https://cdna.artstation.com/p/assets/covers/images/072/037/714/small_square/harri-harri-screenshot-2024-01-28-225718.jpg?1706507884',
    id: 'LRd19v', r: 1755 / 922, assets: 1, likes: 2, d: '' },
  { t: 'Apocalypse City', sw: ['blender','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/063/629/540/20230605131533/small_square/harri-main.jpg?1685988934',
    id: 'YBRveY', assets: 2, likes: 2, d: '' },
  { t: 'Cyclops', sw: ['blender','zbrush','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/063/629/602/small_square/harri-main.jpg?1685989013',
    id: 'dKgV0J', assets: 3, likes: 2, d: '' },
  { t: 'Steampunk Robot Face', video: true, sw: ['blender','painter'],
    img: 'https://cdnb.artstation.com/p/assets/video_clips/images/048/711/027/small_square/harri-thumb.jpg?1650730763',
    id: 'YKzxgd', assets: 2, likes: 7, d: '' },
  { t: 'Gemini Titan', video: true, sw: ['blender','painter'],
    img: 'https://cdna.artstation.com/p/assets/images/images/049/174/296/small_square/harri-gemini.jpg?1651850684',
    id: 'B3zKgr', assets: 2, likes: 4,
    d: '3D model of concept art originally drawn by u/Wolfdawgartcorner.' },
];

function ToolBadge({ k }) {
  const s = SOFTWARE[k];
  const [failed, setFailed] = useState(false);
  if (!s) return null;
  const useIcon = s.slug && !failed;
  return (
    <span className="nf-tool" title={k} style={{ color: s.fg }}>
      {useIcon
        ? <img
            className="nf-tool-img"
            alt={k}
            src={`https://cdn.simpleicons.org/${s.slug}/${s.fg.replace('#', '')}`}
            onError={() => setFailed(true)}
          />
        : s.ab}
    </span>
  );
}

const MotionLink = motion(Link);

// the urls above are cropped squares, artstation keeps the whole frame at other sizes
function coverUrl(p, size) {
  return p.img.replace(/(\/\d{14})?\/small_square\//, `/${size}/`);
}

const REFLECTED = ['YG6eN3', '8Bvxdn', 'Bkl5Yr', 'L4Z4aA', 'BXxZKr', 'PXzlDn'].map((id) =>
  coverUrl(WORKS.find((p) => p.id === id), 'small')
);

const TILT = 12; // degrees

function tilt(event) {
  if (event.pointerType !== 'mouse') {
    return;
  }
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  el.style.setProperty('--rx', `${(0.5 - y) * TILT}deg`);
  el.style.setProperty('--ry', `${(x - 0.5) * TILT}deg`);
  el.style.setProperty('--gx', `${x * 100}%`);
  el.style.setProperty('--gy', `${y * 100}%`);
}

function untilt(event) {
  event.currentTarget.style.setProperty('--rx', '0deg');
  event.currentTarget.style.setProperty('--ry', '0deg');
}

function GRCard({ p, i, motionName, onFocusWork }) {
  const cardMotion = useGalleryMotion(motionName, i);
  const reduceMotion = useReducedMotion();
  const focus = () => onFocusWork(coverUrl(p, 'small'));
  const blur = () => onFocusWork(null);

  return (
    <MotionLink
      to={`/${p.id}`}
      {...cardMotion}
      className="gr-card"
      style={{ ...cardMotion.style, '--ratio': p.r || 16 / 9 }}
      onPointerEnter={focus}
      onPointerLeave={blur}
      onFocus={focus}
      onBlur={blur}
    >
      <div
        className="gr-stage"
        onPointerMove={reduceMotion ? undefined : tilt}
        onPointerLeave={reduceMotion ? undefined : untilt}
      >
        <div className="gr-slab">
          <div className="gr-face">
            <img
              className="gr-img"
              src={coverUrl(p, 'medium')}
              srcSet={`${coverUrl(p, 'medium')} 1x, ${coverUrl(p, 'large')} 2x`}
              alt=""
              loading={i < 3 ? 'eager' : 'lazy'}
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
          </div>
        </div>
      </div>
      <div className="gr-body">
        <h2 className="gr-name">{p.t}</h2>
        <div className="gr-tools">
          {p.sw.map((k) => <ToolBadge key={k} k={k} />)}
        </div>
      </div>
    </MotionLink>
  );
}

function ArtBackdrop({ focus }) {
  const reduceMotion = useReducedMotion();
  const [started, setStarted] = useState(false);
  const [drawn, setDrawn] = useState(false);
  const handleFirstFrame = useCallback(() => setDrawn(true), []);

  useEffect(() => afterLoad(() => setStarted(true)), []);

  return (
    <div
      aria-hidden="true"
      className="gr-backdrop pointer-events-none fixed inset-x-0 top-0 z-0 h-screen transition-opacity duration-1000"
      style={{ opacity: drawn ? 1 : 0 }}
    >
      {started && (
        <ErrorBoundary name="scene">
          <Suspense fallback={null}>
            <ArtScene
              images={REFLECTED}
              focus={focus}
              still={Boolean(reduceMotion)}
              onFirstFrame={handleFirstFrame}
            />
          </Suspense>
        </ErrorBoundary>
      )}
    </div>
  );
}

export default function ArtGallery() {
  const [motionName, setMotionName] = useGalleryMotionName();
  const focus = useRef(null);
  const handleFocusWork = useCallback((url) => {
    focus.current = url;
  }, []);

  return (
    <div className="gx nf gr">
      <ArtBackdrop focus={focus} />
      <SubdomainNav currentMode={SITE_MODES.ART} />

      <Container as="header" className="gr-hero relative z-[1]">
        <h1 className="hero-rise text-6xl font-semibold leading-none tracking-tight text-ink sm:text-8xl lg:text-9xl">
          3D art
        </h1>
        <p
          className="hero-rise mt-5 max-w-2xl text-base leading-relaxed text-ink-2 sm:text-lg"
          style={{ animationDelay: '80ms' }}
        >
          {WORKS.length} projects in modeling, animation, and simulation.
        </p>
      </Container>

      <Container className="relative z-[1] pb-24">
        <div key={motionName} className="gr-grid">
          {WORKS.map((p, i) => (
            <GRCard key={p.id} p={p} i={i} motionName={motionName} onFocusWork={handleFocusWork} />
          ))}
        </div>
      </Container>
      <GalleryMotionPicker name={motionName} onChange={setMotionName} />
    </div>
  );
}
