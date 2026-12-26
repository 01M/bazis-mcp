// Advances from the pinned SIL OFL Roboto TTFs, 2048 units per em. Layout
// stays identical in the source-only CLI and on machines without system fonts.
// Individual glyphs (no pair kerning) match the explicit SVG text lengths.
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const glyphs = " !\"#$%&'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_`abcdefghijklmnopqrstuvwxyz{|}~ЁАБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯабвгдежзийклмнопрстуфхцчшщъыьэюяё×÷Ø°−–—№±·•■²³…≤≥";
const regular = [
  508,528,656,1261,1151,1500,1274,358,701,713,882,1162,403,566,540,845,
  1151,1151,1151,1151,1151,1151,1151,1151,1151,1151,496,433,1041,1124,1071,968,
  1839,1336,1276,1333,1344,1164,1132,1395,1461,557,1130,1285,1103,1788,1461,1409,
  1292,1409,1262,1216,1222,1328,1304,1817,1284,1230,1227,543,841,543,856,924,
  633,1114,1150,1072,1155,1086,712,1150,1128,498,490,1038,498,1796,1131,1168,
  1150,1164,694,1057,670,1129,992,1539,1016,969,1016,693,500,693,1393,1164,
  1336,1291,1276,1139,1540,1164,1859,1216,1461,1461,1316,1450,1788,1461,1409,1461,
  1292,1333,1222,1288,1581,1284,1498,1402,1927,1984,1554,1771,1285,1381,1831,1304,
  1114,1133,1171,860,1236,1086,1569,1040,1182,1182,1107,1184,1519,1181,1168,1182,
  1150,1072,985,969,1486,1016,1214,1114,1657,1695,1271,1590,1112,1102,1672,1124,
  1086,1093,1170,1409,765,1171,1344,1599,2106,1095,535,691,1237,751,751,1370,
  1041,1071,
];
const heavy = [
  509,554,652,1213,1175,1514,1347,330,716,719,930,1116,504,807,594,760,
  1175,1175,1175,1175,1175,1175,1175,1175,1175,1175,577,539,1044,1175,1057,1019,
  1836,1376,1307,1340,1331,1152,1124,1396,1446,599,1144,1302,1108,1793,1445,1412,
  1320,1412,1312,1261,1269,1350,1338,1792,1300,1268,1243,567,863,567,897,911,
  676,1096,1152,1067,1153,1106,733,1170,1147,542,533,1094,542,1774,1148,1156,
  1152,1155,750,1052,693,1147,1037,1504,1042,1031,1042,675,516,675,1327,1152,
  1376,1283,1307,1141,1526,1152,2047,1265,1433,1433,1323,1446,1793,1446,1412,1448,
  1320,1340,1269,1293,1672,1300,1554,1422,1962,2092,1582,1780,1279,1328,1939,1215,
  1096,1168,1157,859,1292,1106,1757,1053,1160,1160,1152,1162,1555,1159,1156,1160,
  1152,1067,1045,1031,1498,1042,1246,1134,1694,1847,1348,1696,1143,1063,1662,1146,
  1106,1087,1168,1410,798,1136,1291,1560,2076,1100,618,736,1237,763,763,1517,
  1044,1057,
];

export function textWidthMm(text, fontMm, bold = false) {
  const advances = bold ? heavy : regular;
  let units = 0;
  for (const char of String(text ?? '').replace(/[\x00-\x1f\x7f]+/gu, ' ')) {
    units += advances[glyphs.indexOf(char)] ?? 2048;
  }
  return units * fontMm / 2048;
}

export function robotoFile(bold) {
  const weight = bold ? '700Bold' : '400Regular';
  return require.resolve(`@expo-google-fonts/roboto/${weight}/Roboto_${weight}.ttf`);
}

let cachedCss;
export function albumFontCss() {
  if (cachedCss !== undefined) return cachedCss;
  let license;
  try {
    license = require.resolve('@expo-google-fonts/roboto/LICENSE_FONT');
  } catch (error) {
    if (error.code === 'MODULE_NOT_FOUND') return ''; // Source-only HTML uses the SVG fallback family.
    throw error;
  }
  const font = bold => {
    const data = readFileSync(robotoFile(bold)).toString('base64');
    return `@font-face{font-family:Roboto;font-weight:${bold ? 700 : 400};src:url("data:font/ttf;base64,${data}") format("truetype")}`;
  };
  cachedCss = `/* ${readFileSync(license, 'utf8').replaceAll('\r\n', '\n')} */\n${font(false)}\n${font(true)}`;
  return cachedCss;
}
