// Supabase provides keys. New accounts receive unique expiring credentials; Vault is used only for legacy first-login accounts.
import { createClient } from 'npm:@supabase/supabase-js@2.120.1'

const json = (body: Record<string, unknown>, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const cleanEmail = (v: unknown) => typeof v === 'string' ? v.trim().toLowerCase() : ''
const text = (v: unknown) => typeof v === 'string' ? v.trim() : ''
const opts = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
const hex = (data: Uint8Array) => Array.from(data,b=>b.toString(16).padStart(2,'0')).join('')
const temporaryPassword = () => 'Aa1!' + hex(crypto.getRandomValues(new Uint8Array(18)))
const expiresAt = () => new Date(Date.now()+72*60*60*1000).toISOString()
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
      const {data:initialReady,error:initialError}=await caller.rpc('staff_initial_session_ready')
      if(initialError||!initialReady)return json({error:'Sign in again with your temporary password and complete verification.'},403)
      const password = typeof body.password === 'string' ? body.password : ''
      const expiry = user.app_metadata.cyient_initial_password_expires_at
      if(typeof expiry==='string' && (!Number.isFinite(Date.parse(expiry)) || Date.parse(expiry)<=Date.now()))
        return json({error:'Your temporary password has expired. Ask the administrator to reset your login.'},403)
      const initialDigest = user.app_metadata.cyient_initial_password_digest
      const reusesTemporary = typeof initialDigest === 'string'
        ? await passwordDigest(password) === initialDigest
        : password.trim().toLowerCase() === (await defaultPassword()).trim().toLowerCase()
      if (password.length < 10 || new TextEncoder().encode(password).length > 72 || !password.trim() || reusesTemporary)
        return json({ error: 'Choose a different password of at least 10 characters (maximum 72 bytes).' }, 400)
      // Password and protected metadata change together via the official Auth API.
      // The database rejects every session created before this timestamp.
      const { error } = await admin.auth.admin.updateUserById(user.id, {
        password, app_metadata: { cyient_must_change_password: false, cyient_initial_password_digest: null, cyient_initial_password_expires_at:null, cyient_password_changed_at: new Date().toISOString() }
      })
      if (error) return json({ error: error.message }, 400)
      // Revoke refresh sessions; the database cutoff also blocks old access tokens.
      await admin.auth.admin.signOut(token, 'global')
      return json({ success: true })
    }

    if(body.action==='change_current_password'){
      const {data:ready,error}=await caller.rpc('staff_session_ready')
      if(error||!ready||!user.email)return json({error:'Sign in and complete verification first.'},403)
      const current=typeof body.currentPassword==='string'?body.currentPassword:''
      const password=typeof body.password==='string'?body.password:''
      if(!current||current===password||password.length<10||new TextEncoder().encode(password).length>72||!password.trim())return json({error:'Choose a different password of at least 10 characters.'},400)
      const verifier=createClient(url,anon,opts)
      const {data:verified,error:verifyError}=await verifier.auth.signInWithPassword({email:user.email,password:current})
      if(verifyError||verified.user?.id!==user.id)return json({error:'Current password is incorrect.'},400)
      const {error:changeError}=await admin.auth.admin.updateUserById(user.id,{password,app_metadata:{cyient_password_changed_at:new Date().toISOString()}})
      if(changeError)return json({error:'Password could not be changed.'},400)
      await admin.auth.admin.signOut(token,'global')
      return json({success:true})
    }

    if (actor.role !== 'admin' || user.app_metadata.cyient_must_change_password === true)
      return json({ error: 'Administrator access required.' }, 403)
    const { data: ready, error: readyError } = await caller.rpc('staff_session_ready')
    if (readyError || !ready) return json({ error: 'Sign in again.' }, 403)

    if(body.action==='reset_staff_login'){
      if(typeof body.profileId!=='string'||!uuid.test(body.profileId))return json({error:'Invalid staff profile.'},400)
      const {data:target,error}=await caller.from('staff_profiles').select('user_id,role,email').eq('id',body.profileId).eq('is_active',true).is('deleted_at',null).maybeSingle()
      if(error||!target?.user_id||!['trainer','service_provider','school_coordinator','regional_manager'].includes(target.role))return json({error:'Select an active linked staff account.'},400)
      const password=temporaryPassword(),expiry=expiresAt()
      const {error:resetError}=await admin.auth.admin.updateUserById(target.user_id,{password,app_metadata:{cyient_must_change_password:true,cyient_initial_password_digest:await passwordDigest(password),cyient_initial_password_expires_at:expiry,cyient_password_changed_at:new Date().toISOString()}})
      if(resetError)return json({error:'Unable to reset login.'},400)
      return json({success:true,id:body.profileId,temporaryPassword:password,expiresAt:expiry})
    }

    if (body.action === 'update_trainer') {
      const input = body.trainer
      if (typeof body.profileId !== 'string' || !uuid.test(body.profileId) || !input ||
          typeof input.is_active !== 'boolean' ||
          (input.school_id !== null && (typeof input.school_id !== 'string' || !uuid.test(input.school_id))))
        return json({error:'Enter valid trainer details.'},400)
      const name = text(input.full_name), email = cleanEmail(input.email), phone = text(input.phone)
      if (!name || name.length>150 || (email && (!emailPattern.test(email) || email.length>254)) ||
          (phone && (!/^\+?[0-9 ()-]{7,25}$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/[^0-9]/g,'')))))
        return json({error:'Enter a valid trainer name, email and mobile number.'},400)

      // Resolve the linked Auth identity only from the verified staff record.
      const profileQuery = () => caller.from('staff_profiles').select('id,user_id,role,email,full_name,updated_at')
        .eq('id',body.profileId).eq('role','trainer').is('deleted_at',null).maybeSingle()
      const {data:profile,error:profileError} = await profileQuery()
      if (profileError || !profile) return json({error:'Trainer profile not found.'},404)
      if (profile.user_id && !email) return json({error:'A linked trainer must have a valid login email.'},400)
      if (input.school_id) {
        const {data:school,error} = await caller.from('schools').select('id').eq('id',input.school_id).is('deleted_at',null).maybeSingle()
        if(error || !school) return json({error:'Select a school that has not been deleted.'},400)
      }
      if (email) {
        const {data:duplicates,error} = await caller.from('staff_profiles').select('id,email').ilike('email',email)
        if(error) return json({error:'Could not check the login email. Please retry.'},400)
        if(duplicates?.some(p=>p.id!==profile.id && cleanEmail(p.email)===email))
          return json({error:'This email already belongs to another staff profile.'},409)
      }

      let previousEmail: string | null = null
      let authEmailChanged = false
      if (profile.user_id) {
        const {data,error} = await admin.auth.admin.getUserById(profile.user_id)
        if(error || !data.user || !data.user.email)
          return json({error:'The linked login could not be found. Contact the administrator.'},400)
        previousEmail=cleanEmail(data.user.email)
        if(previousEmail!==email){
          // Official Auth admin API updates the identity email as well as auth.users.
          // Do not provide a password or app_metadata: preserve both the password
          // and any mandatory first-login password-change state.
          const {data:updated,error:updateError}=await admin.auth.admin.updateUserById(profile.user_id,{email,email_confirm:true})
          if(updateError || cleanEmail(updated?.user?.email)!==email){
            const duplicate=updateError?.code==='email_exists'||updateError?.code==='user_already_exists'||/already.*(register|exist)|registered/i.test(updateError?.message||'')
            return json({error:duplicate?'This login email is already used by another account. No trainer details were changed.':updateError?.message||'Could not update the login email. Retry saving the trainer.'},duplicate?409:400)
          }
          authEmailChanged=true
        }
      }

      const fields={full_name:name,email:email||null,phone:phone||null,school_id:input.school_id,is_active:input.is_active}
      let write=caller.from('staff_profiles').update(fields).eq('id',profile.id).eq('role','trainer')
        .eq('updated_at',profile.updated_at).is('deleted_at',null)
      write=profile.user_id?write.eq('user_id',profile.user_id):write.is('user_id',null)
      const {data:saved,error:saveError}=await write.select('id').maybeSingle()
      if(saveError || !saved){
        if(authEmailChanged && profile.user_id && previousEmail){
          // Compensate a definite profile failure only when the row is unchanged
          // and still disagrees with the desired Auth email. Never undo a
          // concurrent edit or a successful repair of an existing mismatch.
          const {data:current,error:readError}=await profileQuery()
          if(!readError && current && current.user_id===profile.user_id &&
             current.updated_at===profile.updated_at && cleanEmail(current.email)!==email){
            const {data:identity,error:identityError}=await admin.auth.admin.getUserById(profile.user_id)
            if(!identityError && cleanEmail(identity?.user?.email)===email){
              const {error:rollbackError}=await admin.auth.admin.updateUserById(profile.user_id,{email:previousEmail,email_confirm:true})
              if(rollbackError)return json({error:'Login email updated but trainer details could not be saved. Reload the trainer and save the intended email again.'},409)
            }
          }
          return json({error:'Trainer details could not be saved. Reload the trainer and save the intended email again to synchronize the login.'},409)
        }
        return json({error:saveError?.message||'Trainer details changed while editing. Reload and try again.'},409)
      }
      return json({success:true,id:saved.id})
    }

    let trainer: Record<string, unknown>, args: Record<string, unknown> = {}
    let rpc: string | null = null
    let target: string | null = null
    const isOversight=body.action==='create_oversight'
    const isProvider = body.action === 'create_service_provider' || body.action === 'provision_service_provider'
    if(isOversight){
      const a=body.oversight
      if(!a||!['school_coordinator','regional_manager'].includes(a.role)||!Array.isArray(a.schools)||a.schools.length<1||a.schools.length>200||a.schools.some((s:unknown)=>typeof s!=='string'||!uuid.test(s))||new Set(a.schools).size!==a.schools.length||(a.role==='school_coordinator'&&a.schools.length!==1)||typeof a.active!=='boolean'||text(a.name).length>150)return json({error:'Select valid school assignments.'},400)
      trainer={full_name:a.name,email:a.email,phone:''}
      rpc='save_oversight';args={target:null,role_name:a.role,school_ids:a.schools,active:a.active,new_name:text(a.name),new_email:cleanEmail(a.email)}
    } else if (body.action === 'create_school') {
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
      args = { school_data: { name: text(school.name), code: text(school.code), city: text(school.city), region: text(school.region), address: text(school.address), maps_url: text(school.maps_url), latitude: school.latitude, longitude: school.longitude, geofence_radius_meters: school.geofence_radius_meters, max_gps_accuracy_meters: gpsLimit, is_active: school.is_active === true } }
    } else if (body.action === 'replace_trainer') {
      trainer = body.trainer
      if (!trainer || !uuid.test(body.schoolId) || !uuid.test(body.outgoingId))
        return json({ error: 'Select the school and outgoing trainer.' }, 400)
      rpc = 'replace_school_trainer'
      args = { target_school: body.schoolId, outgoing_trainer: body.outgoingId, incoming_trainer: null, last_day: body.lastDay, joining_day: body.joiningDay, replacement_reason: body.reason, outgoing_left_organization: body.leftOrganization === true }
    } else if (body.action === 'create_service_provider') {
      trainer = body.provider
      if (!trainer) return json({error:'Enter service provider details.'},400)
      // Access is role-based for every active school, including future schools.
      rpc = 'save_service_provider'
      args = {provider_id:null,school_ids:[]}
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
    if (!emailPattern.test(email) || !name || (!target && !isOversight && !/^\+?[0-9 ()-]{7,25}$/.test(phone)))
      return json({ error: 'Enter a valid staff name, email address and mobile number.' }, 400)
    const { data: duplicates, error: duplicateError } = await caller.from('staff_profiles').select('id').ilike('email', email)
    if (duplicateError) return json({ error: duplicateError.message }, 400)
    if (duplicates?.some(p => p.id !== target)) return json({ error: 'This email already belongs to a staff profile. Use the existing trainer or another email.' }, 409)

    const issuedPassword = temporaryPassword(), expiry=expiresAt()
    const metadata = {cyient_initial_password_digest:await passwordDigest(issuedPassword),cyient_initial_password_expires_at:expiry,cyient_must_change_password:true}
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
    else if(rpc==='save_oversight')result=await caller.rpc(rpc,{...args,new_user:userId})
    else if (rpc === 'save_service_provider') result = await caller.rpc(rpc,{...args,provider_data:{full_name:name,phone,email,is_active:body.provider.is_active===true},login_user_id:userId})
    else result = await caller.from('staff_profiles').update({ user_id: userId, email }).eq('id', target!).eq('role',isProvider?'service_provider':'trainer').is('user_id', null).eq('is_active', true).is('deleted_at', null).select('id').single()
    if (result.error) {
      // On a definite DB failure, remove only the newly created, still-unlinked
      // identity. Never delete or reset any pre-existing Auth account.
      const { data: linked, error: lookupError } = await caller.from('staff_profiles').select('id').eq('user_id', userId).maybeSingle()
      if (!lookupError && !linked) await admin.auth.admin.deleteUser(userId)
      return json({ error: result.error.message }, 400)
    }
    return json({ success: true, id: target || result.data, temporaryPassword:issuedPassword,expiresAt:expiry })
  } catch (e) {
    // Do not log incoming credentials or service keys.
    return json({ error: e instanceof Error ? e.message : 'Unable to complete trainer login operation.' }, 400)
  }
})
