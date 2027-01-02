require('dotenv').config()
require('express-async-errors')
const express = require("express")
const app=express()
app.use(express.json())

const redis = require("./config/redis") 

const cookieParser = require("cookie-parser");

const connectDB = require('./config/database')

//=================swagger========================
app.use("/api-docs", require("./routes/swaggerRoutes"));
console.log(`Swagger docs available at ${process.env.API_URL}/api-docs`);

//===============================================
app.get('/',(req,res)=>{
    res.json({msg:`hello in SocialNet-API go to docs ${process.env.API_URL}/api-docs`,})
})
//===============================================================================
app.use(cookieParser())
const cors = require('cors');

app.use(cors({
    origin: true,
    credentials: true,
  }));



const passport =require('./config/passport')
app.use(passport.initialize())
//=======================================middleware======================


app.use(['/auth', '/users', '/posts', '/admins', '/ready'], async (req, res, next) => {
  try {
    await connectDB()
  } catch {
    return res.status(503).json({msg: 'Database unavailable. Please try again shortly.'})
  }
  next()
})

app.get('/ready', async (req, res) => {
  res.set('Cache-Control', 'no-store')
  try {
    await require('./models/User').exists({_id: '000000000000000000000000'}).maxTimeMS(2000)
    if (!redis.isReady || await redis.ping() !== 'PONG') throw new Error('Redis unavailable')
    res.json({ready: true})
  } catch {
    res.status(503).json({ready: false})
  }
})

app.use(require('./utility/feed').invalidate)
const authRoutes=require('./routes/authRoutes')
app.use('/auth',authRoutes)

const postRoutes=require('./routes/postRoutes')
app.use('/posts',postRoutes)

const userRoutes=require('./routes/userRoutes')
app.use('/users',userRoutes)

const adminRoutes=require('./routes/adminRoutes')
app.use('/admins',adminRoutes)
//======================================================================
require('./Middleware/errorMiddleware')(app)
//=========================================================================
module.exports=app
const PORT=process.env.PORT||process.env.port||5000
if(require.main===module) app.listen(PORT ,()=>{
    console.log(`listening on http://localhost:${PORT}`)
})
