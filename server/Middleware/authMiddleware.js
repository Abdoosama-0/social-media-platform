const jwt=require('jsonwebtoken')
const sessionCookie = require("../config/sessionCookie");
const redis = require('../config/redis')
const User=require('../models/User')
//========================================================================
const isLoggedIn=(req,res,next)=>{
if(req.cookies&&req.cookies.access_token){
  // verifyToken(req, res, next)
   return res.status(403).json({msg:"you are already logged in"})
}
  return next()
}
//==========================================================================================

//==========================================================================================
const refreshAccessToken = (refreshToken) => {
  const userPayload = jwt.verify(refreshToken, process.env.SECRET_TOKEN);

  return jwt.sign(
    {
      userID: userPayload.userID,
      role: userPayload.role,
    },
    process.env.SECRET_TOKEN,
    {
      expiresIn: "1h",
    }
  );
};



const verifyToken= async (req, res, next) => {
    const accessToken = req.cookies.access_token 
    if (!accessToken) {
      console.log("Unauthorized, you must have accessToken to do this")
        return res.status(401).json({ message: "Unauthorized, you must have accessToken to do this" });
    }

    try {
        const decodedPayload = jwt.verify(accessToken, process.env.SECRET_TOKEN ); 
//====================================================================================

const user = await User.findById(decodedPayload.userID);

        if (!user) {
            return res.status(404).json({ msg: "User not found1" });
        }

        
        if (user.isBanded) {
            res.clearCookie("access_token", sessionCookie);
            await redis.del(`refresh:${user.userID}`);
            return res.status(403).json({ msg: "You have been blocked. Please contact support." });
        }
//====================================================================================
//req.user.userID
        req.user = decodedPayload;
    
        return next();
    } catch (error) {
      
        if (error.name === "TokenExpiredError") {
          console.log("JWT expired1")
          const userPayload=jwt.decode(accessToken)
         
          const refresh= await redis.get((`refresh:${userPayload.userID}`))
         if (!refresh) {
          console.log("Refresh token not found")
  res.clearCookie("access_token", sessionCookie);
  return res.status(401).json({
    msg: "Refresh token not found",
  });
}
          const newAccessToken=refreshAccessToken(refresh)
          if (!newAccessToken){
            console.log("failed refreshToken")
            return res.status(500).json({ error: "failed refreshToken",msg:error.message  });
          }
          res.cookie("access_token", newAccessToken, sessionCookie);
       
          req.user = userPayload;
          return next();

          } else {
            console.log("invalid token")

            console.log(error)
            return res.status(403).json({msg:"invalid token"})
          }
    }
};






//==========================================================================================
const isAdmin =async(req,res,next)=>{
  const  role=req.user.role
  if(!role){return res.status(404).json({msg:"user not found"})}
  if(role==="Admin"){return next()}
  return res.status(401).json({msg:"this command is only for admins "})
}


//==========================================================================================
module.exports={isLoggedIn,verifyToken,isAdmin}