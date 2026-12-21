// Only Google Maps URLs are allowed; no arbitrary remote URLs or redirects.
export type MapCoordinates = { latitude: number; longitude: number }
const fullHosts = new Set(['google.com','www.google.com','maps.google.com','google.co.in','www.google.co.in','maps.google.co.in'])
const shortHosts = new Set(['maps.app.goo.gl','goo.gl'])
const invalid = 'Paste a valid HTTPS Google Maps location link.'
const unresolved = 'Could not read the school location from this link. Open the pin in Google Maps and copy the full address-bar link (or share a dropped pin).'
const num = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)'
const pair = new RegExp('^\\s*('+num+')\\s*,\\s*('+num+')\\s*$')
function coordinates(lat:string, lng:string): MapCoordinates | null {
  const latitude=Number(lat), longitude=Number(lng)
  return Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180
    ? {latitude,longitude}:null
}
export function validateMapsUrl(raw:string): URL {
  let url:URL
  try { url=new URL(raw.trim()) } catch { throw new Error(invalid) }
  if(url.protocol!=='https:'||url.username||url.password||url.port||raw.length>4096)throw new Error(invalid)
  if(shortHosts.has(url.hostname)) {
    if(url.hostname==='goo.gl'&&!url.pathname.startsWith('/maps/'))throw new Error(invalid)
    if(url.pathname==='/'||!url.pathname)throw new Error(invalid)
  } else if(!fullHosts.has(url.hostname)||
    !(url.pathname==='/maps'||url.pathname.startsWith('/maps/')|| (url.hostname.startsWith('maps.google.')&&url.pathname==='/')))throw new Error(invalid)
  if(url.pathname.startsWith('/maps/dir'))throw new Error('Use a school location pin, not a directions link.')
  return url
}
export function extractMapsCoordinates(raw:string):MapCoordinates|null {
  const url=validateMapsUrl(raw)
  if(shortHosts.has(url.hostname))return null
  let path:string
  try{path=decodeURIComponent(url.pathname)}catch{return null}
  // Explicit pin coordinates take priority over the map viewport.
  const pin=path.match(new RegExp('!3d('+num+')!4d('+num+')(?=!|/|$)'))
  if(pin)return coordinates(pin[1],pin[2])
  for(const key of ['query','q','ll']) {
    const value=url.searchParams.get(key)
    const match=value?.match(pair)
    if(match)return coordinates(match[1],match[2])
  }
  const place=path.match(/\/maps\/place\/([^/]+)/)?.[1]?.match(pair)
  if(place)return coordinates(place[1],place[2])
  const viewport=path.match(new RegExp('@('+num+'),('+num+')(?=,|/|$)'))
  return viewport?coordinates(viewport[1],viewport[2]):null
}
export async function resolveMapsLocation(raw:string, fetcher:typeof fetch=fetch):Promise<MapCoordinates>{
  let url=validateMapsUrl(raw)
  const signal=AbortSignal.timeout(8000)
  for(let hop=0;hop<5;hop++){
    const result=extractMapsCoordinates(url.href)
    if(result)return result
    // Full place links without a coordinate are not geocoded or guessed.
    if(!shortHosts.has(url.hostname))break
    let response:Response
    try{response=await fetcher(url.href,{redirect:'manual',cache:'no-store',signal})}
    catch{throw new Error(unresolved)}
    const location=response.headers.get('location')
    await response.body?.cancel()
    if(![301,302,303,307,308].includes(response.status)||!location)break
    try{url=validateMapsUrl(new URL(location,url).href)}catch{throw new Error(unresolved)}
  }
  throw new Error(unresolved)
}
