import { useCallback, useEffect, useRef, useState } from "react";
import { MachineDrumLever } from "./MachineDrumLever";
import { WaterPumpControl } from "./WaterPumpControl";
import { PlayerCharacter } from "./PlayerCharacter";
import { PlayerJoystick } from "./PlayerJoystick";
import { CarPedals } from "./CarPedals";
import { TabBar } from "./TabBar";
import { ReferPage } from "./ReferPage";
import { TaskPage } from "./TaskPage";
import { WithdrawPage } from "./WithdrawPage";
import { TelegramProfile } from "./TelegramProfile";
import { PlayerAccount } from "./PlayerAccount";
import type { MoveInput } from "@/game/sim/player";
import type { SpotId } from "@/game/sim/spots";
import { EntryGlow } from "./EntryGlow";
import { F1Car } from "@/components/F1Car";
import { DriveView3D } from "@/components/DriveView3D";
import { createCar } from "@/game/sim/car";
import mapImage from "@/assets/pinewood-map-track-round.webp.asset.json";
import { MAP_ART, WORLD } from "@/game/map-size";
import { MapWidthRuler } from "@/components/MapWidthRuler";
import { MiningAttendant } from './MiningAttendant';
import { WaterKeeper } from './WaterKeeper';
import { createMiningRuntime } from '@/game/sim/mining-runtime';
import { TransformWrapper, TransformComponent, type ReactZoomPanPinchRef } from 'react-zoom-pan-pinch';
import { Button } from '@/components/ui/button';
import { browseMapScale, centerMapOn, followMapPlayer } from '@/game/map-view';
import { loadPlans, plans } from '@/game/plans';
import { lazy, Suspense } from 'react';
const MineScene3D = lazy(() => import('./MineScene3D'));
const MiningCrew = lazy(() => import('./MiningAttendant').then(m => ({ default: m.MiningAttendant })));
import { MachineFan } from './MachineFan';
import { MachineController } from './MachineController';
import { WaterController } from './WaterController';
import { WaterPipes } from './WaterPipes';
const WaterCrew = lazy(() => import('./WaterKeeper').then(m => ({ default: m.WaterKeeper })));

// Map world size in px; the map is shown at one fixed scale, a little larger than the screen.
const WORLD_WIDTH = WORLD.width;
const WORLD_HEIGHT = WORLD.height;

export function GameMap() {
  const viewRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef<ReactZoomPanPinchRef>(null);
  const gesture = useRef(false);
  // The map cannot be zoomed: one fixed scale, a little larger than the screen, so the
  // whole map is reached by dragging it around.
  const [browse, setBrowse] = useState(1);
  const playerInput = useRef<MoveInput>({ x: 0, y: 0 });
  const followRef = useRef<((x: number, y: number, heading?: number) => void) | null>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const runtime = useRef(createMiningRuntime());
  // The current baked track has different boundaries from the old driving mask.
  // Display the selected car on its left straight without enabling that old simulation.
  const carRef = useRef({ ...createCar(), x: 704, y: 735 });
  const [driving, setDriving] = useState(false);
  const [tab, setTab] = useState<"refer" | "home" | "task" | "withdraw">("home");
  // Refer and Task are full-screen pages: the map, the profile plank and the joystick
  // all step aside while one of them is open.
  const fullPage = tab === "refer" || tab === "task" || tab === "withdraw";
  const drivingRef = useRef(false);
  const idleInput = useRef<MoveInput>({ x: 0, y: 0 });
  // Car: joystick only steers; pedals set throttle (-1 gas forward, +1 reverse).
  const pedal = useRef(0);
  const carInput = useRef<MoveInput>({ get x() { return playerInput.current.x; }, get y() { return pedal.current; } } as MoveInput);
  const toggleDriving = () => { drivingRef.current = !drivingRef.current;
    if (!drivingRef.current) { const c = carRef.current; const api = zoomRef.current; if (api) { const v = viewRef.current!; void api.setTransform(v.clientWidth / 2 - c.x, v.clientHeight / 2 - c.y, api.state.scale, 0); } } playerInput.current = { x: 0, y: 0 }; pedal.current = 0; setDriving(drivingRef.current); };
  const [miningOn, setMiningOn] = useState(false);
  const changeMining = useCallback((on: boolean) => { runtime.current.on = on; setMiningOn(on); }, []);
  // A tap on the machine only asks: the miner walks over and the machine changes when he has pushed the handle.
  const requestMining = useCallback(() => { runtime.current.wantMining = !runtime.current.wantMining; }, []);
  // The green road spot the character is standing on; its popup shows only then.
  const [spot, setSpot] = useState<SpotId | null>(null);
  const [waterOn, setWaterOn] = useState(false);
  const changeWater = useCallback((on: boolean) => { runtime.current.waterOn = on; setWaterOn(on); }, []);
  // Same rule as the mining machine: a tap only asks, the keeper walks over and moves the handle.
  const requestWater = useCallback(() => { runtime.current.wantWater = !runtime.current.wantWater; }, []);

  // Bought plans run on the wall clock, so time spent on another tab or page still counts.
  useEffect(() => {
    loadPlans();
    let last = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      plans.tick(now - last, runtime.current.on, runtime.current.waterOn);
      last = now;
    }, 250);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const resize = () => {
      const size = { width: view.clientWidth, height: view.clientHeight };
      const next = browseMapScale(size, WORLD);
      setBrowse(next);
      const api = zoomRef.current;
      // Open on the spot the player is standing on, not on the middle of the map.
      if (api) { const { x, y } = centerMapOn(size, WORLD, next, runtime.current.player); void api.setTransform(x, y, next, 0); }
    };
    followRef.current = (x, y, heading) => {
      const api = zoomRef.current;
      if (heading !== undefined) {
        // Follow camera: no world rotation; the view leads ahead of the car so it is seen from behind.
        if (!api) return;
        const w = view.clientWidth, h = view.clientHeight, sc = api.state.scale, lead = Math.min(w, h) * .28;
        const cx = x + Math.sin(heading) * lead / sc, cy = y - Math.cos(heading) * lead / sc;
        const { positionX, positionY } = api.state;
        const tx = w / 2 - cx * sc, ty = h / 2 - cy * sc;
        void api.setTransform(positionX + (tx - positionX) * .12, positionY + (ty - positionY) * .12, sc, 0);
        return;
      }
      if (!api || gesture.current) return;
      const { positionX, positionY, scale } = api.state;
      const next = followMapPlayer({ x: positionX, y: positionY, scale }, { width: view.clientWidth, height: view.clientHeight }, WORLD, { x, y });
      if (Math.abs(next.x - positionX) > .01 || Math.abs(next.y - positionY) > .01) {
        void api.setTransform(next.x, next.y, scale, 0);
      }
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(view);
    return () => {
      followRef.current = null;
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={viewRef}
      data-testid="game-map"
      className="fixed inset-0 cursor-grab touch-none overflow-hidden bg-background select-none active:cursor-grabbing"
    >
      <div ref={cameraRef} className="absolute inset-0" data-testid="map-camera">
      <TransformWrapper
        ref={zoomRef}
        initialScale={1}
        minScale={browse}
        maxScale={browse}
        centerZoomedOut
        disablePadding
        wheel={{ disabled: true }}
        limitToBounds={!driving}
        panning={{ excluded: ['button'], disabled: driving }}
        pinch={{ disabled: true }}
        doubleClick={{ disabled: true }}
        onPanningStart={() => { gesture.current = true; }}
        onPanningStop={() => { gesture.current = false; }}
      >
      <TransformComponent wrapperClass="map-zoom-viewport" contentClass="map-zoom-content">
      <div
        data-testid="map-world"
        className="relative shrink-0"
        // --map-inv undoes the map's scale for small labels that must stay readable at any screen size.
        style={{ width: WORLD_WIDTH, height: WORLD_HEIGHT, '--map-inv': 1 / browse } as React.CSSProperties}
        onMouseDownCapture={event => {
          if (event.target instanceof Element && event.target.closest('button, [data-map-control]')) event.stopPropagation();
        }}
        onTouchStartCapture={event => {
          if (event.target instanceof Element && event.target.closest('button, [data-map-control]')) event.stopPropagation();
        }}
      >
        <img
          src={mapImage.url}
          alt="Gold mine, water pond and dirt road leading to a winding race track with red and white kerbs"
          draggable={false}
          fetchPriority="high"
          className="pointer-events-none absolute top-0 left-0"
          width={MAP_ART.width}
          height={MAP_ART.height}
        />
        <EntryGlow />
        <F1Car parked input={idleInput} active={drivingRef} follow={followRef} carRef={carRef} />
        <MapWidthRuler width={WORLD_WIDTH} y={WORLD_HEIGHT / 2} />
        <MachineFan on={miningOn} />
        <MachineController on={miningOn} runtime={runtime} />
        <WaterPipes on={waterOn} />
        <WaterController on={waterOn} runtime={runtime} />
        <Suspense fallback={null}><MineScene3D miningOn={miningOn} waterOn={waterOn} onMining={requestMining} onWater={requestWater} /></Suspense>
        <Suspense fallback={null}><MiningCrew runtime={runtime} onMiningChange={changeMining} /></Suspense>
        <PlayerCharacter input={playerInput} follow={followRef} runtime={runtime} onMiningChange={changeMining} onWaterChange={changeWater} onSpotChange={setSpot} disabled={driving || fullPage} />
        <Suspense fallback={null}><WaterCrew runtime={runtime} onWaterChange={changeWater} /></Suspense>
      </div>
      </TransformComponent>
      </TransformWrapper>
      </div>
      {!driving && !fullPage && <PlayerJoystick input={playerInput} />}
      {!driving && !fullPage && <TelegramProfile />}
      {!driving && !fullPage && <PlayerAccount />}
      {!driving && tab === "refer" && <ReferPage />}
      {!driving && tab === "task" && <TaskPage />}
      {!driving && tab === "withdraw" && <WithdrawPage />}
      {!driving && <TabBar onTabChange={setTab} />}
    </div>
  );
}
