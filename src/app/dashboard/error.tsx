'use client'

export default function DashboardError({error,retry}:{error:Error & {digest?:string};retry:()=>void}){
  const reference=error.digest && /^[0-9a-zA-Z_-]{1,64}$/.test(error.digest) ? error.digest : null
  return <section role="alert" className="mx-auto my-12 max-w-lg rounded-xl border border-slate-200 bg-white p-8">
    <h1 className="text-xl font-semibold">Unable to open this page</h1>
    <p className="mt-3 text-slate-600">Please try again. If the problem continues, contact your administrator.</p>
    {reference&&<p className="mt-3 text-sm text-slate-500">Support reference: <code>{reference}</code></p>}
    <button type="button" onClick={retry} className="ui-primary mt-6">Try again</button>
  </section>
}
