// Isolated unit, integration and HTTP tests. Never accept database URLs from the caller.
const {test,before,after}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const mongoose=require('mongoose')
const jwt=require('jsonwebtoken')
const port=(value,standard)=>{const n=Number(value||standard);assert(Number.isInteger(n)&&n>=1024&&n<65536);return n}
const name='social_test_'+randomUUID().replaceAll('-','')
process.env.MONGODB_URI='mongodb://127.0.0.1:'+port(process.env.SOC_MONGO_PORT,27017)+'/'+name+'?replicaSet=rs0'
process.env.REDIS_URL='redis://127.0.0.1:'+port(process.env.SOC_REDIS_PORT,6379)+'/14'
const app=require('../server')
const Post=require('../models/Post'), User=require('../models/User')
const redis=require('../config/redis')
const feed=require('../utility/feed')
const report={seed:{users:10000,posts:100000,likes:500000,comments:200000}}
const ids=Array.from({length:10000},()=>new mongoose.Types.ObjectId())
const tokens=ids.slice(0,1001).map(id=>jwt.sign({userID:String(id),role:'User'},process.env.SECRET_TOKEN))
let http,url,first
const wrapper=require('express')()
wrapper.use(require('cookie-parser')())
const auth=require('../Middleware/authMiddleware').verifyToken
wrapper.get('/uncached',auth,(req,res,next)=>{res.locals.bypassCache=true;next()},feed.getPosts)
wrapper.get('/baseline',auth,require('./baseline.cjs'))
wrapper.use(app)
async function request(route,i=0,body,status=200){
  const r=await fetch(url+route,{headers:{cookie:i<0?'':'access_token='+tokens[i],'content-type':'application/json'},
    method:body?'POST':'GET',body:body&&JSON.stringify(body),signal:AbortSignal.timeout(30000)})
  const text=await r.text()
  assert.equal(r.status,status,route+' '+text.slice(0,100))
  return {data:JSON.parse(text),bytes:Buffer.byteLength(text),cache:r.headers.get('x-feed-cache')}
}
test('readiness checks MongoDB and Redis, and login reaches user lookup',async()=>{
  assert.equal((await request('/ready',-1)).data.ready,true)
  await request('/auth/localLogin',-1,{username:randomUUID(),password:randomUUID()},401)
})
before(async()=>{
  await require('../config/database')()
  assert.equal(mongoose.connection.name,name)
  await redis.ping()
  await Promise.all([User.init(),Post.init()])
  http=wrapper.listen(0,'127.0.0.1')
  await new Promise(resolve=>http.once('listening',resolve))
  url='http://127.0.0.1:'+http.address().port
})
after(async()=>{
  http?.close()
  if(mongoose.connection.name===name)await mongoose.connection.dropDatabase()
  await mongoose.disconnect()
  if(redis.isOpen)await redis.disconnect()
  fs.writeFileSync('../results.json',JSON.stringify(report,null,2))
})
test('cursor preserves millisecond timestamps and ObjectId ties',()=>{
  const p={createdAt:new Date(1680000000000),_id:ids[0]}
  assert(feed.decode(feed.encode(p)).$or[1]._id.$lt.equals(p._id))
})
test('malformed cursors rejected',()=>{
  for(const x of [null,'',{},'bad','1-deadbeef'])assert.equal(feed.decode(x),null)
})
test('OpenAPI validation and route parity',async()=>{
  const spec=(await request('/api-docs/openapi.json',-1)).data
  await require('@apidevtools/swagger-parser').validate(spec)
  const actual=[]
  for(const group of ['admin','auth','post','user']){
    const prefix='/'+group+(group==='auth'?'':'s')
    for(const {route} of require('../routes/'+group+'Routes').stack){
      if(route)for(const method of Object.keys(route.methods))actual.push(method+' '+prefix+route.path.replace(/\/$/,'').replace(/:(\w+)/g,'{$1}'))
    }
  }
  report.operations=actual.length
  assert.deepEqual(actual.sort(),Object.entries(spec.paths).flatMap(([p,v])=>Object.keys(v).map(m=>m+' '+p)).sort())
})
test('seed isolated database and verify index',async()=>{
  await User.collection.insertMany(ids.map((_id,i)=>({_id,name:'Person '+i,username:'u'+i,email:i+'@example.test',posts:[],following:[],followers:[],isBanded:false})))
  for(let j=0;j<100;j++){
    const docs=Array.from({length:1000},(_,i)=>{
      const k=j*1000+i,stamp=new Date(1700000000000+k)
      return {author:ids[k%ids.length],title:'Synthetic post '+k,createdAt:stamp,updatedAt:stamp,
        likes:ids.slice(2000,2005),likesCount:5,media:[{type:'image',order:0,url:'https://example.test/'+k+'.jpg'}],
        comments:[1,2].map(n=>({_id:new mongoose.Types.ObjectId(),userid:ids[n],comment:'Example comment '+n,createdAt:stamp,updatedAt:stamp}))}
    })
    await Post.collection.insertMany(docs)
  }
  const stats=(await Post.find().sort({createdAt:-1,_id:-1}).limit(11).explain('executionStats')).executionStats
  assert.equal(stats.nReturned,11)
  assert(stats.totalDocsExamined<=11)
  report.docsExamined=stats.totalDocsExamined
})
test('HTTP feed authentication, cursor boundaries and separation of viewer flags',async()=>{
  await request('/posts',-1,null,401)
  await request('/posts?cursor=invalid',0,null,400)
  const a=await request('/posts')
  first=a.data.posts[0]._id
  assert.equal(a.data.posts.length,10)
  assert(!('likes' in a.data.posts[0])&&!('comments' in a.data.posts[0]))
  const b=await request('/posts?cursor='+a.data.nextCursor)
  assert.equal(new Set([...a.data.posts,...b.data.posts].map(p=>p._id)).size,20)
  await request('/posts/Like/'+first,0,{})
  const mine=await request('/posts')
  assert.equal(mine.cache,'MISS')
  assert.equal(mine.data.posts[0].isLiked,true)
  const other=await request('/posts',1)
  assert.equal(other.cache,'HIT')
  assert.equal(other.data.posts[0].isLiked,false)
  assert.equal(other.data.posts[0].likesCount,6)
  await request('/posts/Like/'+first,0,{})
})
const summary=times=>{
  const sorted=[...times].sort((a,b)=>a-b)
  const pct=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(3)
  return {samples:times.length,p50:pct(.5),p95:pct(.95)}
}
test('paired HTTP response benchmark including auth and JSON parsing',async()=>{
  const paths=['/baseline','/uncached','/posts']
  const samples=paths.map(()=>[]),bytes=[]
  let hits=0
  for(let i=-10;i<100;i++){
    let expected
    for(let j=0;j<3;j++){
      const k=(j+i+12)%3,start=performance.now()
      const result=await request(paths[k])
      if(i>=0){
        samples[k].push(performance.now()-start)
        bytes[k]=result.bytes
        if(result.cache==='HIT')hits++
      }
      const fields=result.data.posts.map(p=>[p._id,p.likesCount,p.commentsCount,p.isLiked,p.isFollowingAuthor])
      if(expected)assert.deepEqual(fields,expected)
      expected=fields
    }
  }
  report.feed=samples.map((t,i)=>({path:paths[i],...summary(t),bytes:bytes[i]}))
  report.hits=hits
  assert(hits>0)
  console.log(report.feed)
})
async function batch(n,parallel,task){
  let next=0
  const start=performance.now(),times=[],errors=[]
  await Promise.all(Array.from({length:parallel},async()=>{
    while(next<n){
      const i=next++,t=performance.now()
      try{await task(i);times.push(performance.now()-t)}catch(e){errors.push(e.message)}
    }
  }))
  const row={n,parallel,...summary(times),errors:errors.length,rps:Math.round(1000*times.length/(performance.now()-start))}
  console.log(row)
  assert.equal(errors.length,0,errors[0])
  return row
}
test('load and stress across 1000 virtual readers',async()=>{
  report.load=[]
  for(const parallel of [10,50,100])report.load.push(await batch(1000,parallel,i=>request('/posts',i)))
})
test('concurrent likes, toggles and comments retain every write',async()=>{
  const like=i=>request('/posts/Like/'+first,i,{})
  await batch(1000,40,like)
  const p=await Post.findById(first).lean()
  assert.equal(p.likesCount,1005)
  assert.equal(new Set(p.likes.map(String)).size,1005)
  await batch(20,10,()=>like(0))
  assert.equal((await Post.findById(first)).likesCount,1005)
  await batch(100,10,i=>request('/posts/addComment/'+first,i,{comment:'test-'+i}))
  const updated=(await Post.findById(first)).comments
  assert.equal(updated.length,102)
  assert.equal(new Set(updated.map(c=>c.comment)).size,102)
  assert.equal((await request('/posts')).data.posts[0].commentsCount,102)
  report.writes={likes:1000,toggles:20,comments:100}
})
test('concurrent follows and unfollows update both edges',async()=>{
  for(const expected of [true,false]){
    await batch(20,4,i=>request('/users/'+ids[9999]+'/follow',i,{}))
    const target=await User.findById(ids[9999])
    assert.equal(target.followers.length,expected?20:0)
    assert.equal(await User.countDocuments({following:ids[9999]}),expected?20:0)
    assert.equal((await request('/posts')).data.posts[0].isFollowingAuthor,expected)
  }
  report.follows=40
})

// Exercise the login cookie through the real router, not a pre-signed fixture.
test('end-to-end login, read, interact and logout',async()=>{
  await User.updateOne({_id:ids[15]},{$set:{password:await require('bcrypt').hash('fixture',6),role:'User'}})
  const r=await fetch(url+'/auth/localLogin',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:'u15',password:'fixture'})})
  assert.equal(r.status,200)
  const cookie=r.headers.get('set-cookie').split(';')[0]
  assert(cookie.startsWith('access_token='))
  for(const path of ['/posts','/posts/'+first,'/posts/comments/'+first,'/posts/likes/'+first,'/users/me','/users/'+ids[9999]+'/followers','/users/'+ids[15]+'/following']){
    const response=await fetch(url+path,{headers:{cookie}})
    assert.equal(response.status,200,path)
    await response.json()
  }
  const toggle=await fetch(url+'/posts/Like/'+first,{method:'POST',headers:{cookie}})
  assert.equal(toggle.status,200)
  assert.equal((await toggle.json()).post.isLiked,false)
  const logout=await fetch(url+'/auth/logout',{method:'POST',headers:{cookie}})
  assert.equal(logout.status,200)
  assert.equal(await redis.get('refresh:'+ids[15]),null)
})
test('feed survives Redis disconnect',async()=>{
  await redis.disconnect()
  const result=await request('/posts')
  assert.equal(result.cache,'BYPASS')
  assert.equal(result.data.posts.length,10)
})
