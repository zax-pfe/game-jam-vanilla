import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Matrix4,
  MeshStandardMaterial,
  PointLight,
  Quaternion,
  Raycaster,
  SpotLight,
  Vector3,
} from "three/webgpu";
import {
  getTopScores,
  isRankableScore,
  postScore,
  qualifyingPlace,
  SCORE_LIMIT,
} from "../../axis/leaderboard.js";
import { TOP_RANK_SCORE } from "../Game/ranks.js";
import addIntroSnow from "../World/IntroSnow.js";
import OutroLeaderboard from "../World/OutroLeaderboard.js";
import Santa from "../World/Santa.js";
import { powerInOut } from "../Utils/easing.js";
import BaseScene from "./BaseScene.js";

const OUTRO_FADE_END = 0.68;
const OUTRO_ZOOM_START = 0.58;
const OUTRO_ZOOM_END = 2.38;
const TRAVEL_DURATION = 1.8; // trajet entre le Père Noël et le classement, en secondes
const CAMERA_EASE_POWER = 3; // ease in-out de tous les mouvements de caméra (voir powerInOut)
// Sons de l'arrivée : il atterrit au fond de la cheminée quand l'écran s'ouvre,
// puis il parle (end/win si le chrono est fini, end/lose s'il a perdu toutes ses vies),
// et recommence avec une autre réplique tant qu'on reste sur l'écran de fin.
const OUTRO_VOICE_DELAY = 0.7; // secondes après l'atterrissage
const OUTRO_VOICE_REPEAT = 6; // secondes de silence entre deux répliques

export default class OutroScene extends BaseScene {
  constructor(_canvas, camera, hud) {
    super("outro");
    this.hud = hud;
    this.camera = camera;
    this.instance.background = new Color("#101a30");
  }

  async load(items) {
    const environment = items.get("outroEnvironment").scene;
    this.instance.add(environment);
    environment.updateMatrixWorld(true);
    this.setEveningMaterials(environment);
    this.leaderboard = new OutroLeaderboard(environment.getObjectByName("Leaderboard_Surface"));
    this.hud.onScoreTick = (step) => this.onSound?.("uiScore", { rate: 1 + step * 0.012 });
    // Whoosh quand le score arrive, puis à chaque étape qui suit : bilan, invitation, pseudo (plus doux).
    const resultWhoosh = { card: { rate: 0.9 }, line: { rate: 1.3, volume: 0.35 } };
    this.hud.onResultSound = (kind) => this.onSound?.("uiWhoosh", resultWhoosh[kind]);
    this.hud.onLeaderboard = () => this.showLeaderboard();
    this.hud.onReturnToResult = () => this.returnToResult();
    this.hud.onSignScore = (username) => this.signScore(username);
    this.hud.onSkipScore = () => {
      this.scoreEntry.skipped = true;
      this.updateSigningOffer();
    };
    addIntroSnow(this.instance, {
      name: "Outro Window Snow",
      count: 320,
      // Entre la façade (Z = -2.5) et le panorama (Z = -4.2), masqué par les murs.
      bounds: { x: [-6.6, 6.6], y: [0.4, 6.4], z: [-4.05, -2.85] },
    });

    const ambient = new HemisphereLight(0x96acd8, 0x39212c, 0.22);
    const warmFill = new DirectionalLight(0xffcf9c, 0.35);
    warmFill.position.set(-3, 4, 4);
    const windowLight = new DirectionalLight(0x759fff, 0.4);
    windowLight.position.set(-3, 4, -4);
    this.instance.add(ambient, warmFill, windowLight);
    for (const x of [-1.05, 1.05]) {
      const candle = new PointLight(0xffab5c, 1.2, 4, 2);
      candle.position.set(x, 2.55, -1.6);
      this.instance.add(candle);
    }
    const treeGlow = new PointLight(0xffcb82, 0.55, 4, 2);
    treeGlow.position.set(2.4, 1.8, 0.4);
    this.instance.add(treeGlow);

    this.santa = new Santa(this.instance, items.get("santa"), "dazed");
    if (!this.santa.actions.has("dazed"))
      throw new Error("Animation dazed manquante dans le modèle de Santa.");
    this.santa.mixer.timeScale = 0.55;

    const placement = environment.getObjectByName("Santa_Placement_-_Balanced001");
    placement.getWorldPosition(this.santa.root.position);
    placement.getWorldQuaternion(this.santa.root.quaternion);
    placement.getWorldScale(this.santa.root.scale);
    // Dans le clip dazed, +5.5° aligne l'assise et les talons sur le même plan.
    this.santa.root.rotation.x = MathUtils.degToRad(5.5);
    this.santa.update(0);
    this.santa.root.updateMatrixWorld(true);

    // Le personnage est recentré autour du corps : sa base doit rejoindre le sol.
    const { x, z } = this.santa.root.position;
    const ray = new Raycaster(new Vector3(x, 1, z), new Vector3(0, -1, 0));
    const floor =
      ray.intersectObject(environment.getObjectByName("Outro_Room_-_Balanced_Materials"))[0]?.point
        .y ?? 0;
    const bounds = new Box3().setFromObject(this.santa.rig, true);
    this.santa.root.position.y += floor - bounds.min.y;

    this.floor = floor;
    this.frameSanta(this.camera.instance.aspect);

    // Une lumière douce et resserrée sur Santa, sans éclairer toute la pièce.
    const santaKey = new SpotLight(0xffe5cd, 72, 9, 0.34, 0.7, 2);
    santaKey.name = "Santa key light";
    santaKey.position.set(x - 1.1, 3.1, z + 4);
    santaKey.target.position.set(x, floor + 0.85, z);
    this.instance.add(santaKey, santaKey.target);
  }

  setEveningMaterials(environment) {
    const replacements = new Map();
    environment.traverse((child) => {
      if (!child.isMesh) return;
      // Ces deux tissus sont exportés sans éclairage : les faire réagir aux lumières du soir.
      const material = child.material;
      if (material.isMeshBasicMaterial) {
        if (!replacements.has(material)) {
          replacements.set(
            material,
            new MeshStandardMaterial({
              name: material.name,
              map: material.map,
              color: material.color,
              side: material.side,
              roughness: 1,
              metalness: 0,
            }),
          );
        }
        child.material = replacements.get(material);
      } else if (material.name.includes("Outside Night City")) {
        material.emissive.set(0x667fb5);
        material.emissiveIntensity = 0.4;
      }
    });
    for (const material of replacements.keys()) material.dispose();
  }

  frameSanta(aspect) {
    this.cameraAspect = aspect;
    const { x, z } = this.santa.root.position;
    this.cameraPosition = [x + 1.25, 1.55, z + 5.3];
    this.cameraTarget = [x + 1.1, this.floor + 0.89, z + 0.1];
    this.cameraFov = 33;
    this.resultView = this.getSantaView();
    this.openingView = {
      position: this.resultView.position.clone().lerp(this.resultView.target, -0.23),
      target: this.resultView.target,
      fov: this.resultView.fov + 5.5,
    };
  }

  update(delta, realDelta = delta) {
    if (this.cameraAspect !== this.camera.instance.aspect) {
      this.frameSanta(this.camera.instance.aspect);
      if (this.travel) {
        this.travel.to =
          this.phase === "toLeaderboard"
            ? this.leaderboard.getView(this.cameraAspect)
            : this.resultView;
      } else if (this.phase !== "entering" || !this.entranceZoom) {
        this.applyView(
          this.phase === "leaderboard"
            ? this.leaderboard.getView(this.cameraAspect)
            : this.resultView,
        );
      }
    }
    this.santa?.update(delta);
    if (this.phase === "entering") {
      this.updateEntrance(realDelta);
    } else if (this.travel) {
      this.updateTravel(realDelta);
    } else if (this.phase === "result") {
      this.hud?.updateResult(realDelta);
    } else if (this.phase === "leaderboard") {
      this.leaderboard.updateReveal(realDelta);
    }
  }

  getSantaView() {
    return {
      position: new Vector3(...this.cameraPosition),
      target: new Vector3(...this.cameraTarget),
      fov: this.cameraFov,
    };
  }

  captureView() {
    return {
      position: this.camera.instance.position.clone(),
      target: this.camera.target.clone(),
      fov: this.camera.instance.fov,
    };
  }

  applyView({ position, target, fov }) {
    this.camera.setPosition(position.toArray(), target.toArray());
    this.camera.instance.fov = fov;
    this.camera.instance.updateProjectionMatrix();
  }

  getViewRotation({ position, target }) {
    const aim = new Matrix4().lookAt(position, target, this.camera.instance.up);
    return new Quaternion().setFromRotationMatrix(aim);
  }

  blendViews(from, to, progress, lift = 0) {
    const camera = this.camera.instance;
    camera.position.lerpVectors(from.position, to.position, progress);
    camera.position.y += lift;
    this.camera.target.lerpVectors(from.target, to.target, progress);
    // La rotation suit la même courbe que le déplacement : viser une cible mobile la faisait partir en retard.
    camera.quaternion.slerpQuaternions(
      this.getViewRotation(from),
      this.getViewRotation(to),
      progress,
    );
    camera.fov = MathUtils.lerp(from.fov, to.fov, progress);
    camera.updateProjectionMatrix();
  }

  updateEntrance(delta) {
    this.entranceElapsed += delta;
    this.onFade?.(1 - MathUtils.smoothstep(this.entranceElapsed, 0.04, OUTRO_FADE_END));
    if (this.entranceZoom && this.hud.reducedMotion.matches) {
      this.entranceZoom = false;
      this.applyView(this.resultView);
    }
    if (this.entranceZoom) {
      const progress = powerInOut(
        (this.entranceElapsed - OUTRO_ZOOM_START) / (OUTRO_ZOOM_END - OUTRO_ZOOM_START),
        CAMERA_EASE_POWER,
      );
      this.blendViews(this.openingView, this.resultView, progress);
    }
    const end = this.entranceZoom ? OUTRO_ZOOM_END : OUTRO_FADE_END;
    if (this.entranceElapsed >= end) {
      this.applyView(this.resultView);
      this.restoreControls();
      this.phase = "result";
      this.hud.showResult(this.result, { signing: this.signingOffer });
    }
  }

  refreshLeaderboard() {
    const entry = this.scoreEntry;
    if (entry.loading) return;
    entry.loading = true;
    if (!entry.scores) this.leaderboard.paint([], { message: "Chargement…" });
    getTopScores()
      .then((scores) => {
        if (this.scoreEntry !== entry) return;
        // Aperçu du debug : le faux score n'est ajouté qu'à l'affichage.
        if (entry.previewScore) {
          scores = [...scores, entry.previewScore].sort((a, b) => b.value - a.value).slice(0, SCORE_LIMIT);
        }
        entry.scores = scores;
        this.leaderboard.paint(scores, { submissionId: entry.submissionId });
        if (entry.eligible && !entry.saved && !entry.expired) {
          entry.place = qualifyingPlace(scores, this.result.score);
          entry.message = "";
          this.updateSigningOffer();
        }
      })
      .catch((error) => {
        if (this.scoreEntry !== entry) return;
        if (!entry.scores) this.leaderboard.paint([], { message: "Classement indisponible." });
        if (entry.eligible && !entry.saved) {
          entry.place = null;
          entry.message = "Classement indisponible.";
          this.updateSigningOffer();
        }
        console.error(error);
      })
      .finally(() => {
        entry.loading = false;
      });
  }

  get signingOffer() {
    const { message, place, saved, skipped } = this.scoreEntry;
    return { message, place, canSign: Boolean(place && !saved && !skipped) };
  }

  updateSigningOffer() {
    if (this.phase === "result") this.hud.setSigning(this.signingOffer);
  }

  async signScore(username) {
    const entry = this.scoreEntry;
    if (!entry?.place || entry.saved || entry.skipped || this.phase !== "result") return;
    if (entry.preview) {
      entry.submissionId = "preview";
      entry.previewScore = { username, value: this.result.score, entryId: entry.submissionId };
      entry.saved = true;
      entry.message = "Aperçu · score non envoyé.";
      this.updateSigningOffer();
      return;
    }
    const value = this.result.score;
    const scores = await getTopScores();
    if (this.scoreEntry !== entry) return;
    const alreadySaved =
      entry.submissionId && scores.some((score) => score.entryId === entry.submissionId);
    if (!alreadySaved && !qualifyingPlace(scores, value)) {
      entry.place = null;
      entry.expired = true;
      entry.message = `Ton score est sorti du top ${SCORE_LIMIT}.`;
      this.updateSigningOffer();
      return;
    }

    if (!alreadySaved) {
      entry.submissionId ??= crypto.getRandomValues(new Uint32Array(4)).join("-");
      await postScore({ username, value, entryId: entry.submissionId });
    }
    if (this.scoreEntry !== entry) return;
    entry.saved = true;
    entry.message = "Score enregistré.";
    this.updateSigningOffer();
  }

  showLeaderboard() {
    if (this.phase !== "result") return;
    this.resultView = this.captureView();
    this.leaderboard.prepareReveal();
    this.refreshLeaderboard();
    this.instance.userData.sharpLeaderboard = true;
    this.hud.dismissResult();
    this.startTravel(this.leaderboard.getView(this.camera.instance.aspect), "toLeaderboard", 0.46);
  }

  returnToResult() {
    if (this.phase !== "leaderboard") return;
    this.leaderboard.finishReveal();
    this.hud.hide();
    this.instance.userData.sharpLeaderboard = false;
    this.startTravel(this.resultView, "toResult");
  }

  startTravel(to, phase, delay = 0) {
    this.phase = phase;
    this.pauseControls();
    this.travel = {
      from: this.captureView(),
      to,
      elapsed: -delay,
      duration: TRAVEL_DURATION,
      hudHidden: false,
    };
    if (this.hud.reducedMotion.matches) this.updateTravel(delay + TRAVEL_DURATION);
  }

  updateTravel(delta) {
    const travel = this.travel;
    travel.elapsed += delta;
    if (travel.elapsed < 0) return;
    if (!travel.hudHidden) {
      this.hud.hide();
      travel.hudHidden = true;
    }
    const progress = Math.min(travel.elapsed / travel.duration, 1);
    const eased = powerInOut(progress, CAMERA_EASE_POWER);
    this.blendViews(travel.from, travel.to, eased, Math.sin(eased * Math.PI) * 0.2);
    if (progress === 1) {
      this.applyView(travel.to);
      this.restoreControls();
      this.travel = null;
      if (this.phase === "toLeaderboard") {
        this.phase = "leaderboard";
        this.hud.showLeaderboard();
      } else {
        this.phase = "result";
        this.hud.showResult(this.result, { instant: true, signing: this.signingOffer });
      }
    }
  }

  pauseControls() {
    if (!this.camera.controls) return;
    this.controlsEnabled = this.camera.controls.enabled;
    this.camera.controls.enabled = false;
  }

  restoreControls() {
    if (this.controlsEnabled !== undefined && this.camera.controls) {
      this.camera.controls.enabled = this.controlsEnabled;
    }
    this.controlsEnabled = undefined;
  }

  setDebug(debug) {
    this.santa.setDebug(this.addDebugFolder(debug, "Santa"));
    const createResult = () => ({
      score: preview.score,
      elapsed: 54,
      bestCombo: 3,
      passed: 8,
      passages: 11,
      cheated: true,
    });
    const preview = {
      score: TOP_RANK_SCORE,
      place: 1,
      replay: () => this.showResult(createResult()),
      enterName: () => this.previewNameEntry(createResult(), preview.place),
    };
    const folder = this.addDebugFolder(debug, "Result preview");
    folder.add(preview, "score", 0, TOP_RANK_SCORE + 5_000, 50).name("Score");
    folder.add(preview, "replay").name("Replay score reveal");
    folder.add(preview, "place", 1, SCORE_LIMIT, 1).name("High score place");
    folder.add(preview, "enterName").name("Show high score name entry");
  }

  /** Ouvre tout de suite l'invitation à signer, sans vérifier ni envoyer de score à Axis. */
  previewNameEntry(result, place) {
    this.result = result;
    this.scoreEntry = { preview: true, message: "", place };
    this.instance.userData.sharpLeaderboard = false;
    this.travel = null;
    this.restoreControls();
    this.frameSanta(this.camera.instance.aspect);
    this.applyView(this.resultView);
    this.onFade?.(0);
    this.hud.hide();
    this.phase = "result";
    this.hud.showResult(result, { instant: true, signing: this.signingOffer });
  }

  showResult(result) {
    this.result = result;
    const eligible = isRankableScore(result?.score) && !result.cheated;
    let message = "";
    if (eligible) message = "Vérification du classement…";
    else if (result?.cheated) message = "Partie de test · hors classement.";
    this.scoreEntry = { eligible, message };
    this.instance.userData.sharpLeaderboard = false;
    this.refreshLeaderboard();
    this.travel = null;
    this.restoreControls();
    this.frameSanta(this.camera.instance.aspect);
    this.entranceZoom = !this.hud.reducedMotion.matches;
    if (this.entranceZoom) this.pauseControls();
    this.applyView(this.entranceZoom ? this.openingView : this.resultView);
    this.hud.hide();
    this.phase = "entering";
    this.entranceElapsed = 0;
    this.onFade?.(1);
    this.playArrivalSounds(result);
  }

  playArrivalSounds(result) {
    clearTimeout(this.voiceTimer);
    const won = result?.reason === "time";
    this.onSound?.(won ? "landing" : "loseSfx");
    this.voiceTimer = setTimeout(
      () => this.onSound?.(won ? "win" : "lose", { repeat: OUTRO_VOICE_REPEAT }),
      OUTRO_VOICE_DELAY * 1000,
    );
  }

  leave(debug) {
    clearTimeout(this.voiceTimer); // les répliques s'arrêtent : la scène suivante coupe la boucle (stopLoop)
    this.travel = null;
    this.phase = null;
    this.restoreControls();
    this.instance.userData.sharpLeaderboard = false;
    this.onFade?.(0);
    this.scoreEntry = null;
    this.hud?.hide();
    super.leave(debug);
  }

  destroy(debug) {
    this.leave(debug);
    this.hud.onScoreTick = null;
    this.hud.onResultSound = null;
    this.hud.onLeaderboard = null;
    this.hud.onReturnToResult = null;
    this.hud.onSkipScore = null;
    this.hud.onSignScore = null;
    this.santa?.destroy();
    super.destroy(debug);
  }
}
