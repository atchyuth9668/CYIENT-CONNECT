// The Supabase environment provides keys; the initial password is in Vault.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const cleanEmail = (v: unknown) => typeof v === 'string' ? v.trim().toLowerCase() : ''
const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const hex = (data: Uint8Array) => Array.from(data,b=>b.toString(16).padStart(2,'0')).join('')
const temporaryPassword = () => 'Aa1!' + hex(crypto.getRandomValues(new Uint8Array(18)))
const passwordDigest = async (password: string) => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(password))))
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async req => {
  if (req.method !== 'POST') return json({ error: 'Method not allowed.' }, 405)
  try {
    const token = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1]
    if (!token) return json({ error: 'Sign in first.' }, 401)
    const url = Deno.env.get('SUPABASE_URL')!
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const caller = createClient(url, anon, { ...opts, global: { headers: { Authorization: 'Bearer ' + token } } })
    const { data: { user }, error: authError } = await caller.auth.getUser(token)
    if (authError || !user) return json({ error: 'Your session has expired. Sign in again.' }, 401)
    const { data: actor, error: actorError } = await caller.from('staff_profiles').select('id,role,user_id,is_active,deleted_at')
      .eq('user_id', user.id).eq('is_active', true).is('deleted_at', null).maybeSingle()
    if (actorError || !actor) return json({ error: 'No active staff profile.' }, 403)
    const body = await req.json()
    const admin = createClient(url, service, opts)
    const defaultPassword = async () => {
      const { data, error } = await admin.rpc('trainer_initial_password')
      if (error || typeof data !== 'string' || !data) throw new Error('Trainer login configuration is unavailable. Contact the administrator.')
      return data
    }

    if (body.action === 'change_password') {
      if (actor.role === 'admin' || user.app_metadata.cyient_must_change_password !== true)
        return json({ error: 'A first-login password change is not required. Sign in again.' }, 400)
      const password = typeof body.password === 'string' ? body.password : ''
      const initialDigest = user.app_metadata.cyient_initial_password_digest
      const reusesTemporary = typeof initialDigest === 'string'
        ? await passwordDigest(password) === initialDigest
        : password.trim().toLowerCase() === (await defaultPassword()).trim().toLowerCase()
      if (password.length < 10 || new TextEncoder().encode(password).length > 72 || !password.trim() || reusesTemporary)
        return json({ error: 'Choose a different password of at least 10 characters (maximum 72 bytes).' }, 400)
      // Password and protected metadata change together via the official Auth API.
      // The database rejects every session created before this timestamp.
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        password, app_metadata: { cyient_must_change_password: false, cyient_initial_password_digest: null, cyient_password_changed_at: new Date().toISOString() }
      })
      if (error) return json({ error: error.message }, 400)
      // Revoke refresh sessions; the database cutoff also blocks old access tokens.
      await admin.auth.admin.signOut(token, 'global')
      return json({ success: true })
    }

    if (actor.role !== 'admin' || user.app_metadata.cyient_must_change_password === true)
      return json({ error: 'Administrator access required.' }, 403)
    const { data: ready, error: readyError } = await caller.rpc('staff_session_ready')
    if (readyError || !ready) return json({ error: 'Sign in again.' }, 403)

    let trainer: Record<string, unknown>, args: Record<string, unknown> = {}
    let rpc: string | null = null
    let target: string | null = null
    const isProvider = body.action === 'create_service_provider' || body.action === 'provision_service_provider'
    if (body.action === 'create_school') {
      const school = body.school
      trainer = body.trainer
      if (!school || !trainer || !text(school.name) || !text(school.code) || !text(school.maps_url))
        return json({ error: 'Enter school and trainer details.' }, 400)
      const { data, error } = await caller.from('schools').select('id').eq('code', text(school.code)).maybeSingle()
      if (error) return json({ error: error.message }, 400)
      if (data) return json({ error: 'This school code is already in use.' }, 409)
      const gpsLimit = school.max_gps_accuracy_meters ?? 100
      if (typeof gpsLimit !== 'number' || !Number.isInteger(gpsLimit) || gpsLimit < 10 || gpsLimit > 500) return json({error: 'GPS accuracy limit must be between 10 and 500 metres.'}, 400)
      rpc = 'create_school_with_trainer'
      // Only the allowed fields reach the SQL function.
      args = { school_data: { name: text(school.name), code: text(school.code), city: text(school.city), address: text(school.address), maps_url: text(school.maps_url), latitude: school.latitude, longitude: school.longitude, geofence_radius_meters: school.geofence_radius_meters, max_gps_accuracy_meters: gpsLimit, is_active: school.is_active === true } }
    } else if (body.action === 'replace_trainer') {
      trainer = body.trainer
      if (!trainer || !uuid.test(body.schoolId) || !uuid.test(body.outgoingId))
        return json({ error: 'Select the school and outgoing trainer.' }, 400)
      rpc = 'replace_school_trainer'
      args = { target_school: body.schoolId, outgoing_trainer: body.outgoingId, incoming_trainer: null, last_day: body.lastDay, joining_day: body.joiningDay, replacement_reason: body.reason, outgoing_left_organization: body.leftOrganization === true }
    } else if (body.action === 'create_service_provider') {
      trainer = body.provider
      if (!trainer || !Array.isArray(body.schoolIds) || body.schoolIds.length > 1000 ||
          !body.schoolIds.every((id: unknown) => typeof id === 'string' && uuid.test(id))) {
        return json({error:'Select valid schools and enter service provider details.'},400)
      }
      const schoolIds = [...new Set<string>(body.schoolIds)]
      if (schoolIds.length) {
        const {data:schools,error} = await caller.from('schools').select('id').in('id',schoolIds).eq('is_active',true).is('deleted_at',null)
        if(error || schools?.length !== schoolIds.length) return json({error:'Select active schools only.'},400)
      }
      rpc = 'save_service_provider'
      args = {provider_id:null,school_ids:schoolIds}
    } else if (body.action === 'provision_staff' || body.action === 'provision_service_provider') {
      if (!uuid.test(body.profileId)) return json({ error: 'Invalid staff profile.' }, 400)
      const { data, error } = await caller.from('staff_profiles').select('id,full_name,email,phone,user_id,role,deleted_at,is_active')
        .eq('id', body.profileId).is('deleted_at', null).maybeSingle()
      if (error || !data || data.role !== (isProvider ? 'service_provider' : 'trainer') || data.user_id || !data.is_active)
        return json({ error: 'Choose an active, unlinked staff profile.' }, 400)
      trainer = data
      target = data.id
    } else return json({ error: 'Unknown operation.' }, 400)

    const email = cleanEmail(trainer.email), name = text(trainer.full_name), phone = text(trainer.phone)
    if (!emailPattern.test(email) || !name || (!target && !/^\+?[0-9 ()-]{7,25}$/.test(phone)))
      return json({ error: 'Enter a valid staff name, email address and mobile number.' }, 400)
    const { data: duplicates, error: duplicateError } = await caller.from('staff_profiles').select('id').ilike('email', email)
    if (duplicateError) return json({ error: duplicateError.message }, 400)
    if (duplicates?.some(p => p.id !== target)) return json({ error: 'This email already belongs to a staff profile. Use the existing trainer or another email.' }, 409)

    const issuedPassword = isProvider ? temporaryPassword() : await defaultPassword()
    const metadata = {...(isProvider ? {cyient_initial_password_digest:await passwordDigest(issuedPassword)} : {}),cyient_must_change_password:true}
    const { data: created, error: createError } = await admin.auth.admin.createUser({
      email, password: issuedPassword, email_confirm: true,
      app_metadata: metadata, user_metadata: { full_name: name }
    })
    if (createError || !created.user) {
      const duplicate = createError?.code === 'email_exists' || createError?.code === 'user_already_exists' || /already.*(register|exist)|registered/i.test(createError?.message || '')
      return json({ error: duplicate ? 'An Authentication account already uses this email. Use a different email or link the existing account to its correct staff profile; its password was not changed.' : createError?.message || 'Unable to create the trainer login.' }, duplicate ? 409 : 400)
    }
    const userId = created.user.id
    const details = { full_name: name, phone, email, user_id: userId }
    // School and profile linkage are one database transaction. Use the verified
    // admin's JWT and existing RLS; never let the caller supply the Auth user ID.
    let result
    if (rpc === 'create_school_with_trainer') result = await caller.rpc(rpc, { ...args, trainer_data: details })
    else if (rpc === 'replace_school_trainer') result = await caller.rpc(rpc, { ...args, new_trainer: details })
    else if (rpc === 'save_service_provider') result = await caller.rpc(rpc,{...args,provider_data:{full_name:name,phone,email,is_active:body.provider.is_active===true},login_user_id:userId})
    else result = await caller.from('staff_profiles').update({ user_id: userId, email }).eq('id', target!).eq('role',isProvider?'service_provider':'trainer').is('user_id', null).eq('is_active', true).is('deleted_at', null).select('id').single()
    if (result.error) {
      // On a definite DB failure, remove only the newly created, still-unlinked
      // identity. Never delete or reset any pre-existing Auth account.
      const { data: linked, error: lookupError } = await caller.from('staff_profiles').select('id').eq('user_id', userId).maybeSingle()
      if (!lookupError && !linked) await admin.auth.admin.deleteUser(userId)
      return json({ error: result.error.message }, 400)
    }
    return json({ success: true, id: target || result.data, ...(isProvider ? {temporaryPassword:issuedPassword} : {}) })
  } catch (e) {
    // Do not log incoming credentials or service keys.
    return json({ error: e instanceof Error ? e.message : 'Unable to complete trainer login operation.' }, 400)
  }
})
