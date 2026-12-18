import { barre } from "./axis.js";

/**
 * Pont USB : tester la VRAIE barre branchee sur l'ordi, sans la borne.
 * Chrome / Edge seulement (Web Serial), sur localhost.
 *
 * Il fait le travail du launcher de la borne :
 *   carte USB  --texte-->  ce fichier  --barre.messageHandler()-->  Axis  -->  Controller  -->  Pere Noel
 *
 * Protocole (celui du launcher Axis) :
 *   - 115200 bauds, une ligne par message, fin de ligne \r\n
 *   - on envoie "type:ping", la carte repond "type:ready__controller:babyfoot"
 *   - puis elle envoie "type:alternative__key:barre__x:40__r:120"
 *   - le jeu peut lui envoyer "type:command__action:zero"
 *
 * Utilisation : #debug > Barre (Axis) > "Brancher la barre USB", puis choisir la carte dans la liste.
 * Fermer le moniteur serie de l'IDE Arduino avant (un seul programme peut ouvrir le port).
 */

const BAUD_RATE = 115200;
let connected = false;

// "type:alternative__key:barre__x:40" -> { type: "alternative", key: "barre", x: "40" }
function parseLine(line) {
  const data = {};
  for (const field of line.split("__")) {
    const i = field.indexOf(":");
    if (i > 0) data[field.slice(0, i)] = field.slice(i + 1);
  }
  return data;
}

export async function connectUSB() {
  if (connected) return console.log("[USB] deja branchee");
  if (!("serial" in navigator)) {
    alert("Le branchement USB marche seulement dans Chrome ou Edge.");
    return;
  }

  connected = true;
  let port, reader, writer, onSend;
  let opened = false;
  let ownsController = false;
  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: BAUD_RATE });
    opened = true;
    console.log("[USB] port ouvert");

    writer = port.writable.getWriter();
    reader = port.readable.getReader();
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();
    const write = (line) => writer.write(encoder.encode(line + "\r\n"));

    onSend = (event) => {
      const fields = Object.entries(event.data)
        .map(([key, value]) => `${key}:${value}`)
        .join("__");
      write(`type:command__${fields}`).catch((error) => console.warn("[USB]", error.message));
    };
    barre.addEventListener("send", onSend);
    await write("\r\ntype:ping");

    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop();
      for (const line of lines) {
        const alreadyConnected = barre.isConnected;
        handleLine(line.trim());
        ownsController ||= !alreadyConnected && barre.isConnected;
      }
    }
  } finally {
    try {
      if (onSend) barre.removeEventListener("send", onSend);
      reader?.releaseLock();
      writer?.releaseLock();
      if (ownsController) barre.disconnectHandler();
      if (opened) await port.close().catch((error) => console.warn("[USB]", error.message));
    } finally {
      connected = false;
    }
  }
}

function handleLine(line) {
  if (!line) return;
  const { type, ...fields } = parseLine(line);

  // La carte se presente
  if (type === "ready") {
    console.log("[USB] carte :", fields.controller);
    if (fields.controller !== "babyfoot")
      console.warn(`[USB] la carte s'appelle "${fields.controller}", le jeu attend "babyfoot"`);
    if (!barre.isConnected) barre.connectHandler(3); // -> "connected" -> axis.js envoie "zero"
    return;
  }

  // Un message de la barre -> exactement comme le launcher
  if (type === "alternative") {
    if (!barre.isConnected) {
      console.log("[USB] ✅ barre connectee, 1er message :", line);
      barre.connectHandler(3);
    }
    barre.messageHandler(fields); // ex. { key: "barre", x: "40", r: "120" }
  }
}
