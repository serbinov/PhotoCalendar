import wasm from '../../../node_modules/lcms-wasm/dist/lcms.wasm' with { type: 'bytes' };
import fogra39 from './profiles/Coated_Fogra39L_VIGC_300.icc' with { type: 'bytes' };
import srgb from './profiles/sRGB2014.icc' with { type: 'bytes' };
import type { ColorAssets } from './convert';

/** Bundled with the page chunk, so nothing is requested while exporting. */
export const COLOR_ASSETS: ColorAssets = { wasm, srgb, fogra39 };
