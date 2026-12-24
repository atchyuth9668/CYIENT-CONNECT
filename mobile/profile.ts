export type ProfileInput={full_name:string;phone:string;date_of_birth:string;address:string}
export function validateProfile(input:ProfileInput,today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'})){
 const full_name=input.full_name.trim(),phone=input.phone.trim(),address=input.address.trim(),birth=input.date_of_birth.trim()
 if(!full_name||full_name.length>150||/[\x00-\x1f\x7f]/.test(full_name))throw new Error('Enter your full name.')
 if(phone.length>25||!/^[0-9+(). -]*$/.test(phone))throw new Error('Enter a valid phone number.')
 if(address.length>1000)throw new Error('Address is too long.')
 if(birth&&(!/^\d{4}-\d{2}-\d{2}$/.test(birth)||birth<'1900-01-01'||birth>today||!Number.isFinite(Date.parse(birth))||new Date(birth).toISOString().slice(0,10)!==birth))throw new Error('Enter a valid date of birth (YYYY-MM-DD).')
 return {p_name:full_name,p_phone:phone||null,p_birth:birth||null,p_address:address||null}
}
