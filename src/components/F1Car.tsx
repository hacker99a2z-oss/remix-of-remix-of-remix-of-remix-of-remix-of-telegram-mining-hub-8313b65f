import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Environment, Lightformer } from '@react-three/drei';
import { Group } from 'three';
import { createCar, stepCar, carFits, WHEEL_RADIUS, CAR_SCALE, type CarState, type CarInput } from '@/game/sim/car';
import { keyboardInput, type MoveInput } from '@/game/sim/player';

// Canvas box in map px, centred on the car's ground point.
const SIZE = 220;
const PIXELS_PER_UNIT = 20;
const HALF = SIZE / 2 / PIXELS_PER_UNIT;
const VIEW_ELEVATION = 62 * Math.PI / 180;

const RED = '#d8141c';
const DARK = '#151518';
const CARBON = '#24252a';
const WHITE = '#f4f4f4';

declare global {
  interface Window {
    __car?: { state: CarState; place: (x: number, y: number, heading: number, speed: number) => void; sim: (seconds: number, input: CarInput) => void; resume: () => void; fits: () => boolean };
  }
}

function Tire({ width, radius, car }: { width: number; radius: number; car: CarState }) {
  const spin = useRef<Group>(null);
  useFrame(() => {
    if (spin.current) spin.current.rotation.x = -car.wheelSpin * WHEEL_RADIUS / (radius * CAR_SCALE * PIXELS_PER_UNIT);
  });
  return (
    <group ref={spin}>
      <mesh rotation-z={Math.PI / 2} castShadow>
        <cylinderGeometry args={[radius, radius, width, 28]} />
        <meshStandardMaterial color={DARK} roughness={.85} />
      </mesh>
      {/* Red sidewall stripe and rim so the spin reads from above. */}
      {[-1, 1].map(side => (
        <group key={side} position-x={side * (width / 2 + .002)}>
          <mesh rotation-y={side * Math.PI / 2}>
            <ringGeometry args={[radius * .72, radius * .8, 28]} />
            <meshStandardMaterial color={RED} />
          </mesh>
          <mesh rotation-y={side * Math.PI / 2}>
            <circleGeometry args={[radius * .55, 20]} />
            <meshStandardMaterial color="#9aa0a8" metalness={.8} roughness={.3} />
          </mesh>
          {[0, 1, 2].map(i => (
            <mesh key={i} rotation-x={i * Math.PI / 3} position-x={side * .004}>
              <boxGeometry args={[.01, radius * 1.05, .04]} />
              <meshStandardMaterial color={DARK} />
            </mesh>
          ))}
        </group>
      ))}
    </group>
  );
}

export function Car({ car, input, active, wrapper, follow, visual = false }: {
  visual?: boolean; car: CarState; input: RefObject<MoveInput>; active: RefObject<boolean>;
  wrapper: RefObject<HTMLDivElement | null>; follow: RefObject<((x: number, y: number, heading?: number) => void) | null>;
}) {
  const body = useRef<Group>(null);
  const chassis = useRef<Group>(null);
  const frontL = useRef<Group>(null);
  const frontR = useRef<Group>(null);
  const helmet = useRef<Group>(null);
  const wheel = useRef<Group>(null);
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
    for (const f of [frontL, frontR]) if (f.current) f.current.rotation.y = -car.steer;
    if (wheel.current) wheel.current.rotation.z = -car.steer * 2.2;
    if (helmet.current) helmet.current.rotation.z = 0;
    const el = wrapper.current;
    if (el) {
      el.style.transform = `translate3d(${car.x - SIZE / 2}px, ${car.y - SIZE / 2}px, 0)`;
      el.style.zIndex = String(Math.round(car.y));
      el.dataset['sceneReady'] = '1';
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

  const red = <meshStandardMaterial color={RED} metalness={.35} roughness={.28} />;
  const carbon = <meshStandardMaterial color={CARBON} metalness={.2} roughness={.6} />;

  return (
    <group ref={body} scale={CAR_SCALE}>
      <group ref={chassis}>
        {/* Floor and plank */}
        <mesh position={[0, .07, .15]} castShadow><boxGeometry args={[1.05, .05, 2.5]} />{carbon}</mesh>
        {/* Nose cone, tapering forward */}
        <mesh position={[0, .2, -1.05]} rotation-x={-Math.PI / 2} castShadow>
          <cylinderGeometry args={[.07, .2, 1.1, 16]} />{red}
        </mesh>
        <mesh position={[0, .2, -1.6]} castShadow><sphereGeometry args={[.07, 12, 10]} />{red}</mesh>
        {/* Monocoque and cockpit */}
        <mesh position={[0, .26, -.2]} castShadow><boxGeometry args={[.5, .3, .9]} />{red}</mesh>
        <mesh position={[0, .38, -.12]}><boxGeometry args={[.32, .06, .5]} /><meshStandardMaterial color={DARK} /></mesh>
        {/* Sidepods */}
        {[-1, 1].map(s => (
          <group key={s}>
            <mesh position={[s * .38, .22, .3]} castShadow><boxGeometry args={[.3, .24, .9]} />{red}</mesh>
            <mesh position={[s * .38, .22, -.17]}><boxGeometry args={[.26, .18, .05]} /><meshStandardMaterial color={DARK} /></mesh>
            <mesh position={[s * .38, .35, .3]}><boxGeometry args={[.3, .01, .6]} /><meshStandardMaterial color={WHITE} /></mesh>
          </group>
        ))}
        {/* Engine cover tapering to the rear, with airbox */}
        <mesh position={[0, .3, .65]} rotation-x={Math.PI / 2} castShadow>
          <cylinderGeometry args={[.22, .1, 1.1, 16]} />{red}
        </mesh>
        <mesh position={[0, .5, .2]} castShadow><boxGeometry args={[.16, .2, .3]} />{red}</mesh>
        <mesh position={[0, .52, .06]}><boxGeometry args={[.12, .1, .02]} /><meshStandardMaterial color={DARK} /></mesh>
        <mesh position={[0, .38, .9]}><boxGeometry args={[.02, .18, .7]} />{red}</mesh>
        {/* Halo */}
        <mesh position={[0, .52, -.12]} rotation-x={-Math.PI / 2} castShadow>
          <torusGeometry args={[.2, .025, 8, 20, Math.PI]} />{carbon}
        </mesh>
        <mesh position={[0, .45, -.36]}><boxGeometry args={[.04, .14, .04]} />{carbon}</mesh>
        {/* Driver: helmet with visor, shoulders, steering wheel */}
        <group ref={helmet} position={[0, .47, -.05]}>
          <mesh castShadow><sphereGeometry args={[.14, 20, 16]} /><meshStandardMaterial color={RED} metalness={.4} roughness={.2} /></mesh>
          <mesh position={[0, .01, -.09]} rotation-x={.1}><boxGeometry args={[.2, .06, .1]} /><meshStandardMaterial color="#0d1730" metalness={.9} roughness={.1} /></mesh>
          <mesh position={[0, .1, .02]}><boxGeometry args={[.05, .04, .18]} /><meshStandardMaterial color={WHITE} /></mesh>
        </group>
        <mesh position={[0, .38, .05]}><boxGeometry args={[.36, .08, .14]} /><meshStandardMaterial color="#2c2c34" /></mesh>
        <group ref={wheel} position={[0, .42, -.3]} rotation-x={-.6}>
          <mesh><boxGeometry args={[.18, .06, .02]} /><meshStandardMaterial color={DARK} /></mesh>
        </group>
        {/* Number */}
        <mesh position={[0, .32, -.9]} rotation-x={-Math.PI / 2 + .15}><circleGeometry args={[.1, 20]} /><meshStandardMaterial color={WHITE} /></mesh>
        {/* Front wing with endplates */}
        <mesh position={[0, .08, -1.6]} castShadow><boxGeometry args={[1.45, .04, .28]} />{red}</mesh>
        <mesh position={[0, .13, -1.5]}><boxGeometry args={[1.3, .03, .12]} /><meshStandardMaterial color={WHITE} /></mesh>
        {[-1, 1].map(s => <mesh key={s} position={[s * .73, .13, -1.6]}><boxGeometry args={[.03, .14, .34]} />{carbon}</mesh>)}
        {/* Rear wing, pillars and endplates */}
        <mesh position={[0, .68, 1.38]} castShadow><boxGeometry args={[1.02, .05, .26]} />{red}</mesh>
        <mesh position={[0, .6, 1.42]}><boxGeometry args={[1.0, .03, .14]} />{carbon}</mesh>
        {[-1, 1].map(s => <mesh key={s} position={[s * .52, .55, 1.38]} castShadow><boxGeometry args={[.03, .36, .36]} />{red}</mesh>)}
        <mesh position={[0, .45, 1.3]}><boxGeometry args={[.05, .3, .05]} />{carbon}</mesh>
        {/* Suspension arms */}
        {[-1, 1].map(s => (
          <group key={s}>
            <mesh position={[s * .4, .25, -1]} rotation-z={s * .08}><boxGeometry args={[.42, .02, .03]} />{carbon}</mesh>
            <mesh position={[s * .42, .25, 1.05]}><boxGeometry args={[.36, .02, .03]} />{carbon}</mesh>
          </group>
        ))}
      </group>
      {/* Wheels: fronts steer, all four spin */}
      <group ref={frontL} position={[-.64, .27, -1]}><Tire width={.28} radius={.27} car={car} /></group>
      <group ref={frontR} position={[.64, .27, -1]}><Tire width={.28} radius={.27} car={car} /></group>
      <group position={[-.64, .3, 1.05]}><Tire width={.36} radius={.3} car={car} /></group>
      <group position={[.64, .3, 1.05]}><Tire width={.36} radius={.3} car={car} /></group>
    </group>
  );
}

export function F1Car({ input, active, follow, carRef }: {
  input: RefObject<MoveInput>; active: RefObject<boolean>;
  follow: RefObject<((x: number, y: number, heading?: number) => void) | null>;
  carRef: RefObject<CarState>;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  const start = useMemo(() => createCar(), []);
  return (
    <div
      ref={wrapper}
      data-testid="f1-car"
      aria-label="Red F1 race car"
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
        <Car car={carRef.current} input={input} active={active} wrapper={wrapper} follow={follow} />
      </Canvas>
    </div>
  );
}
