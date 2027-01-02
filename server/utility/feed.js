// Cache only public feed fields. Viewer-specific flags are always resolved separately.
const {Types}=require('mongoose')
const Post=require('../models/Post')
const User=require('../models/User')
const redis=require('../config/redis')
const version=(process.env.NODE_ENV==='test'?process.env.SECRET_TOKEN:'trendy')+':feed:v2:generation'
function decode(value){
  const m=typeof value==='string' && /^(\d{1,15})-([0-9a-f]{24})$/.exec(value)
  if(!m)return null
  const createdAt=new Date(Number(m[1]))
  return {$or:[{createdAt:{$lt:createdAt}},{createdAt,_id:{$lt:new Types.ObjectId(m[2])}}]}
}
function encode(p){return new Date(p.createdAt).getTime()+'-'+p._id}
async function cache(fn){
  if(!redis.isReady)return null
  let timer
  try{return await Promise.race([fn(),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),200)})])}
  catch{return null}finally{clearTimeout(timer)}
}
// A generation prevents an in-flight read from filling the new key after invalidation.
function invalidate(req,res,next){
  if(['POST','PATCH','DELETE','PUT'].includes(req.method)&&req.path!='/posts/exists'){
    const send=res.json.bind(res)
    res.json=body=>{
      if(res.statusCode>=300)return send(body)
      cache(()=>redis.incr(version)).then(()=>send(body))
      return res
    }
  }
  next()
}
async function load(filter,skip){
  const rows=await Post.aggregate([
    {$match:filter},{$sort:{createdAt:-1,_id:-1}},...(skip?[{$skip:skip}]:[]),{$limit:11},
    {$project:{title:1,media:1,author:1,createdAt:1,updatedAt:1,
      likesCount:{$size:{$ifNull:['$likes',[]]}},commentsCount:{$size:{$ifNull:['$comments',[]]}}}}
  ])
  const posts=rows.slice(0,10)
  await Post.populate(posts,{path:'author',select:'name profileImageURL',options:{lean:true}})
  return {posts,hasMore:rows.length>10,nextCursor:rows.length>10?encode(posts[9]):null}
}
async function getPosts(req,res){
  const {cursor,page}=req.query
  const filter=cursor===undefined?{}:decode(cursor)
  if(!filter || (page!==undefined && (typeof page!=='string'|| !/^[1-9]\d{0,5}$/.test(page)||cursor!==undefined)))
    return res.status(400).json({msg:'Invalid page or cursor'})
  const skip=page?(Number(page)-1)*10:0
  const key=!skip&&!cursor&&!res.locals.bypassCache?
    await cache(async()=>version+':'+(await redis.get(version)||'0')):null
  const raw=key&&await cache(()=>redis.get(key))
  let data
  if(raw)try{data=JSON.parse(raw)}catch{}
  res.set('Cache-Control','private, no-store')
  res.set('X-Feed-Cache',data?'HIT':key?'MISS':'BYPASS')
  if(!data){
    data=await load(filter,skip)
    if(key)await cache(()=>redis.set(key,JSON.stringify(data),{EX:30}))
  }
  const viewer=req.user.userID
  const [user,liked]=await Promise.all([
    User.findById(viewer).select('following').lean(),
    Post.find({_id:{$in:data.posts.map(p=>p._id)},likes:viewer}).select('_id').lean()
  ])
  if(!user)return res.status(404).json({msg:'User not found'})
  const follows=new Set(user.following.map(String)),likes=new Set(liked.map(p=>String(p._id)))
  const posts=data.posts.map(p=>({...p,isLiked:likes.has(String(p._id)),isFollowingAuthor:follows.has(String(p.author?._id))}))
  const legacy=page?{count:await Post.countDocuments(),currentPage:Number(page)}:{}
  res.json({...data,...legacy,posts})
}
module.exports={getPosts,decode,encode,invalidate}
