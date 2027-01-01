// Opt-in local benchmark. All records are generated inside an in-memory PGlite fixture.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
export async function enterpriseScale({db,user,adminUser}) {
 const sql=async s=>(await db.query(s)).rows
 const t=performance.now()
 await db.exec(`
  insert into schools(id,name,code,latitude,longitude) select md5('scale-school-'||n)::uuid,'Synthetic school '||n,'SCALE-'||n,0,0 from generate_series(1,100)n;
  insert into staff_profiles(id,school_id,role,full_name,is_active) select md5('scale-trainer-'||n)::uuid,md5('scale-school-'||((n-1)%100+1))::uuid,'trainer','Synthetic trainer '||n,n<=100 from generate_series(1,250)n;
  insert into classes(id,school_id,name) select md5('scale-class-'||n)::uuid,md5('scale-school-'||((n-1)/10+1))::uuid,'Class '||((n-1)%10+1) from generate_series(1,1000)n;
  insert into students(id,school_id,class_id,full_name) select md5('scale-student-'||n)::uuid,md5('scale-school-'||((n-1)/500+1))::uuid,md5('scale-class-'||((n-1)/50+1))::uuid,'Synthetic student '||n from generate_series(1,50000)n;
  insert into robotics_sessions(id,school_id,class_id,trainer_id,class_name,trainer_name,session_date,duration_minutes,topic,present_count,late_count,absent_count)
   select md5('scale-session-'||n)::uuid,md5('scale-school-'||((n-1)/200+1))::uuid,md5('scale-class-'||((n-1)/20+1))::uuid,md5('scale-trainer-'||((n-1)/200+1))::uuid,'Synthetic class','Synthetic trainer',date '2026-01-01'+((n-1)%20)*7,60,'Synthetic topic',50,0,0 from generate_series(1,20000)n;
 `)
 for(let i=0;i<20;i++)await db.exec(`
   insert into robotics_session_attendance(session_id,student_id,student_name,status)
   select md5('scale-session-'||n)::uuid,md5('scale-student-'||(((n-1)/20)*50+p))::uuid,'Synthetic student','present'
   from generate_series(${i*1000+1},${(i+1)*1000}) n cross join generate_series(1,50)p
 `)
 await db.exec('analyze')
 const counts=await sql("select (select count(*)::int from schools where code like 'SCALE-%') schools,(select count(*)::int from staff_profiles where full_name like 'Synthetic trainer %') trainers,(select count(*)::int from students where full_name like 'Synthetic student %') students,(select count(*)::int from robotics_session_attendance where student_name='Synthetic student') marks")
 assert.deepEqual(counts[0],{schools:100,trainers:250,students:50000,marks:1000000})
 console.log('SYNTHETIC SCALE: seed+analyze ms',Math.round(performance.now()-t),counts[0])
 await user(adminUser)
 for(const [kind,id,expected] of [['school','scale-school-1',200],['trainer','scale-trainer-1',200],['student','scale-student-1',20]]) {
  const start=performance.now()
  const profile=(await sql(`select entity_profile('${kind}',md5('${id}')::uuid,0) as result`))[0].result
  assert.equal(profile.metrics.sessions,expected)
  assert.ok(profile.sessions.length<=25)
  console.log('SYNTHETIC SCALE:',kind,'profile milliseconds',Math.round(performance.now()-start))
 }
 await db.exec('reset role')
}
