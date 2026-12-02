// GT5 DimensionHelper.INTERNAL_TO_ABBR, also used by Amidst's worker.
export const dimensionIcons = {overworld:'Ow',nether:'Ne',end:'ED',twilight:'TF',moon:'Mo',mars:'Ma',ceres:'Ce',io:'Io',enceladus:'En',proteus:'Pr',pluto:'Pl',ross128b:'Rb',ross128ba:'Ra',barnarda_c:'BC',barnarda_e:'BE',barnarda_f:'BF',haumea:'Ha',vega_b:'VB',tau_ceti_e:'TE',miranda:'Mi',makemake:'MM',neper:'Np',maahes:'Mh',anubis:'An',horus:'Ho',asteroids:'As',seth:'Se',centauri_bb:'CB',mehen:'MB',kuiper_belt:'KB',europa:'Eu',everglades:'Eg',mercury:'Me',phobos:'Ph',venus:'Ve',deimos:'De',ganymede:'Ga',titan:'Ti',callisto:'Ca',oberon:'Ob',triton:'Tr',deep_dark:'DD'};
export function dimensionIcon(key){
  const file=dimensionIcons[key]?'dimension-'+dimensionIcons[key]:'stone';
  return new URL(`./assets/ui/${file}.png`,import.meta.url).href;
}
