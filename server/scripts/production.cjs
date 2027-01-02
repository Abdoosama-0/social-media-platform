// Read-only checks. Never post synthetic data to the hosted application.
const assert=require('node:assert/strict')
const base='https://social-media-platform-3f5i.vercel.app'
async function check(path,status,valid){
  for(let i=0;i<3;i++){
    try{
      const response=await fetch(path,{signal:AbortSignal.timeout(15000)})
      assert.equal(response.status,status)
      assert(valid(await response.text()))
      console.log(path,status)
      return
    }catch(error){
      if(i===2)throw error
      await new Promise(resolve=>setTimeout(resolve,4000))
    }
  }
}
Promise.all([
  check('https://social-media-platform-hvuh.vercel.app/',200,s=>s.includes('/_next/')),
  check(base+'/ready',200,s=>JSON.parse(s).ready===true),
  check(base+'/',200,s=>s.includes('SocialNet-API')),
  check(base+'/posts',401,s=>s.includes('Unauthorized')),
  check(base+'/api-docs/',200,s=>s.includes('swagger-ui')),
  check(base+'/api-docs/openapi.json',200,s=>{
    const spec=JSON.parse(s)
    if(process.argv.includes('--existing'))return !!spec.paths['/posts']?.get
    return spec.paths['/posts/exists']?.post && spec.paths['/posts'].get.parameters.some(p=>p.name==='cursor')
  })
]).catch(err=>{console.error(err);process.exitCode=1})
