// Copy the synthetic browser fixture into an isolated production build.
// The fixture never enters dist/ or public/data, so it cannot be published as official data.
import {cpSync, existsSync, rmSync} from 'node:fs';

const [source = 'fixture-data', target = 'dist-fixture'] = process.argv.slice(2);
if (!existsSync(`${source}/manifest.json`)) throw new Error(`Missing synthetic snapshot in ${source}`);
rmSync(`${target}/data`, {recursive: true, force: true});
cpSync(source, `${target}/data`, {recursive: true});
console.log(`Copied synthetic fixture from ${source} to ${target}/data`);
