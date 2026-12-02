// Ein neuer Wissensstand darf keine früheren persönlichen Profile oder Seitenkopien übernehmen.
export const STUDIO_VERSION = "studio-v1";
export const STUDIO_MARKER = "# goch-" + STUDIO_VERSION;
export const studioFassung = text => typeof text === "string" && text.split("\n", 1)[0].trim() === STUDIO_MARKER;
export const studioKey = name => "content:" + STUDIO_VERSION + ":" + name;
