// Parse a real BAZIS specification XML export (UTF-8 with optional BOM) and
// independently verify panels, cut sizes, bands, veneers, local bores, hardware
// and double-counting against a compiled measured-draft recipe.json.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseSpecificationXml } from './xml-audit.mjs';
import { verifyMeasuredXmlAgainstRecipe } from './measured-xml-verify.mjs';

export function parseMeasuredBazisXml(xmlText) {
  return parseSpecificationXml(xmlText, { measured: true });
}

function runCli(argv) {
  let recipePath = null;
  let xmlPath = null;
  let receiptPath = null;
  let failOnZeroWidthProfiles = false;

  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => {
      if (i + 1 >= argv.length) throw new Error('Missing value for ' + flag);
      return argv[++i];
    };
    if (flag === '--recipe') recipePath = next();
    else if (flag === '--xml') xmlPath = next();
    else if (flag === '--receipt') receiptPath = next();
    else if (flag === '--strict-zero-width') failOnZeroWidthProfiles = true;
    else throw new Error('Unknown argument: ' + flag);
  }
  if (!recipePath || !xmlPath) {
    throw new Error('Usage: node scripts/Verify-MeasuredXml.mjs --recipe <RECIPE_JSON> --xml <BAZIS_XML> [--receipt <RECEIPT_JSON>] [--strict-zero-width]');
  }

  const recipe = JSON.parse(fs.readFileSync(path.resolve(recipePath), 'utf8').replace(/^\uFEFF/, ''));
  const receipt = receiptPath ? JSON.parse(fs.readFileSync(path.resolve(receiptPath), 'utf8').replace(/^\uFEFF/, '')) : null;
  const parsed = parseMeasuredBazisXml(fs.readFileSync(path.resolve(xmlPath), 'utf8'));
  const verdict = verifyMeasuredXmlAgainstRecipe(recipe, parsed, { receipt, failOnZeroWidthProfiles });
  console.log(JSON.stringify(verdict, null, 2));
  if (!verdict.ok) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  runCli(process.argv.slice(2));
}
