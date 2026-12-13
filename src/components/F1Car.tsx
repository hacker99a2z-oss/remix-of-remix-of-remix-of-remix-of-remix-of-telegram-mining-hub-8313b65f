import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer, useGLTF } from '@react-three/drei';
import { Group, Mesh } from 'three';
import formulaModel from '@/assets/models/purple-formula-body.glb.asset.json';
import { createCar, stepCar, carFits, CAR_SCALE, type CarState, type CarInput } from '@/game/sim/car';
import { keyboardInput, type MoveInput } from '@/game/sim/player';

// Canvas box in map px, centred on the car's ground point.
const SIZE = 220;
const PIXELS_PER_UNIT = 20;
const HALF = SIZE / 2 / PIXELS_PER_UNIT;
const VIEW_ELEVATION = 62 * Math.PI / 180;

declare global {
  interface Window {
    __car?: { state: CarState; place: (x: number, y: number, heading: number, speed: number) => void; sim: (seconds: number, input: CarInput) => void; resume: () => void; fits: () => boolean };
  }
}

function ImportedFormula() {
  const { scene } = useGLTF(formulaModel.url);
  const model = useMemo(() => scene.clone(true), [scene]);
  useLayoutEffect(() => {
    model.traverse(object => {
      if (object instanceof Mesh) { object.castShadow = true; object.receiveShadow = true; }
    });
  }, [model]);
  return <primitive object={model} />;
}

export function Car({ car, input, active, wrapper, follow, visual = false }: {
  visual?: boolean; car: CarState; input: RefObject<MoveInput>; active: RefObject<boolean>;
  wrapper: RefObject<HTMLDivElement | null>; follow: RefObject<((x: number, y: number, heading?: number) => void) | null>;
}) {
  const body = useRef<Group>(null);
  const chassis = useRef<Group>(null);
  const keys = useMemo(() => new Set<string>(), []);
  const manual = useRef(false);

  useEffect(() => {
    if (!import.meta.env.DEV || visual) return;
    window.__car = {
      state: car,
      place: (x, y, heading, speed) => {
        if (!carFits(x, y, heading)) throw new Error('Car placement is outside the track');
        manual.current = true;
        Object.assign(car, createCar(), { x, y, heading, speed });
      },
      sim: (seconds, controls) => {
        manual.current = true;
        for (let t = 0; t < seconds; t += 1 / 120) stepCar(car, controls, Math.min(1 / 120, seconds - t));
      },
      resume: () => { manual.current = false; },
      fits: () => carFits(car.x, car.y, car.heading),
    };
    return () => { delete window.__car; };
  }, [car]);

  useEffect(() => {
    if (visual) return;
    const codes = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
    const down = (e: KeyboardEvent) => { if (active.current && codes.has(e.code)) { e.preventDefault(); keys.add(e.code); } };
    const up = (e: KeyboardEvent) => { keys.delete(e.code); };
    const blur = () => keys.clear();
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur); };
  }, [keys, active]);

  useFrame((_, delta) => {
    const k = keyboardInput(keys);
    const stick = active.current ? input.current : { x: 0, y: 0 };
    if (!active.current) keys.clear();
    if (!visual && !manual.current) stepCar(car, { steer: stick.x + k.x, throttle: -(stick.y + k.y) }, delta);
    if (body.current) body.current.rotation.y = -car.heading;
    if (chassis.current) {
      // No engine shake (keeps the cockpit steady); body roll in corners, squat under power.
      chassis.current.position.y = 0;
      chassis.current.rotation.z = -car.roll;
      chassis.current.rotation.x = car.pitch;
    }
    const el = wrapper.current;
    if (el) {
      el.style.transform = `translate3d(${car.x - SIZE / 2}px, ${car.y - SIZE / 2}px, 0)`;
      el.style.zIndex = String(Math.round(car.y));
      if (body.current?.getObjectByProperty('isMesh', true)) el.dataset['sceneReady'] = '1';
      if (import.meta.env.DEV) {
        el.dataset['carX'] = car.x.toFixed(1);
        el.dataset['carY'] = car.y.toFixed(1);
        el.dataset['carSteer'] = car.steer.toFixed(3);
        el.dataset['carSpeed'] = car.speed.toFixed(2);
        el.dataset['carHeading'] = car.heading.toFixed(3);
      }
    }
    if (!visual && active.current) follow.current?.(car.x, car.y, car.heading);
  });

  return (
    <group ref={body} scale={CAR_SCALE}>
      <group ref={chassis}>
        <Suspense fallback={null}><ImportedFormula /></Suspense>
      </group>
    </group>
  );
}

export function F1Car({ input, active, follow, carRef, parked = false }: {
  parked?: boolean;
  input: RefObject<MoveInput>; active: RefObject<boolean>;
  follow: RefObject<((x: number, y: number, heading?: number) => void) | null>;
  carRef: RefObject<CarState>;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const start = carRef.current;
  return (
    <div
      ref={wrapper}
      data-testid="f1-car"
      aria-label="Purple Formula race car"
      className="pointer-events-none absolute top-0 left-0"
      style={{ width: SIZE, height: SIZE, transform: `translate3d(${start.x - SIZE / 2}px, ${start.y - SIZE / 2}px, 0)` }}
    >
      <Canvas
        resize={{ offsetSize: true }}
        shadows
        orthographic
        dpr={[1, 2]}
        camera={{
          position: [0, Math.sin(VIEW_ELEVATION) * 10, Math.cos(VIEW_ELEVATION) * 10],
          left: -HALF, right: HALF, top: HALF, bottom: -HALF, near: .1, far: 50, zoom: 1,
        }}
        gl={{ alpha: true, antialias: true }}
        onCreated={s => { s.gl.setClearColor(0x000000, 0); s.camera.lookAt(0, 0, 0); }}
      >
        <hemisphereLight args={['#fff7df', '#536b45', 1.4]} />
        <directionalLight castShadow position={[-3, 8, 4]} intensity={2.4} color="#fff1cf"
          shadow-mapSize={[1024, 1024]} shadow-camera-left={-3} shadow-camera-right={3} shadow-camera-top={3} shadow-camera-bottom={-3} />
        <Environment resolution={64}>
          <Lightformer intensity={1.6} position={[0, 5, 0]} scale={[8, 8, 1]} />
          <Lightformer intensity={.8} color="#a9d7ee" position={[-4, 2, 2]} rotation-y={Math.PI / 2} scale={[5, 3, 1]} />
        </Environment>
        <mesh rotation-x={-Math.PI / 2} receiveShadow>
          <planeGeometry args={[10, 10]} />
          <shadowMaterial transparent opacity={.32} />
        </mesh>
        <Car visual={parked} car={carRef.current} input={input} active={active} wrapper={wrapper} follow={follow} />
      </Canvas>
    </div>
  );
}
