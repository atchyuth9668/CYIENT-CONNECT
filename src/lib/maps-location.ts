// Resolve only allowlisted Google Maps HTTPS URLs. Never fetch arbitrary redirects,
// execute remote JavaScript, geocode a name, or substitute the map viewport for a place pin.
export type MapCoordinates = { latitude: number; longitude: number }
type PlaceIdentity = { cid:string; featureId?:string }
const fullHosts = new Set(['google.com','www.google.com','maps.google.com','google.co.in','www.google.co.in','maps.google.co.in'])
const shortHosts = new Set(['maps.app.goo.gl','goo.gl'])
const invalid = 'Paste a valid HTTPS Google Maps location link.'
const unresolved = 'Could not read the school location from this link. Open the exact school pin in Google Maps and share a dropped pin or copy its full address-bar link. No location was changed.'
const redirects = new Set([301,302,303,307,308])
const num = '[+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)'
const pair = new RegExp('^\\s*('+num+')\\s*,\\s*('+num+')\\s*$')
const featurePattern=/^0x[0-9a-f]{1,16}:0x([0-9a-f]{1,16})$/i
const maxEmbedBytes=256*1024
const maxCid=BigInt('18446744073709551615')
function coordinates(lat:string|number, lng:string|number): MapCoordinates | null {
  const latitude=Number(lat), longitude=Number(lng)
  return Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=90&&Math.abs(longitude)<=180
    ? {latitude,longitude}:null
}
function secureUrl(raw:string, maxLength=4096):URL {
  let url:URL
  try { url=new URL(raw.trim()) } catch { throw new Error(invalid) }
  if(url.protocol!=='https:'||url.username||url.password||url.port||raw.length>maxLength)throw new Error(invalid)
  return url
}
export function validateMapsUrl(raw:string): URL {
  const url=secureUrl(raw)
  if(shortHosts.has(url.hostname)) {
    if(url.hostname==='goo.gl'&&!url.pathname.startsWith('/maps/'))throw new Error(invalid)
    if(url.pathname==='/'||!url.pathname)throw new Error(invalid)
  } else if(!fullHosts.has(url.hostname)||
    !(url.pathname==='/maps'||url.pathname.startsWith('/maps/')|| (url.hostname.startsWith('maps.google.')&&url.pathname==='/')))throw new Error(invalid)
  if(url.pathname.startsWith('/maps/dir'))throw new Error('Use a school location pin, not a directions link.')
  return url
}
function canonicalCid(raw:string):string|null {
  if(!/^\d{1,20}$/.test(raw))return null
  try{const n=BigInt(raw);return n>BigInt(0)&&n<=maxCid?n.toString():null}catch{return null}
}
function featureCid(raw:string):string|null {
  const match=raw.match(featurePattern)
  if(!match)return null
  const n=BigInt('0x'+match[1]);return n>BigInt(0)?n.toString():null
}
// Shared place URLs often contain a Google feature ID but omit the latitude and longitude.
// The second hexadecimal ID is the same numeric CID used by Google's public map embed.
function placeIdentity(url:URL):PlaceIdentity|null {
  let source:string
  try{source=decodeURIComponent(url.pathname)+'!'+(url.searchParams.get('data')||'')}catch{return null}
  const features=[...new Set(Array.from(source.matchAll(/!1s(0x[0-9a-f]{1,16}:0x[0-9a-f]{1,16})(?=!|\/|$)/gi),m=>m[1].toLowerCase()))]
  if(features.length>1)return null
  const feature=features[0],fromFeature=feature?featureCid(feature):null
  const ids=[...url.searchParams.getAll('cid'),...url.searchParams.getAll('ludocid')]
  if(ids.some(id=>!canonicalCid(id)))return null
  const all=[...new Set([...ids.map(canonicalCid),...(fromFeature?[fromFeature]:[])])]
  return all.length===1&&all[0]?{cid:all[0],...(feature?{featureId:feature}:{})}:null
}
export function extractMapsCoordinates(raw:string):MapCoordinates|null {
  const url=validateMapsUrl(raw)
  if(shortHosts.has(url.hostname))return null
  let path:string
  try{path=decodeURIComponent(url.pathname)}catch{return null}
  // Explicit pin coordinates take priority over the map viewport.
  const pin=(path+'!'+(url.searchParams.get('data')||'')).match(new RegExp('!3d('+num+')!4d('+num+')(?=!|/|$)'))
  if(pin)return coordinates(pin[1],pin[2])
  for(const key of ['query','q']) {
    const value=url.searchParams.get(key)
    const match=value?.match(pair)
    if(match)return coordinates(match[1],match[2])
  }
  const place=path.match(/\/maps\/place\/([^/]+)/)?.[1]?.match(pair)
  if(place)return coordinates(place[1],place[2])
  // Only treat a plain dropped-position link as a point, never the view around
  // a named place or search. A CID lookup must use the matching pin record.
  if(path.includes('/maps/place/')||path.includes('/maps/search/')||placeIdentity(url)||url.searchParams.has('cid')||url.searchParams.has('ludocid'))return null
  const ll=url.searchParams.get('ll')?.match(pair)
  if(ll&&!url.searchParams.has('q')&&!url.searchParams.has('query'))return coordinates(ll[1],ll[2])
  const viewport=path.match(new RegExp('^/maps/@('+num+'),('+num+')(?=,|/|$)'))
  return viewport?coordinates(viewport[1],viewport[2]):null
}
// Read a bounded public HTML response; no script execution. Google's embed
// initialization includes the selected feature ID, coordinates and decimal CID
// together, separate from unrelated viewport/nearby-place coordinates.
function jsonArrayAt(source:string,start:number):unknown {
  let depth=0,quoted=false,escaped=false
  for(let i=start;i<source.length;i++){
    const c=source[i]
    if(quoted){if(escaped)escaped=false;else if(c==='\\')escaped=true;else if(c==='"')quoted=false;continue}
    if(c==='"'){quoted=true;continue}
    if(c==='['||c==='{')depth++
    if(c===']'||c==='}'){
      depth--
      if(depth===0){try{return JSON.parse(source.slice(start,i+1))}catch{return null}}
      if(depth<0)return null
    }
  }
  return null
}
export function extractEmbeddedPlaceCoordinates(html:string, identity:PlaceIdentity):MapCoordinates|null {
  if(html.length>maxEmbedBytes||canonicalCid(identity.cid)!==identity.cid)return null
  const matches:MapCoordinates[]=[]
  for(const script of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script\s*>/gi)){
    const body=script[1]
    const entry=/\binitEmbed\s*\(\s*(\[)/g
    for(const call of body.matchAll(entry)){
      const root=jsonArrayAt(body,call.index!+call[0].length-1)
      const pending:unknown[]=[root]
      let visited=0
      while(pending.length&&visited++<20000){
        const row=pending.pop()
        if(!Array.isArray(row))continue
        if(typeof row[0]==='string'&&featureCid(row[0])===identity.cid&&
          (!identity.featureId||row[0].toLowerCase()===identity.featureId.toLowerCase())&&
          typeof row[1]==='string'&&Array.isArray(row[2])&&row[2].length===2&&
          typeof row[2][0]==='number'&&typeof row[2][1]==='number'&&row[3]===identity.cid){
          const point=coordinates(row[2][0],row[2][1]);if(point)matches.push(point)
        }
        for(const item of row)if(Array.isArray(item))pending.push(item)
      }
      if(pending.length)return null
    }
  }
  if(!matches.length||matches.some(p=>p.latitude!==matches[0].latitude||p.longitude!==matches[0].longitude))return null
  return matches[0]
}
async function boundedHtml(response:Response):Promise<string|null> {
  const contentType=response.headers.get('content-type')
  const contentLength=response.headers.get('content-length')
  if(!response.ok||!contentType?.toLowerCase().includes('text/html')||Number(contentLength)>maxEmbedBytes||!response.body){
    await response.body?.cancel();return null
  }
  const reader=response.body.getReader(),decoder=new TextDecoder()
  let text='',size=0
  try{
    while(true){
      const {value,done}=await reader.read()
      if(done)return text+decoder.decode()
      size+=value.byteLength
      if(size>maxEmbedBytes){await reader.cancel();return null}
      text+=decoder.decode(value,{stream:true})
    }
  }finally{reader.releaseLock()}
}
function embedRedirect(raw:string, current:URL, cid:string):URL|null {
  try {
    const next=secureUrl(new URL(raw,current).href)
    if(!fullHosts.has(next.hostname))return null
    if(next.pathname==='/maps/embed'&&new RegExp('!4s'+cid+'(?=!|$)').test(next.searchParams.get('pb')||''))return next
    if(next.pathname==='/maps'&&next.searchParams.get('cid')===cid&&next.searchParams.get('output')==='embed')return next
    return null
  }catch{return null}
}
async function resolvePlace(identity:PlaceIdentity,fetcher:typeof fetch,signal:AbortSignal):Promise<MapCoordinates|null>{
  // Public map embed route, using only the verified numeric CID. No user-supplied
  // iframe URL or private Google API key is used. Fail closed if the page changes.
  let url=new URL('https://www.google.com/maps?cid='+identity.cid+'&output=embed&hl=en')
  for(let hop=0;hop<4;hop++){
    const response=await fetcher(url.href,{redirect:'manual',cache:'no-store',signal,headers:{accept:'text/html','accept-language':'en-US,en;q=0.9'}})
    if(redirects.has(response.status)){
      const location=response.headers.get('location')
      await response.body?.cancel()
      const next=location?embedRedirect(location,url,identity.cid):null
      if(!next)return null
      url=next;continue
    }
    const html=await boundedHtml(response)
    return html?extractEmbeddedPlaceCoordinates(html,identity):null
  }
  return null
}
export async function resolveMapsLocation(raw:string, fetcher:typeof fetch=fetch):Promise<MapCoordinates>{
  let url=validateMapsUrl(raw)
  const signal=AbortSignal.timeout(18000)
  try{
    for(let hop=0;hop<5;hop++){
      const result=extractMapsCoordinates(url.href)
      if(result)return result
      if(!shortHosts.has(url.hostname)){
        const identity=placeIdentity(url)
        const point=identity?await resolvePlace(identity,fetcher,signal):null
        if(point)return point
        break
      }
      const response=await fetcher(url.href,{redirect:'manual',cache:'no-store',signal})
      const location=response.headers.get('location')
      await response.body?.cancel()
      if(!redirects.has(response.status)||!location)break
      url=validateMapsUrl(new URL(location,url).href)
    }
  }catch{/* do not save a guessed location on network, parsing, or redirect failures */}
  throw new Error(unresolved)
}
