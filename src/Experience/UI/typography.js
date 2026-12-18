const PIXEL_FONT = '"Chute de Noel Pixel", system-ui, sans-serif';

export const MENU_BUTTON_SIZE = 44;

export function pixelFont(size) {
  return `400 ${size}px ${PIXEL_FONT}`;
}

export async function loadPixelFont() {
  try {
    await document.fonts.load(pixelFont(24), "HO HO CLASSEMENT SCORE: 0123456789 ÇA PASSE!");
  } catch (error) {
    console.warn("Chute de Noel Pixel indisponible.", error);
  }
}
