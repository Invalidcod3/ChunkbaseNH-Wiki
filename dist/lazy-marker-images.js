// MapView asks for icons only when it draws visible structure markers.
// Reused high-resolution artwork must retain the original marker footprint.
export function fitMarkerImage(image,size){
  if(!size||!image.naturalWidth||!image.naturalHeight)return;
  const scale=Math.min(size[0]/image.naturalWidth,size[1]/image.naturalHeight);
  image.markerWidth=Math.max(1,Math.round(image.naturalWidth*scale));
  image.markerHeight=Math.max(1,Math.round(image.naturalHeight*scale));
}
export function lazyMarkerImages(assets,onLoad,createImage=()=>new Image()){
  const cache=new Map();
  return {get(key){
    const name=assets[key];if(!name)return undefined;
    if(!cache.has(name)){
      const image=createImage();cache.set(name,image);image.onload=onLoad;
      image.src=new URL(`./assets/${name}.png`,import.meta.url).href;
    }
    return cache.get(name);
  },clear(){for(const image of cache.values())image.onload=null;cache.clear();}};
}
