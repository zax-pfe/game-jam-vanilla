import { AxesHelper, setConsoleFunction } from "three/webgpu";
import Stats from "three/addons/libs/stats.module.js";
import { curve } from "../Rendering/WorldCurve.js";

export default class Debug {
  constructor() {
    this.active = window.location.hash === "#debug";
    this.onHashChange = () => {
      if ((window.location.hash === "#debug") !== this.active) window.location.reload();
    };
    window.addEventListener("hashchange", this.onHashChange);
  }

  async start({ scene, camera, renderer, world }) {
    if (!this.active) return;

    const { chimney, environment } = world;
    const { Inspector } = await import("three/addons/inspector/Inspector.js");
    this.inspector = new Inspector();
    renderer.instance.inspector = this.inspector;
    this.axes = new AxesHelper(3);
    scene.add(this.axes);
    this.stats = new Stats();
    document.body.append(this.stats.dom);

    const walls = this.addFolder("Chimney");
    walls.add(chimney, "speed", 0, 16, 0.1).name("Fall speed");
    walls.add(chimney.parallax, "value").name("Parallax");

    const bend = this.addFolder("World curve");
    bend.add(curve.bend.value, "x", -0.01, 0.01, 0.0001).name("Bend X");
    bend.add(curve.bend.value, "y", -0.01, 0.01, 0.0001).name("Bend Y");
    bend.add(curve.start, "value", 0, 30, 0.1).name("Start distance");

    const view = this.addFolder("Camera");
    view.add(camera.instance, "fov", 10, 120, 1)
      .name("FOV")
      .onChange(() => camera.instance.updateProjectionMatrix());
    const cameraActions = {
      reset: () => camera.controls.reset(),
      logPosition() {
        console.log("Camera", camera.instance.position.toArray(), "Target", camera.controls.target.toArray());
      },
    };
    view.add(cameraActions, "reset").name("Reset view");
    view.add(cameraActions, "logPosition").name("Log position");

    const render = this.addFolder("Renderer");
    render.add(renderer.instance, "toneMappingExposure", 0, 3, 0.01).name("Exposure");
    render.add(renderer.uniforms.pixelSize, "value", 1, 16, 0.1).name("Pixel size");

    const lights = this.addFolder("Environment");
    lights.add(environment.ambient, "intensity", 0, 5, 0.01).name("Ambient");
    lights.add(environment.nearGlow, "intensity", 0, 120, 1).name("Near glow");
    lights.add(environment.deepGlow, "intensity", 0, 120, 1).name("Deep glow");
    lights.add(environment.coolFill, "intensity", 0, 120, 1).name("Cool fill");
    lights.add(scene.fog, "density", 0, 0.15, 0.001).name("Fog density");
  }

  addFolder(name) {
    return this.inspector.createParameters(name).close();
  }

  destroy() {
    window.removeEventListener("hashchange", this.onHashChange);
    this.stats?.dom.remove();
    this.axes?.removeFromParent();
    this.axes?.dispose();
    if (this.inspector) {
      this.inspector.domElement.remove();
      this.inspector.setRenderer(null);
      setConsoleFunction(null);
    }
  }
}
