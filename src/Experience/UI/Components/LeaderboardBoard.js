import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { UI_COLORS } from "../colors.js";

const WIDTH = 1536;
const HEIGHT = 804;
const scoreFormat = new Intl.NumberFormat("fr-FR");

// Un seul dessin pour le tableau du menu et la peinture de la scène finale.
export default class LeaderboardBoard {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.canvas.className = "leaderboard-board";
    this.context = this.canvas.getContext("2d");
  }

  paint(scores, { message, submissionId } = {}) {
    const ctx = this.context;
    const left = 78;
    const right = WIDTH - left;
    const background = ctx.createLinearGradient(0, 0, WIDTH, HEIGHT);
    background.addColorStop(0, UI_COLORS.pine);
    background.addColorStop(1, UI_COLORS.forest);
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = UI_COLORS.cream;
    ctx.textAlign = "left";
    ctx.font = '700 84px "Pixelify Sans", system-ui';
    ctx.fillText("CLASSEMENT", left, 120);
    ctx.fillStyle = UI_COLORS.brass;
    ctx.font = "700 34px system-ui";
    ctx.textAlign = "right";
    ctx.fillText(`TOP ${SCORE_LIMIT}`, right, 115);

    ctx.fillRect(left, 151, right - left, 2);
    ctx.fillStyle = UI_COLORS.paper;
    ctx.font = "700 27px system-ui";
    ctx.textAlign = "left";
    ctx.fillText("PLACE", left + 12, 193);
    ctx.fillText("PSEUDO", left + 210, 193);
    ctx.textAlign = "right";
    ctx.fillText("SCORE (PTS)", right - 12, 193);

    for (const [index, { username, value, entryId }] of scores.entries()) {
      const top = 207 + index * 55;
      if (submissionId && entryId === submissionId) {
        ctx.fillStyle = UI_COLORS.cranberry;
        ctx.fillRect(left, top, right - left, 54);
        ctx.fillStyle = UI_COLORS.brass;
        ctx.fillRect(left, top, 4, 54);
      }
      ctx.fillStyle = `${UI_COLORS.brass}45`;
      ctx.fillRect(left, top, right - left, 1);
      ctx.fillStyle = UI_COLORS.brass;
      ctx.textAlign = "left";
      ctx.font = "700 36px system-ui";
      ctx.fillText(String(index + 1).padStart(2, "0"), left + 12, top + 39);
      ctx.fillStyle = UI_COLORS.cream;
      ctx.font = "600 38px system-ui";
      ctx.fillText(username, left + 210, top + 40, 830);
      ctx.textAlign = "right";
      ctx.font = "700 41px system-ui";
      ctx.fillText(scoreFormat.format(value), right - 12, top + 41);
    }

    if (!scores.length) {
      ctx.textAlign = "center";
      ctx.fillStyle = UI_COLORS.paper;
      ctx.font = "600 39px system-ui";
      ctx.fillText(message ?? "Aucun score enregistré.", WIDTH / 2, 460);
    }
  }

}
