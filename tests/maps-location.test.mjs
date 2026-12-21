import test from 'node:test'
import assert from 'node:assert/strict'
import {extractMapsCoordinates,resolveMapsLocation,validateMapsUrl} from '../src/lib/maps-location.ts'
const expected={latitude:17.71,longitude:83.31}
test('extracts coordinates from Google Maps query and pin URLs',()=>{
  assert.deepEqual(extractMapsCoordinates('https://maps.google.com/?q=17.71,83.31'),expected)
  assert.deepEqual(extractMapsCoordinates('https://www.google.com/maps/search/?api=1&query=17.71%2C83.31'),expected)
  assert.deepEqual(extractMapsCoordinates('https://www.google.co.in/maps/place/School/@17.7,83.3,17z/data=!3d17.71!4d83.31'),expected)
  assert.deepEqual(extractMapsCoordinates('https://www.google.com/maps/@17.71,83.31,17z'),expected)
  assert.equal(extractMapsCoordinates('https://www.google.com/maps?q=91,181'),null)
})
test('validates Google origin, HTTPS and excludes directions',()=>{
  for(const url of ['http://maps.google.com/?q=17.71,83.31','https://www.google.com.evil.test/maps?q=17.71,83.31','https://maps.app.goo.gl@evil.test/a','https://goo.gl/anything','https://www.google.com/maps/dir/A/B','https://www.google.com:8080/maps?q=17.71,83.31'])
    assert.throws(()=>validateMapsUrl(url))
})
test('expands short sharing links through safe redirect',async()=>{
  let calls=0
  const mock=async (url,opts)=>{
    calls++;assert.equal(opts.redirect,'manual')
    assert.equal(url,'https://maps.app.goo.gl/example')
    return new Response(null,{status:302,headers:{location:'https://www.google.com/maps/place/School/data=!3d17.71!4d83.31'}})
  }
  assert.deepEqual(await resolveMapsLocation('https://maps.app.goo.gl/example',mock),expected)
  assert.equal(calls,1)
})
test('blocks non-Google redirects and does not invent missing coordinates',async()=>{
  let calls=0
  await assert.rejects(resolveMapsLocation('https://maps.app.goo.gl/example',async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://example.com/private'}})}),/Could not read/)
  assert.equal(calls,1)
  await assert.rejects(resolveMapsLocation('https://www.google.com/maps/place/School'),/Could not read/)
})
