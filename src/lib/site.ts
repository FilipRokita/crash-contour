export const AUTHOR_NAME = "Filip Rokita";
export const AUTHOR_URL = "https://www.filiprokita.com";
/** Credit for the default basemap style. A custom NEXT_PUBLIC_MAP_STYLE keeps the map's own control. */
export const ATTRIBUTION =
  "© OpenFreeMap © OpenMapTiles Data from OpenStreetMap";
/** A custom basemap style brings its own attribution, so the fixed text is not used. */
export const CUSTOM_MAP_STYLE = Boolean(process.env.NEXT_PUBLIC_MAP_STYLE);
